// The fixed frames of the main list pages: the card, its filter row and its column names. The page shows these the moment
// it opens, and only the rows inside wait for the database. The loading screen and the page use the very same frames,
// so nothing moves when the data arrives.
import { Card } from "@/components/ui/Card";
import { DotsLoader } from "@/components/ui/DotsLoader";

const field = "inline-flex h-9 items-center rounded-control border border-line bg-surface px-3 text-[13px]";
const big = "inline-flex h-11 items-center rounded-control border border-line bg-surface px-3 text-[15px]";

function Rows() {
  return <div role="status" aria-busy="true" aria-label="Loading" className="grid place-items-center py-14"><DotsLoader /></div>;
}

function Head({ names, cls, headClass }: { names: { name: string; className?: string }[]; cls: string; headClass: string }) {
  return <div className="overflow-x-auto"><table className={`w-full text-left ${cls}`}><thead className={headClass}><tr>{names.map((c) => <th key={c.name} className={c.className ?? "pb-2 pr-5 font-medium"}>{c.name}</th>)}</tr></thead></table></div>;
}

export function AttendanceFrame() {
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2"><span className="text-[17px] font-semibold text-ink">Today</span><span className={`${field} w-[130px] text-muted`}>dd / mm / yyyy</span><span className={`${field} text-ink`}>Show</span></div>
      </div>
      <Head cls="text-sm" headClass="" names={["Employee", "Department", "Check in", "Check out", "Hours", "Status"].map((name) => ({ name, className: "whitespace-nowrap pb-3 pr-5 font-semibold" }))} />
      <Rows />
    </Card>
  );
}

export function EmployeesFrame() {
  return (
    <Card>
      <div className="mb-4 flex flex-wrap gap-3"><span className={`${big} w-full max-w-[360px] text-muted`}>Search by name, title or email</span><span className={`${big} text-ink`}>All departments</span><span className={`${big} px-4 text-ink`}>Filter</span></div>
      <Head cls="text-[15px]" headClass="text-[13px] text-muted" names={[{ name: "Name", className: "pb-2 font-medium" }, { name: "Title", className: "pb-2 font-medium" }, { name: "Department", className: "hidden pb-2 font-medium md:table-cell" }, { name: "Manager", className: "hidden pb-2 font-medium lg:table-cell" }, { name: "Status", className: "pb-2 font-medium" }]} />
      <Rows />
    </Card>
  );
}

export function HiringFrame() {
  return (
    <Card className="p-0">
      <Head cls="text-[15px]" headClass="border-b border-line text-[13px] text-muted" names={[{ name: "Job", className: "px-6 py-3 font-medium" }, { name: "Status", className: "px-3 py-3 font-medium" }, { name: "Website", className: "px-3 py-3 font-medium" }, { name: "Work mode", className: "px-3 py-3 font-medium" }, { name: "Applications", className: "px-3 py-3 text-right font-medium" }, { name: "Created", className: "px-6 py-3 text-right font-medium" }]} />
      <Rows />
    </Card>
  );
}

/** For pages made of several cards: one card with the dots, where the first one will be. */
export function CardFrame() {
  return <Card><Rows /></Card>;
}
