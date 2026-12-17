import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// The public pages we want found. The daily games change every day, so they are marked daily.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: SITE, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/daily`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/daily/chaakara`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/daily/emoji`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/daily/more-less`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE}/nights`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${SITE}/contact`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
  ];
}
