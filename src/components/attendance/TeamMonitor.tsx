"use client";

import Link from "next/link";
import { useState } from "react";
import type { TeamLine } from "@/server/hr/attendance";
import { fmtTime } from "@/lib/format";
import { DayStatusChip } from "./StatusChip";
import { useT } from "@/components/i18n/I18nProvider";
import { ScrollableTable } from "@/components/ui/ScrollableTable";

const field = "h-10 min-w-0 rounded-control border border-line bg-surface px-3 text-sm text-ink";
const states = ["on_time", "late", "absent", "on_leave", "weekend", "holiday", "upcoming"];

export function TeamMonitor({ team, timezone }: { team: TeamLine[]; timezone: string; day?: string }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("");
  const matching = team.filter((person) => (!department || person.department === department) &&
    [person.name, person.email, person.title].some((value) => value.toLowerCase().includes(query.trim().toLowerCase())));
  const rows = matching.filter((person) => !status || person.status === status);
  const count = (value: string) => matching.filter((person) => person.status === value).length;
  const present = count("on_time") + count("late");
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-3">
      <input type="search" aria-label="Search employees" placeholder="Search name or email" value={query} onChange={(event) => setQuery(event.target.value)} className={`${field} w-full sm:w-64`} />
      <select aria-label="Filter department" value={department} onChange={(event) => setDepartment(event.target.value)} className={field}>
        <option value="">All departments</option>{[...new Set(team.map((person) => person.department).filter(Boolean))].sort().map((name) => <option key={name}>{name}</option>)}
      </select>
      <select aria-label="Filter attendance status" value={status} onChange={(event) => setStatus(event.target.value)} className={field}>
        <option value="">All statuses</option>{states.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
      </select>
      {(query || department || status) && <button className="text-sm text-brand-strong underline" onClick={() => { setQuery(""); setDepartment(""); setStatus(""); }}>Clear filters</button>}
    </div>
    <section aria-label="Attendance analytics" className="border-y border-line py-4">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[["Employees", matching.length], ["Present", present], ["Late", count("late")], ["Absent", count("absent")], ["On leave", count("on_leave")], ["Recorded hours", Math.round(matching.reduce((sum, person) => sum + person.hours, 0) * 10) / 10]].map(([label, value]) => <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
      <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line" aria-hidden>{["on_time", "late", "absent", "on_leave"].map((value, index) => <span key={value} className="bg-brand" style={{ width: `${matching.length ? count(value) / matching.length * 100 : 0}%`, opacity: 1 - index * 0.2 }} />)}</div>
    </section>
    <p role="status" className="text-sm text-muted">{rows.length} of {matching.length} employees</p>
    <ScrollableTable label={t("table.attendance")} hint={t("table.scroll_hint")}><table className="w-full text-left text-sm">
      <caption className="sr-only">Employee attendance</caption>
      <thead><tr>{["Employee", "Department", "Check in", "Check out", "Hours", "Status"].map((label) => <th key={label} className="whitespace-nowrap pb-3 pr-5 font-semibold">{label}</th>)}</tr></thead>
      <tbody className="divide-y divide-line">{rows.map((person) => <tr key={person.employeeId}>
        <td className="py-3 pr-5"><Link className="font-bold text-brand-strong hover:underline" href={`/employees/${person.employeeId}`}>{person.name}</Link><div className="text-xs text-muted">{person.title}</div><div className="text-xs text-muted">{person.email}</div></td>
        <td className="pr-5">{person.department || "—"}</td><td className="whitespace-nowrap pr-5">{fmtTime(person.checkIn, timezone)}</td><td className="whitespace-nowrap pr-5">{fmtTime(person.checkOut, timezone)}</td><td className="pr-5 tabular-nums">{person.hours}</td><td><DayStatusChip status={person.status} /></td>
      </tr>)}</tbody>
    </table></ScrollableTable>
    {!rows.length && <p>No matching employees.</p>}
  </div>;
}
