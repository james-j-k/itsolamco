import { redirect } from "next/navigation";

// itsolamco.in/daily is the short address the Chaakara share text points at. More daily games can live here later.
export default function DailyPage() {
  redirect("/daily/chaakara");
}
