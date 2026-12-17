import { Hanken_Grotesk } from "next/font/google";

// The one typeface of the More or Less game: a clean grotesque, used from regular to extra bold.
export const grotesk = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700", "800"],
  variable: "--font-grotesk",
});
