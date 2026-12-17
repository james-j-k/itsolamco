import { readFile } from "node:fs/promises";
import path from "node:path";
import { indiaToday } from "@/lib/chaakara/data";
import { prisma } from "@/lib/prisma";
import type { Stat } from "./stats";

// More or Less: a set a day, three rounds (box office, IMDb rating, release date) of three pairs of films. The player taps the
// film with more. The numbers stay on the server until a question is answered.
//  - On the live site: the database (MoreLessDay), one set a day, picked by the date in India.
//  - On a developer's computer: more-less-data/days.json, a folder kept out of git. ?day=N plays a practice day.
// MORELESS_SOURCE=db|files overrides that. MORELESS_PRACTICE=yes lets the database days be played with ?day=N too.

export type Film = { t: string; v: number; est?: true };
export type Round = { stat: Stat; pairs: [Film, Film][] };
export type MoreLessGame = { no: number; date?: string; rounds: Round[] };

const fromDb = () => (process.env.MORELESS_SOURCE ?? (process.env.NODE_ENV === "production" ? "db" : "files")) === "db";
const practice = () => !fromDb() || process.env.MORELESS_PRACTICE === "yes";

let files: Promise<MoreLessGame[]> | null = null;
function loadFiles() {
  files ??= readFile(path.join(process.cwd(), "more-less-data", "days.json"), "utf8")
    .then((s) => (JSON.parse(s) as { days: { rounds: Round[] }[] }).days.map((d, i) => ({ no: i + 1, rounds: d.rounds })))
    .catch((e) => {
      files = null;
      throw e;
    });
  return files;
}

const KEEP_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; game: Promise<MoreLessGame | null> }>();

async function readDay(where: { date: string } | { no: number }): Promise<MoreLessGame | null> {
  const day = await prisma.moreLessDay.findUnique({ where });
  return day ? { no: day.no, date: day.date, rounds: day.rounds as unknown as Round[] } : null;
}

function cached(key: string, where: { date: string } | { no: number }) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.game;
  const game = readDay(where).catch((e) => {
    cache.delete(key);
    throw e;
  });
  cache.set(key, { at: Date.now(), game });
  for (const [k, v] of cache) if (Date.now() - v.at > KEEP_MS) cache.delete(k);
  return game;
}

/** Today's set; if none is set for today, the most recent one, so the page is never empty. */
async function dbToday(): Promise<MoreLessGame | null> {
  const today = indiaToday();
  const game = await cached(today, { date: today });
  if (game) return game;
  const latest = await prisma.moreLessDay.findFirst({ where: { date: { lt: today } }, orderBy: { date: "desc" }, select: { date: true } });
  return latest ? cached(latest.date, { date: latest.date }) : null;
}

/** The set to play: today's, or in practice a day picked with ?day=N. Throws if there is nothing to show. */
export async function moreLessGame(day: unknown) {
  const n = Number(day);
  const picked = Number.isInteger(n) && n >= 1 && n <= 60 && practice() ? n : null;
  if (!fromDb()) {
    const days = await loadFiles();
    return { game: days[(picked && picked <= days.length ? picked : 1) - 1], days: days.length };
  }
  const game = picked ? await cached(`no:${picked}`, { no: picked }) : await dbToday();
  if (!game) throw new Error("No More or Less set for today.");
  return { game, days: practice() ? await prisma.moreLessDay.count() : 0 };
}
