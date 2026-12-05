import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { importQuiz } from "@/lib/liveQuiz";

// Behind the admin login (middleware covers /api/admin/*).
// A photo question's pictures are files on this site: "/quiz-photos/a.jpg", or "…a.jpg|…b.jpg" to show a second one with the answer.
const PHOTOS = /^\/quiz-photos\/[\w-]+\.(jpg|jpeg|png|webp)(\|\/quiz-photos\/[\w-]+\.(jpg|jpeg|png|webp))?$/;

const questionSchema = z
  .object({
    kind: z.enum(["text", "emoji", "audio", "image"]),
    prompt: z.string().trim().min(1).max(600),
    hint: z.string().trim().max(200).nullish(),
    answer: z.string().trim().min(1).max(200),
    note: z.string().trim().max(400).nullish(),
    audioUrl: z.string().trim().max(500).nullish(),
  })
  .refine((q) => q.kind !== "image" || PHOTOS.test(q.audioUrl ?? ""), { message: "A photo question needs its picture in audioUrl", path: ["audioUrl"] });

const quizSchema = z.object({
  title: z.string().trim().min(1).max(160),
  theme: z.enum(["olam", "falooda", "kadavu"]).optional(), // how the screen and the team phones look
  tiebreak: z.object({ prompt: z.string().trim().min(1).max(400), answer: z.string().trim().regex(/^\d{1,6}$/) }).nullish(),
  startRound: z.number().int().min(1).max(10).optional(), // 5 shows the first round as "Round 5" (the rounds before it were played on paper)
  rounds: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        blurb: z.string().trim().max(400).optional(),
        trial: z.boolean().optional(), // a trial round: first in the quiz, shown as "Trial round" (and nothing is scored)
        rightPoints: z.number().int().min(0).max(1000), // 0 = a practice round: nothing is scored
        wrongPenalty: z.number().int().min(0).max(1000),
        placeDecay: z.boolean(),
        questions: z.array(questionSchema).min(1).max(100),
      })
    )
    .min(1)
    .max(12),
}).refine((q) => q.rounds.every((r, i) => !r.trial || (i === 0 && r.rightPoints === 0 && r.wrongPenalty === 0)), {
  message: "Only the first round can be a trial round, and it must have no points",
  path: ["rounds"],
});

export async function POST(request: NextRequest) {
  const parsed = quizSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That quiz file isn't valid.", issues: parsed.error.flatten() }, { status: 400 });
  const id = await importQuiz(parsed.data);
  return NextResponse.json({ id }, { status: 201 });
}
