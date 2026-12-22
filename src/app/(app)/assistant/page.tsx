import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ChatView, OrqiTitle } from "@/components/assistant/AssistantPanel";
import { NavTitle } from "@/components/layout/NavTitle";
import { CardFrame } from "@/components/layout/frames";
import { Card } from "@/components/ui/Card";
import { getSignedInUser } from "@/server/current-user";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

// The same assistant as the floating button, as a page of its own in the menu. What it can answer depends only on who is signed in.
export default function AssistantPage() {
  return (
    <div className="flex flex-col gap-6">
      <NavTitle fallback="Orqi" />
      <Suspense fallback={<CardFrame />}><Chat /></Suspense>
    </div>
  );
}

async function Chat() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  return (
    <Card className="flex h-[min(680px,calc(100dvh-14rem))] min-h-[420px] flex-col overflow-hidden p-0">
      <header className="border-b border-line px-5 py-3"><OrqiTitle role={user.role} /></header>
      <ChatView role={user.role} name={user.name} />
    </Card>
  );
}
