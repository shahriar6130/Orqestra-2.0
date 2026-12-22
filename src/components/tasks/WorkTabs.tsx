import Link from "next/link";

/** The two halves of the Tasks area: individual tasks, and team projects. */
export function WorkTabs({ current, requests = 0, admin = false }: { current: "tasks" | "projects"; requests?: number; admin?: boolean }) {
  const item = (id: "tasks" | "projects", href: string, text: string, badge = 0) => (
    <Link key={id} href={href} aria-current={current === id ? "page" : undefined} className={`inline-flex h-10 items-center gap-2 border-b-2 px-4 text-[15px] ${current === id ? "border-brand font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>
      {text}{badge ? <span className="rounded-full bg-brand px-2 text-[12px] font-medium text-white tabular-nums">{badge}</span> : null}
    </Link>
  );
  return <nav aria-label="Tasks and projects" className="-mt-2 flex gap-1 border-b border-line">{item("tasks", admin ? "/tasks" : "/portal/tasks", "Tasks")}{item("projects", "/projects", "Projects", requests)}</nav>;
}
