import { CardFrame } from "@/components/layout/frames";
import { NavTitle } from "@/components/layout/NavTitle";

// The page's real title and an empty card at once; the content fills the card when it arrives.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <NavTitle fallback="announcements" />
      <CardFrame />
    </div>
  );
}
