import { redirect } from "next/navigation";

/** Insights now lives at the bottom of the Analyst dashboard. */
export default function InsightsRedirect() {
  redirect("/analyst#insights");
}
