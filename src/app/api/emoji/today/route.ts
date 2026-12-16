import { NextRequest, NextResponse } from "next/server";
import { emojiGame } from "@/lib/emoji/data";

// Today's emoji puzzles, without their answers.
export async function GET(request: NextRequest) {
  try {
    const { game, days } = await emojiGame(request.nextUrl.searchParams.get("day"));
    return NextResponse.json(
      { no: game.no, days: process.env.NODE_ENV === "production" ? 0 : days, prompts: game.prompts.map((p) => ({ id: p.id, emoji: p.emoji })) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "No puzzles today." }, { status: 503 });
  }
}
