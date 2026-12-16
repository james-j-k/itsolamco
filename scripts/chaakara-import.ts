// Loads the Chaakara answers from the private chaakara-data/ folder into the database.
//
//   DATABASE_URL=... DIRECT_URL=... npx tsx scripts/chaakara-import.ts --start 2026-12-21 [--file week-1.json] [--days 7] [--known]
//
// --start  the date (in India) the first day is played; the days that follow get the next dates
// --file   which file in chaakara-data/ to read (default week-1.json; days 8 to 30 are in days-8-30.json)
// --days   how many days of that file to load (default: all of them)
// --known  also load every known film and character (needed once, and again whenever those lists grow)
//
// Safety: it writes to whatever database DATABASE_URL names, so it refuses anything but this computer unless the
// command also says CHAAKARA_IMPORT_REMOTE=yes. It only replaces the days it is given and never touches other tables.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try { return new URL(url).host; } catch { return ""; }
})();
const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
if (!host || (!local && process.env.CHAAKARA_IMPORT_REMOTE !== "yes")) {
  console.error(`Refusing to write to "${host || "no database"}". Set DATABASE_URL to a database on this computer, or add CHAAKARA_IMPORT_REMOTE=yes on purpose.`);
  process.exit(1);
}
console.log(`Writing to ${host}${local ? " (this computer)" : " (REMOTE, as asked)"}`);

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const start = arg("start");
if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) {
  console.error("Give the first date with --start 2026-12-21");
  process.exit(1);
}

type Answer = { label: string; keys: string[]; level: string; points: number; note?: string };
type Day = { prompts: { prompt: string; kind: "film" | "character"; answers: Answer[]; hints?: Record<string, string> }[] };

const DIR = path.join(process.cwd(), "chaakara-data");
const read = async <T,>(f: string) => JSON.parse(await readFile(path.join(DIR, f), "utf8")) as T;
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function main() {
  const prisma = new PrismaClient();
  try {
    const { days } = await read<{ days: Day[] }>(arg("file") ?? "week-1.json");
    const count = Math.min(days.length, Number(arg("days") ?? days.length));
    for (let i = 0; i < count; i++) {
      const date = addDays(start!, i);
      const old = await prisma.chaakaraDay.findUnique({ where: { date } });
      // a day that is loaded again keeps its number; a new one takes the next
      const no = old ? old.no : ((await prisma.chaakaraDay.findFirst({ orderBy: { no: "desc" } }))?.no ?? 0) + 1;
      if (old) await prisma.chaakaraDay.delete({ where: { id: old.id } });
      const day = days[i];
      await prisma.chaakaraDay.create({
        data: {
          date,
          no,
          prompts: {
            create: day.prompts.map((p, position) => ({
              position,
              text: p.prompt,
              kind: p.kind,
              hints: p.hints ?? undefined,
              answers: { create: p.answers.map((a) => ({ label: a.label, keys: a.keys, level: a.level, points: a.points, note: a.note ?? null })) },
            })),
          },
        },
      });
      console.log(`#${no} ${date}: ${day.prompts.map((p) => p.answers.length).join(" / ")} answers`);
    }

    if (process.argv.includes("--known")) {
      const films = await read<[string, number | null, string[]][]>("all-films.json");
      const characters = await read<string[]>("all-characters.json");
      const rows = [
        ...films.map(([title, year, other]) => ({ kind: "film", label: year ? `${title} (${year})` : title, keys: [title, ...other] })),
        ...characters.filter((c) => c.length > 2 && /^[^!&|{=]/.test(c) && !c.includes("colspan")).map((c) => ({ kind: "character", label: c, keys: [c] })),
      ];
      for (let i = 0; i < rows.length; i += 2000) await prisma.chaakaraKnown.createMany({ data: rows.slice(i, i + 2000), skipDuplicates: true });
      console.log(`Known names: ${await prisma.chaakaraKnown.count()}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
