"use client";

import { useEffect } from "react";
import { trackPageView } from "@/lib/metaPixel";

export default function MetaPixel({ pixelId }: { pixelId: string }) {
  useEffect(() => trackPageView(pixelId), [pixelId]);
  return null;
}
