// The live quiz's second route to the server is the site's other web address (see liveClient.ts), so a page on
// itsolamco.in asks itsolamco.vercel.app, and the other way round. A browser only lets that through when the server says
// so. Only those two names (and a laptop's localhost) are let in, and the requests carry no cookies at all: a night's
// secrets travel in headers the page itself adds.
const ALLOWED_ORIGIN = /^(https:\/\/(itsolamco\.in|itsolamco\.vercel\.app)|http:\/\/(localhost|127\.0\.0\.1)(:\d{2,5})?)$/;

export function liveCorsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGIN.test(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, x-team-token, x-live-pass",
    "Access-Control-Max-Age": "7200",
    Vary: "Origin",
  };
}

// The pages that may be reached by the other address: everything a phone does, plus the projector's and host pad's
// state and buttons (which need the night's signed pass on that route, exactly as before).
export function isLiveRoute(pathname: string): boolean {
  return pathname.startsWith("/api/live/") || /^\/api\/admin\/live\/sessions\/[^/]+\/(state|action)$/.test(pathname);
}
