import { readFile } from "node:fs/promises";
import path from "node:path";
import { indiaToday, knownFilms } from "@/lib/chaakara/data";
import { prisma } from "@/lib/prisma";
import type { Answer } from "@/lib/chaakara/match";

// Emoji Pictionary: five emoji puzzles a day, each one a Malayalam film. The answers stay on the server.
//  - On the live site: the database (EmojiDay), one set a day, picked by the date in India.
//  - On a developer's computer: emoji-data/days.json, a folder kept out of git (it holds the answers and this repository
//    is public). ?day=N plays a practice day.
// EMOJI_SOURCE=db|files overrides that. EMOJI_PRACTICE=yes lets the database days be played with ?day=N too.

export type EmojiPrompt = { id: string; emoji: string; title: string; year: number; words: number; note?: string; answers: Answer[] };
export type EmojiGame = { no: number; date?: string; prompts: EmojiPrompt[] };

const fromDb = () => (process.env.EMOJI_SOURCE ?? (process.env.NODE_ENV === "production" ? "db" : "files")) === "db";
const practice = () => !fromDb() || process.env.EMOJI_PRACTICE === "yes";

// ---- files (a developer's computer) ---------------------------------------------------------------------------------
let files: Promise<EmojiGame[]> | null = null;
function loadFiles() {
  files ??= readFile(path.join(process.cwd(), "emoji-data", "days.json"), "utf8")
    .then((s) => (JSON.parse(s) as { days: EmojiGame[] }).days)
    .catch((e) => {
      files = null;
      throw e;
    });
  return files;
}

// ---- the database (the live site) -----------------------------------------------------------------------------------
// A day is read once and kept for a while, so a player's guess doesn't cost a database round trip.
const KEEP_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; game: Promise<EmojiGame | null> }>();

async function readDay(where: { date: string } | { no: number }): Promise<EmojiGame | null> {
  const day = await prisma.emojiDay.findUnique({ where, include: { prompts: { orderBy: { position: "asc" } } } });
  if (!day) return null;
  return {
    no: day.no,
    date: day.date,
    prompts: day.prompts.map((p) => ({
      id: `p${p.position + 1}`,
      emoji: p.emoji,
      title: p.title,
      year: p.year,
      words: p.words,
      note: p.note ?? undefined,
      answers: (p.answers as { label: string; keys: string[] }[]).map((a) => ({ label: a.label, keys: a.keys, level: "Mathi", points: 3 })),
    })),
  };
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
async function dbToday(): Promise<EmojiGame | null> {
  const today = indiaToday();
  const game = await cached(today, { date: today });
  if (game) return game;
  const latest = await prisma.emojiDay.findFirst({ where: { date: { lt: today } }, orderBy: { date: "desc" }, select: { date: true } });
  return latest ? cached(latest.date, { date: latest.date }) : null;
}

/** The set to play: today's, or in practice a day picked with ?day=N. Throws if there is nothing to show. */
export async function emojiGame(day: unknown) {
  const n = Number(day);
  const picked = Number.isInteger(n) && n >= 1 && n <= 60 && practice() ? n : null;
  const films = await knownFilms();
  if (!fromDb()) {
    const days = await loadFiles();
    return { game: days[(picked && picked <= days.length ? picked : 1) - 1], days: days.length, films };
  }
  const game = picked ? await cached(`no:${picked}`, { no: picked }) : await dbToday();
  if (!game) throw new Error("No emoji puzzles are set for today.");
  return { game, days: practice() ? await prisma.emojiDay.count() : 0, films };
}
