import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { chaakaraGame } from "@/lib/chaakara/data";
import { markFinished } from "@/lib/chaakara/done";
import { isRateLimited } from "@/lib/rateLimit";

const body = z.object({ promptId: z.string().max(10), day: z.number().int().min(1).max(31).optional() });

// A prompt that ended without a right answer (passed, or the lantern went out) is finished too.
export async function POST(request: NextRequest) {
  if (isRateLimited(request, "chaakara-resolve", 200)) return NextResponse.json({ ok: false }, { status: 429 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });
  const { game } = await chaakaraGame(parsed.data.day);
  if (!game.prompts.some((p) => p.id === parsed.data.promptId)) return NextResponse.json({ ok: false }, { status: 404 });
  return markFinished(request, NextResponse.json({ ok: true }), game.date, parsed.data.promptId);
}
