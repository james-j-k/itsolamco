import type { Metadata } from "next";
import { BRAND, SITE } from "@/lib/site";

// What search engines and link previews see for the daily games. One place, so the hub, the games and the
// sitemap always agree.
export const DAILY = {
  hub: {
    path: "/daily",
    name: "Daily Malayalam movie games",
    title: `Daily Malayalam Movie Games | ${BRAND}`,
    description:
      "Free daily Malayalam movie games: guess Mollywood films from emojis, play More or Less and Chaakara. A new game every day, no sign-up, made for your phone.",
  },
  chaakara: {
    path: "/daily/chaakara",
    name: "Chaakara (ചാകര)",
    title: `Chaakara (ചാകര): Daily Malayalam Movie Game | ${BRAND}`,
    description:
      "Chaakara is a free daily Malayalam cinema game. Five prompts a day: name a Mollywood film or character, and the rarer your answer, the better your catch.",
  },
  emoji: {
    path: "/daily/emoji",
    name: "Emoji Pictionary",
    title: `Emoji Pictionary: Guess the Malayalam Movie | ${BRAND}`,
    description:
      "A free daily Malayalam movie game. Five rows of emoji, each one a Mollywood film. Guess it in three tries and share your score. New puzzles every day.",
  },
  moreLess: {
    path: "/daily/more-less",
    name: "More or Less",
    title: `More or Less: Malayalam Movie Guessing Game | ${BRAND}`,
    description:
      "A free daily Malayalam movie game. Is the next film's box office, IMDb rating or release date more or less? Nine questions, a new game every day.",
  },
} as const;

type Page = (typeof DAILY)[keyof typeof DAILY];

// The site's share card (src/app/opengraph-image.png). A page that sets its own openGraph must name it again.
const SHARE_IMAGE = { url: "/opengraph-image.png", width: 1200, height: 630, alt: `${BRAND}: Malayalam movie trivia` };

export function dailyMetadata(page: Page): Metadata {
  return {
    title: page.title,
    description: page.description,
    keywords: ["daily games", "movie games", "Malayalam movie game", "Mollywood quiz", "Malayalam film quiz", "Malayalam trivia"],
    alternates: { canonical: page.path },
    openGraph: { type: "website", siteName: BRAND, locale: "en_IN", title: page.title, description: page.description, url: page.path, images: [SHARE_IMAGE] },
    twitter: { card: "summary_large_image", title: page.title, description: page.description, images: [SHARE_IMAGE.url] },
  };
}

const publisher = { "@type": "Organization", name: BRAND, url: SITE, logo: `${SITE}/logo.png` };

const breadcrumbs = (page: Page) => ({
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: SITE },
    { "@type": "ListItem", position: 2, name: "Daily games", item: `${SITE}${DAILY.hub.path}` },
    ...(page.path === DAILY.hub.path ? [] : [{ "@type": "ListItem", position: 3, name: page.name, item: `${SITE}${page.path}` }]),
  ],
});

/** Structured data for one game. */
export function gameJsonLd(page: Page) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["WebApplication", "Game"],
        name: page.name,
        url: `${SITE}${page.path}`,
        description: page.description,
        applicationCategory: "GameApplication",
        genre: "Trivia",
        operatingSystem: "Any",
        inLanguage: ["en", "ml"],
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
        publisher,
      },
      breadcrumbs(page),
    ],
  };
}

/** Structured data for the list of games. */
export function hubJsonLd() {
  const games = [DAILY.chaakara, DAILY.emoji, DAILY.moreLess];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: DAILY.hub.name,
        url: `${SITE}${DAILY.hub.path}`,
        description: DAILY.hub.description,
        inLanguage: "en",
        isPartOf: { "@type": "WebSite", name: BRAND, url: SITE },
        publisher,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: games.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.name, url: `${SITE}${g.path}` })),
        },
      },
      breadcrumbs(DAILY.hub),
    ],
  };
}
