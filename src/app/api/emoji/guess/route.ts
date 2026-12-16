import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { check, checkPicked } from "@/lib/chaakara/match";
import { emojiGame } from "@/lib/emoji/data";
import { isRateLimited } from "@/lib/rateLimit";

const body = z.object({
  promptId: z.string().max(10),
  day: z.number().int().min(1).max(60).optional(),
  attempt: z.number().int().min(1).max(3), // which try this is; the hints and the reveal depend on it
  warned: z.number().int().min(0).max(10).default(0), // free warnings already used on this puzzle for names that are not films
  text: z.string().max(80).optional(),
  picked: z.string().max(120).optional(), // a "Did you mean?" option that was tapped
});

const FREE_WARNINGS = 3;

export async function POST(request: NextRequest) {
  if (isRateLimited(request, "emoji-guess", 400)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.text && !parsed.data.picked)) return NextResponse.json({ error: "Type an answer." }, { status: 400 });
  const { attempt, warned } = parsed.data;

  const { game, films } = await emojiGame(parsed.data.day).catch(() => ({ game: null, films: [] }));
  const prompt = game?.prompts.find((p) => p.id === parsed.data.promptId);
  if (!prompt) return NextResponse.json({ error: "That puzzle isn't in today's game." }, { status: 404 });

  const v = parsed.data.picked ? checkPicked(parsed.data.picked, prompt.answers, films) : check(parsed.data.text ?? "", prompt.answers, films);
  if (v.kind === "correct") return NextResponse.json({ kind: "correct", label: v.answer.label, points: 4 - attempt, note: prompt.note ?? null });
  // a "Did you mean?" or a too-short answer does not use up a try; a wrong film does
  if (v.kind === "didYouMean" || (v.kind === "wrong" && v.reason === "tooShort")) return NextResponse.json(v);
  // a name that is not a film at all: three free warnings per puzzle, then it costs a try like any wrong film
  if (v.kind === "wrong" && warned < FREE_WARNINGS) return NextResponse.json({ kind: "warning", used: warned + 1, of: FREE_WARNINGS });
  const out = attempt >= 3
    ? { ...v, over: true, label: prompt.answers[0].label, note: prompt.note ?? null }
    : { ...v, hint: attempt === 1 ? `${prompt.words} word${prompt.words === 1 ? "" : "s"}` : `Released in ${prompt.year}` };
  return NextResponse.json(out);
}
