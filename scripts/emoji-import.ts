// Loads the Emoji Pictionary puzzles from the private emoji-data/ folder into the database.
//
//   DATABASE_URL=... DIRECT_URL=... npx tsx scripts/emoji-import.ts --start 2026-12-21 [--days N]
//
// --start  the date (in India) the first day is played; the days that follow get the next dates
// --days   how many days to load (default: all of them)
//
// The films the game knows (for "not this one" and "Did you mean?") are Chaakara's list, so run
// chaakara-import.ts --known on the same database first.
//
// Safety: it writes to whatever database DATABASE_URL names, so it refuses anything but this computer unless the
// command also says EMOJI_IMPORT_REMOTE=yes. It only replaces the days it is given and never touches other tables.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try { return new URL(url).host; } catch { return ""; }
})();
const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
if (!host || (!local && process.env.EMOJI_IMPORT_REMOTE !== "yes")) {
  console.error(`Refusing to write to "${host || "no database"}". Set DATABASE_URL to a database on this computer, or add EMOJI_IMPORT_REMOTE=yes on purpose.`);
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

type Day = { prompts: { emoji: string; title: string; year: number; words: number; note?: string; answers: { label: string; keys: string[] }[] }[] };
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

async function main() {
  const prisma = new PrismaClient();
  try {
    const { days } = JSON.parse(await readFile(path.join(process.cwd(), "emoji-data", "days.json"), "utf8")) as { days: Day[] };
    const count = Math.min(days.length, Number(arg("days") ?? days.length));
    for (let i = 0; i < count; i++) {
      const date = addDays(start!, i);
      const old = await prisma.emojiDay.findUnique({ where: { date } });
      // a day that is loaded again keeps its number; a new one takes the next
      const no = old ? old.no : ((await prisma.emojiDay.findFirst({ orderBy: { no: "desc" } }))?.no ?? 0) + 1;
      if (old) await prisma.emojiDay.delete({ where: { id: old.id } });
      await prisma.emojiDay.create({
        data: {
          date,
          no,
          prompts: {
            create: days[i].prompts.map((p, position) => ({
              position,
              emoji: p.emoji,
              title: p.title,
              year: p.year,
              words: p.words,
              note: p.note ?? null,
              answers: p.answers.map((a) => ({ label: a.label, keys: a.keys })),
            })),
          },
        },
      });
      console.log(`${date}  #${no}  ${days[i].prompts.length} puzzles`);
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
