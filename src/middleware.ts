import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { verifyLivePass } from "@/lib/liveKey";
import { isLiveRoute, liveCorsHeaders } from "@/lib/liveCors";
import { LIVE_PASS_HEADER } from "@/lib/liveTypes";
import { ORB_PITCH_EXPIRES_AT } from "@/lib/orbPitch";
import { KADAVU_PITCH_EXPIRES_AT } from "@/lib/kadavuPitch";

const EXPIRED_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Link expired</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#120E10;color:#F3E9D7;font:18px/1.5 system-ui,sans-serif;text-align:center;padding:24px}a{color:#F2B33D}</style></head><body><main><h1 style="font-size:28px;margin:0 0 12px">This link has expired.</h1><p>If you'd like to see it again, ask James at <a href="mailto:itsolamco@gmail.com">itsolamco@gmail.com</a>.</p><p><a href="https://itsolamco.in">itsolamco.in</a></p></main></body></html>`;

// Private, temporary pitch pages (and their videos) served from public/<name>, each with its own expiry.
function pitchPage(request: NextRequest, name: "orb" | "kadavu", expiresAt: string) {
  const { pathname } = request.nextUrl;
  const noindex = "noindex, nofollow, noarchive";

  if (Date.now() > Date.parse(expiresAt)) {
    return new NextResponse(EXPIRED_PAGE, {
      status: 410,
      headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": noindex, "Cache-Control": "no-store" },
    });
  }

  const response =
    pathname === `/${name}` || pathname === `/${name}/`
      ? NextResponse.rewrite(new URL(`/${name}/index.html`, request.url))
      : NextResponse.next();
  response.headers.set("X-Robots-Tag", noindex);
  return response;
}

// The live quiz's two web addresses: answer the browser's "may I?" question, and say yes on the real answers too.
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!isLiveRoute(pathname)) return guard(request);
  const cors = liveCorsHeaders(request.headers.get("origin"));
  if (request.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: cors });
  // the phones' own routes are public (a team's secret is checked by the route itself); only the admin ones need the guard
  const response = pathname.startsWith("/api/live/") ? NextResponse.next() : await guard(request);
  for (const [k, v] of Object.entries(cors)) response.headers.set(k, v);
  return response;
}

async function guard(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (pathname === "/orb" || pathname.startsWith("/orb/")) return pitchPage(request, "orb", ORB_PITCH_EXPIRES_AT);
  if (pathname === "/kadavu" || pathname.startsWith("/kadavu/")) return pitchPage(request, "kadavu", KADAVU_PITCH_EXPIRES_AT);

  const isLoginPage = pathname === "/admin/login";
  const isAdminApi = pathname.startsWith("/api/admin");
  const isQuizAudio = pathname.startsWith("/quiz-audio/"); // the song clips: only the logged-in quizmaster's projector can fetch them
  const isLoginApi = pathname === "/api/admin/login";

  if (isLoginPage || (isAdminApi && isLoginApi)) {
    return NextResponse.next();
  }

  // The projector page and host pad also have a second route to the server that carries no cookies. There, a signed
  // pass for that one night stands in for the sign-in, and only for that night's state and host buttons.
  const live = pathname.match(/^\/api\/admin\/live\/sessions\/([^/]+)\/(state|action)$/);
  const pass = live && request.headers.get(LIVE_PASS_HEADER);
  if (live && pass && (await verifyLivePass(pass, live[1]))) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    if (isAdminApi || isQuizAudio) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/admin/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/api/live/:path*", "/quiz-audio/:path*", "/orb", "/orb/:path*", "/kadavu", "/kadavu/:path*"],
};
