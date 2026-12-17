// Loads the More or Less sets from the private more-less-data/ folder into the database.
//
//   DATABASE_URL=... DIRECT_URL=... npx tsx scripts/more-less-import.ts --start 2026-12-21 [--days N]
//
// --start  the date (in India) the first set is played; the sets that follow get the next dates
// --days   how many sets to load (default: all of them)
//
// Safety: it writes to whatever database DATABASE_URL names, so it refuses anything but this computer unless the
// command also says MORELESS_IMPORT_REMOTE=yes. It only replaces the days it is given and never touches other tables.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try { return new URL(url).host; } catch { return ""; }
})();
const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
if (!host || (!local && process.env.MORELESS_IMPORT_REMOTE !== "yes")) {
  console.error(`Refusing to write to "${host || "no database"}". Set DATABASE_URL to a database on this computer, or add MORELESS_IMPORT_REMOTE=yes on purpose.`);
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

type Film = { t: string; v: number; est?: true };
type Day = { rounds: { stat: "box" | "rating" | "date"; pairs: [Film, Film][] }[] };
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function main() {
  const prisma = new PrismaClient();
  try {
    const { days } = JSON.parse(await readFile(path.join(process.cwd(), "more-less-data", "days.json"), "utf8")) as { days: Day[] };
    const count = Math.min(days.length, Number(arg("days") ?? days.length));
    for (let i = 0; i < count; i++) {
      const date = addDays(start!, i);
      const old = await prisma.moreLessDay.findUnique({ where: { date } });
      // a day that is loaded again keeps its number; a new one takes the next
      const no = old ? old.no : ((await prisma.moreLessDay.findFirst({ orderBy: { no: "desc" } }))?.no ?? 0) + 1;
      if (old) await prisma.moreLessDay.delete({ where: { id: old.id } });
      await prisma.moreLessDay.create({ data: { date, no, rounds: days[i].rounds } });
      console.log(`${date}  #${no}  ${days[i].rounds.length} rounds`);
    }
    console.log(`Done: ${count} days.`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
