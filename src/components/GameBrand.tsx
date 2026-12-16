import Image from "next/image";

// Always the real site, even when a game is opened from a preview address or a copy of the page.
const SITE = "https://itsolamco.in";

// A quiet signature for the foot of a daily game's start and end screens: our logo (back to the home page)
// beside a line about the live nights. Never shown while a game is being played.
export default function BrandFooter({ dark = false, logo = true }: { dark?: boolean; logo?: boolean }) {
  return (
    <footer
      className={`mt-6 flex items-center justify-center gap-4 pt-5 ${dark ? "text-[#F3E6C4]" : "text-[#1C1712]"}`}
      style={{ borderTop: "1px solid color-mix(in srgb, currentColor 18%, transparent)" }}
    >
      {logo && (
        <a href={SITE} aria-label="It's Olam Company, home page" className="inline-flex min-h-11 shrink-0 items-center">
          <Image
            src="/logo.png"
            alt="It's Olam Company"
            width={2000}
            height={1042}
            className={`h-8 w-auto ${dark ? "opacity-90 brightness-0 invert" : ""}`}
          />
        </a>
      )}
      <p className="m-0 font-mono text-[11px] leading-relaxed tracking-[0.08em] opacity-80">
        Want to play this live?
        <br />
        <a href={SITE} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:opacity-70">
          Join a quiz night →
        </a>
      </p>
    </footer>
  );
}
