import { NextRequest, NextResponse } from "next/server";
import { moreLessGame } from "@/lib/moreLess/data";

// Today's set without any numbers: only the film names, in pairs. The numbers come back with each answer.
export async function GET(request: NextRequest) {
  try {
    const { game, days } = await moreLessGame(request.nextUrl.searchParams.get("day"));
    return NextResponse.json(
      {
        no: game.no,
        days: process.env.NODE_ENV === "production" ? 0 : days,
        rounds: game.rounds.map((r) => ({ stat: r.stat, pairs: r.pairs.map((p) => p.map((f) => f.t)) })),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "No game today." }, { status: 503 });
  }
}
