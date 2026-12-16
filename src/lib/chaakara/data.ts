import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import type { Answer, Known } from "./match";

// Where the game comes from.
//  - On the live site: the database. One game per day, picked by the date in India.
//  - On a developer's computer: chaakara-data/, a folder kept out of git (it holds the answers, and this repository is
//    public). It plays a sample game, and ?day=1 to 7 plays a day of the draft week.
// CHAAKARA_SOURCE=db|files overrides that. CHAAKARA_PRACTICE=yes lets the database games be played with ?day=N too.

export type Prompt = { id: string; prompt: string; kind: "film" | "character"; answers: Answer[]; hints?: Record<string, string> };
export type Game = { no: number; date: string; prompts: Prompt[] };

type Lists = { films: Known[]; characters: Known[] };
type Files = Lists & { game: Game; week: Game[] };

const fromDb = () => (process.env.CHAAKARA_SOURCE ?? (process.env.NODE_ENV === "production" ? "db" : "files")) === "db";
const practice = () => !fromDb() || process.env.CHAAKARA_PRACTICE === "yes";

/** The date in India right now, "2026-12-20": a new game starts at midnight there. */
export function indiaToday(now = Date.now()) {
  return new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
}

// ---- files (a developer's computer) ---------------------------------------------------------------------------------
const DIR = path.join(process.cwd(), "chaakara-data");
let files: Promise<Files> | null = null;

async function loadFiles(): Promise<Files> {
  const read = async <T,>(f: string) => JSON.parse(await readFile(path.join(DIR, f), "utf8")) as T;
  const [game, films, characters] = await Promise.all([
    read<Game>("sample-game.json"),
    read<[string, number | null, string[]][]>("all-films.json"),
    read<string[]>("all-characters.json"),
  ]);
  // the draft days (week-1.json and days-8-30.json, from the review sheets) are optional: without them only the sample game is played
  const part = (f: string) => read<{ days: Game[] }>(f).then((w) => w.days, () => [] as Game[]);
  const week = [...(await part("week-1.json")), ...(await part("days-8-30.json"))];
  return {
    game,
    week,
    films: films.map(([title, year, other]) => ({ label: year ? `${title} (${year})` : title, keys: [title, ...other] })),
    // scraped cast tables leave a few scraps of markup behind; they are not characters
    characters: characters.filter((c) => c.length > 2 && /^[^!&|{=]/.test(c) && !c.includes("colspan")).map((c) => ({ label: c, keys: [c] })),
  };
}
function filesData() {
  files ??= loadFiles().catch((e) => {
    files = null;
    throw e;
  });
  return files;
}

/** Every film we know, from the same source the Chaakara game is using (files here, the database live). The emoji game uses it too. */
export async function knownFilms() {
  return fromDb() ? (await dbLists()).films : (await filesData()).films;
}

// ---- the database (the live site) -----------------------------------------------------------------------------------
let lists: Promise<Lists> | null = null;
function dbLists() {
  lists ??= prisma.chaakaraKnown
    .findMany({ select: { kind: true, label: true, keys: true } })
    .then((rows) => ({
      films: rows.filter((r) => r.kind === "film").map(({ label, keys }) => ({ label, keys })),
      characters: rows.filter((r) => r.kind === "character").map(({ label, keys }) => ({ label, keys })),
    }))
    .catch((e) => {
      lists = null;
      throw e;
    });
  return lists;
}

// A day's answers are read once and kept for a while, so a player's guess doesn't cost a database round trip.
const KEEP_MS = 10 * 60 * 1000;
const days = new Map<string, { at: number; game: Promise<Game | null> }>();

async function readDay(date: string): Promise<Game | null> {
  const day = await prisma.chaakaraDay.findUnique({
    where: { date },
    include: { prompts: { orderBy: { position: "asc" }, include: { answers: true } } },
  });
  if (!day) return null;
  return {
    no: day.no,
    date: day.date,
    prompts: day.prompts.map((p) => ({
      id: `p${p.position + 1}`,
      prompt: p.text,
      kind: p.kind === "character" ? "character" : "film",
      hints: (p.hints as Record<string, string> | null) ?? undefined,
      answers: p.answers.map((a) => ({ id: a.id, label: a.label, keys: a.keys, level: a.level, points: a.points, note: a.note ?? undefined })),
    })),
  };
}

function dbDay(date: string) {
  const hit = days.get(date);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.game;
  const game = readDay(date).catch((e) => {
    days.delete(date);
    throw e;
  });
  days.set(date, { at: Date.now(), game });
  for (const [k, v] of days) if (Date.now() - v.at > KEEP_MS) days.delete(k);
  return game;
}

/** Today's game; if none is set for today, the most recent one, so the page is never empty. */
async function dbToday(): Promise<Game | null> {
  const today = indiaToday();
  const game = await dbDay(today);
  if (game) return game;
  const latest = await prisma.chaakaraDay.findFirst({ where: { date: { lt: today } }, orderBy: { date: "desc" }, select: { date: true } });
  return latest ? dbDay(latest.date) : null;
}

/** The game to play: today's, or in practice a day picked with ?day=N. Null if there is no game to show. */
export async function chaakaraGame(day: unknown) {
  const n = Number(day);
  const picked = Number.isInteger(n) && n >= 1 && n <= 31 && practice() ? n : null;
  if (!fromDb()) {
    const data = await filesData();
    const game = picked && picked <= data.week.length ? data.week[picked - 1] : data.game;
    return { game, films: data.films, characters: data.characters, days: data.week.length };
  }
  const [all, game] = await Promise.all([
    dbLists(),
    picked
      ? prisma.chaakaraDay.findFirst({ orderBy: { date: "asc" }, skip: picked - 1, select: { date: true } }).then((d) => (d ? dbDay(d.date) : null))
      : dbToday(),
  ]);
  if (!game) throw new Error("No Chaakara game is set for today.");
  const total = practice() ? await prisma.chaakaraDay.count() : 0;
  return { game, films: all.films, characters: all.characters, days: total };
}

/** Counts one more player giving this answer. The live site only; a developer's computer has no counts. */
export function countPick(answer: Answer) {
  if (!fromDb() || !answer.id) return;
  void prisma.chaakaraAnswer.update({ where: { id: answer.id }, data: { picks: { increment: 1 } } }).catch(() => {});
}
