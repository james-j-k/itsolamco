// Meta Pixel, for the ads of a venue we run a night with. It is the same loader Meta hands out, with two things
// switched off so that it reports only what we tell it to:
//   - autoConfig: no reading of buttons, form boxes or page details on its own (the page asks for names and phones)
//   - disablePushState: no extra page views when someone moves on to other pages of the site
// If Meta's script is blocked (an ad blocker, a bad connection) nothing else on the page is affected.

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
  allowDuplicatePageViews?: boolean;
};

type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq };

// A developer's own machine must never show up in the venue's numbers
const isLocal = (host: string) => /^(localhost$|127\.|192\.168\.|10\.|\[::1\]$)/.test(host);

function load(pixelId: string): Fbq | null {
  const w = window as PixelWindow;
  if (w.fbq) return w.fbq;
  if (isLocal(window.location.hostname)) return null;

  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  fbq.disablePushState = true;
  // Home page, then the registration page, without a reload: both are pages seen (Meta drops the second one otherwise)
  fbq.allowDuplicatePageViews = true;
  w.fbq = fbq;
  w._fbq ??= fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  fbq("set", "autoConfig", false, pixelId);
  fbq("init", pixelId);
  return fbq;
}

export function trackPageView(pixelId: string) {
  load(pixelId)?.("track", "PageView");
}

// Only counts where the pixel was loaded by the page. Nothing about the team is sent.
export function trackRegistration() {
  (window as PixelWindow).fbq?.("track", "CompleteRegistration");
}
