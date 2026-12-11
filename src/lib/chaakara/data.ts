import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Answer, Known } from "./match";

// PROTOTYPE ONLY: the sample game and the film list are read from chaakara-data/, a folder kept out of git (it holds
// the answers, and this repository is public). The real game will keep them in the database instead.

export type Prompt = { id: string; prompt: string; kind: "film" | "character"; answers: Answer[] };
export type Game = { no: number; date: string; prompts: Prompt[] };

const DIR = path.join(process.cwd(), "chaakara-data");
let loaded: Promise<{ game: Game; films: Known[]; characters: Known[] }> | null = null;

async function load() {
  const read = async <T,>(f: string) => JSON.parse(await readFile(path.join(DIR, f), "utf8")) as T;
  const [game, films, characters] = await Promise.all([
    read<Game>("sample-game.json"),
    read<[string, number | null, string[]][]>("all-films.json"),
    read<string[]>("all-characters.json"),
  ]);
  return {
    game,
    films: films.map(([title, year, other]) => ({ label: year ? `${title} (${year})` : title, keys: [title, ...other] })),
    characters: characters.map((c) => ({ label: c, keys: [c] })),
  };
}

export function chaakaraData() {
  loaded ??= load().catch((e) => {
    loaded = null;
    throw e;
  });
  return loaded;
}
