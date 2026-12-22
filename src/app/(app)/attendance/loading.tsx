import { AttendanceFrame } from "@/components/layout/frames";
import { NavTitle } from "@/components/layout/NavTitle";

// Exactly what the page shows before its data arrives: the same title and the same frame.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <NavTitle fallback="Attendance" />
      <AttendanceFrame />
    </div>
  );
}
