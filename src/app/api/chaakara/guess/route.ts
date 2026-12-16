import { appendFile } from "node:fs/promises";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { chaakaraGame, countPick } from "@/lib/chaakara/data";
import { markFinished } from "@/lib/chaakara/done";
import { check, checkPicked } from "@/lib/chaakara/match";
import { isRateLimited } from "@/lib/rateLimit";

const body = z.object({
  promptId: z.string().max(10),
  day: z.number().int().min(1).max(31).optional(), // a day of the draft week; none = the sample game
  text: z.string().max(80).optional(), // what was typed
  picked: z.string().max(120).optional(), // a "Did you mean?" option that was tapped
});

export async function POST(request: NextRequest) {
  if (isRateLimited(request, "chaakara-guess", 400)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.text && !parsed.data.picked)) return NextResponse.json({ error: "Type an answer." }, { status: 400 });

  const { game, films, characters } = await chaakaraGame(parsed.data.day);
  const prompt = game.prompts.find((p) => p.id === parsed.data.promptId);
  if (!prompt) return NextResponse.json({ error: "That prompt isn't in today's game." }, { status: 404 });

  const known = prompt.kind === "character" ? characters : films;
  const v = parsed.data.picked ? checkPicked(parsed.data.picked, prompt.answers, known) : check(parsed.data.text ?? "", prompt.answers, known, prompt.kind === "character");
  if (v.kind !== "correct") {
    // while playtesting on this computer, keep what was turned down: that is how a missing answer gets noticed
    if (process.env.NODE_ENV === "development" && parsed.data.text) {
      const line = JSON.stringify({ at: new Date().toISOString(), prompt: prompt.prompt, typed: parsed.data.text, got: v.kind });
      await appendFile(join(process.cwd(), "chaakara-data", "turned-down.log"), line + "\n").catch(() => {});
    }
    // a real film that sounds like it belongs (Thinkalazhcha is Monday, not the moon) can come with a line saying why not
    return NextResponse.json(v.kind === "notThisOne" ? { ...v, hint: prompt.hints?.[v.label] ?? null } : v);
  }
  const share = prompt.answers.filter((a) => a.level === v.answer.level).length;
  countPick(v.answer);
  return markFinished(
    request,
    NextResponse.json({
      kind: "correct",
      label: v.answer.label,
      level: v.answer.level,
      points: v.answer.points,
      note: v.answer.note ?? null,
      sameLevel: share, // how many answers share this level
    }),
    game.date,
    prompt.id,
  );
}
