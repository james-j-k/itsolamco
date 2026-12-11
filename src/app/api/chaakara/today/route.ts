import { NextResponse } from "next/server";
import { chaakaraData } from "@/lib/chaakara/data";

// Today's prompts, without their answers.
export async function GET() {
  const { game } = await chaakaraData();
  return NextResponse.json(
    { no: game.no, date: game.date, prompts: game.prompts.map((p) => ({ id: p.id, prompt: p.prompt, kind: p.kind })) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
