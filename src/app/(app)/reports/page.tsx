import { redirect } from "next/navigation";

// Issues #40 and #50: Reports became Announcements. The agent impact report is still reachable from Agents.
export default function Page() {
  redirect("/announcements");
}
