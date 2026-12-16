import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

// Which prompts this player has finished today (answered, passed or run out of time), kept in a signed cookie.
// The "deep answers" shown afterwards are only sent for prompts on that list, so nobody can read a prompt's rare
// answers before playing it.

const NAME = "ck_done";
const sign = (body: string) => createHmac("sha256", process.env.SESSION_SECRET ?? "chaakara-dev-only").update(body).digest("base64url");

function parse(raw: string | undefined, date: string): string[] {
  if (!raw) return [];
  const [body, mac] = raw.split(".");
  if (!body || !mac) return [];
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return [];
  try {
    const v = JSON.parse(Buffer.from(body, "base64url").toString()) as { d?: string; p?: string[] };
    return v.d === date && Array.isArray(v.p) ? v.p.filter((x) => typeof x === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function finishedPrompts(request: NextRequest, date: string): string[] {
  return parse(request.cookies.get(NAME)?.value, date);
}

/** Adds a prompt to the finished list on this response. */
export function markFinished(request: NextRequest, response: NextResponse, date: string, promptId: string) {
  const list = [...new Set([...finishedPrompts(request, date), promptId])];
  const body = Buffer.from(JSON.stringify({ d: date, p: list })).toString("base64url");
  response.cookies.set(NAME, `${body}.${sign(body)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/chaakara",
    maxAge: 2 * 24 * 3600,
  });
  return response;
}
