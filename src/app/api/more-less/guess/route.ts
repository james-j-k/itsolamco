import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { moreLessGame } from "@/lib/moreLess/data";
import { isRateLimited } from "@/lib/rateLimit";

const body = z.object({
  day: z.number().int().min(1).max(60).optional(),
  round: z.number().int().min(0).max(2),
  q: z.number().int().min(0).max(2), // which pair of the round
  pick: z.union([z.literal(0), z.literal(1)]), // the film the player tapped: left or right
});

// One answer: which film has more. Both numbers are only sent now, after the player has chosen.
export async function POST(request: NextRequest) {
  if (isRateLimited(request, "more-less-guess", 600)) return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Tap one of the two films." }, { status: 400 });
  const { round, q, pick } = parsed.data;
  const { game } = await moreLessGame(parsed.data.day).catch(() => ({ game: null }));
  const pair = game?.rounds[round]?.pairs[q];
  if (!pair) return NextResponse.json({ error: "That question isn't in today's game." }, { status: 404 });
  const winner = pair[0].v > pair[1].v ? 0 : 1;
  return NextResponse.json({ correct: pick === winner, winner, values: [pair[0].v, pair[1].v], est: [!!pair[0].est, !!pair[1].est] });
}
