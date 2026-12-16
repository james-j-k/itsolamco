import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Answer, Known } from "@/lib/chaakara/match";

// Emoji Pictionary: five emoji puzzles a day, each one a Malayalam film. The answers stay on the server.
// For now the days are read from files on a developer's computer (emoji-data/days.json, never committed);
// the live site will read them from the database, the way Chaakara does.

export type EmojiPrompt = { id: string; emoji: string; title: string; year: number; words: number; note?: string; answers: Answer[] };
export type EmojiGame = { no: number; prompts: EmojiPrompt[] };

let files: Promise<{ days: EmojiGame[]; films: Known[] }> | null = null;
function load() {
  files ??= (async () => {
    const read = async <T,>(f: string) => JSON.parse(await readFile(path.join(process.cwd(), f), "utf8")) as T;
    const [{ days }, films] = await Promise.all([
      read<{ days: EmojiGame[] }>("emoji-data/days.json"),
      read<[string, number | null, string[]][]>("chaakara-data/all-films.json"),
    ]);
    return { days, films: films.map(([title, year, other]) => ({ label: year ? `${title} (${year})` : title, keys: [title, ...other] })) };
  })().catch((e) => {
    files = null;
    throw e;
  });
  return files;
}

/** The game to play: a day picked with ?day=N, else the first one. Throws if there are no puzzles on this machine. */
export async function emojiGame(day: unknown) {
  const { days, films } = await load();
  const n = Number(day);
  const picked = Number.isInteger(n) && n >= 1 && n <= days.length ? n : 1;
  return { game: days[picked - 1], days: days.length, films };
}
