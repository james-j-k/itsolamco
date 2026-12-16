import { NextRequest, NextResponse } from "next/server";
import { chaakaraGame } from "@/lib/chaakara/data";

// Today's prompts, without their answers.
export async function GET(request: NextRequest) {
  try {
    const { game, days } = await chaakaraGame(request.nextUrl.searchParams.get("day"));
    return NextResponse.json(
      { no: game.no, date: game.date, days, prompts: game.prompts.map((p) => ({ id: p.id, prompt: p.prompt, kind: p.kind, example: p.hints?._example })) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "No game today." }, { status: 503 });
  }
}
