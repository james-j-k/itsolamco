import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { chaakaraData } from "@/lib/chaakara/data";
import { check, checkPicked } from "@/lib/chaakara/match";
import { isRateLimited } from "@/lib/rateLimit";

const body = z.object({
  promptId: z.string().max(10),
  text: z.string().max(80).optional(), // what was typed
  picked: z.string().max(120).optional(), // a "Did you mean?" option that was tapped
});

export async function POST(request: NextRequest) {
  if (isRateLimited(request, "chaakara-guess", 400)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.text && !parsed.data.picked)) return NextResponse.json({ error: "Type an answer." }, { status: 400 });

  const { game, films, characters } = await chaakaraData();
  const prompt = game.prompts.find((p) => p.id === parsed.data.promptId);
  if (!prompt) return NextResponse.json({ error: "That prompt isn't in today's game." }, { status: 404 });

  const known = prompt.kind === "character" ? characters : films;
  const v = parsed.data.picked ? checkPicked(parsed.data.picked, prompt.answers, known) : check(parsed.data.text ?? "", prompt.answers, known);
  if (v.kind !== "correct") return NextResponse.json(v);
  const share = prompt.answers.filter((a) => a.level === v.answer.level).length;
  return NextResponse.json({
    kind: "correct",
    label: v.answer.label,
    level: v.answer.level,
    points: v.answer.points,
    note: v.answer.note ?? null,
    sameLevel: share, // how many answers share this level
  });
}
