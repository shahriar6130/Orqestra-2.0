"use client";
// "Good afternoon, Name" and the live time, in Dhaka. Rendered without the time on the
// server and filled in on the client, so it never disagrees with the server's clock.
import { useSyncExternalStore } from "react";

const ZONE = "Asia/Dhaka";

function subscribe(onChange: () => void) {
  const tick = () => {
    if (!document.hidden) onChange();
  };
  const id = setInterval(tick, 15000);
  document.addEventListener("visibilitychange", tick);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", tick);
  };
}
const snapshot = () => Math.floor(Date.now() / 15000);
const serverSnapshot = () => 0;

function parts(ms: number) {
  const d = new Date(ms);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hour12: false }).format(d)) % 24;
  const time = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit" }).format(d);
  return { hour, time };
}

export function Greeting({ name, dateLabel }: { name: string; dateLabel: string }) {
  const tick = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const live = tick !== 0 ? parts(tick * 15000) : null;
  const word = live ? (live.hour < 12 ? "Good morning" : live.hour < 18 ? "Good afternoon" : "Good evening") : "Welcome";
  return (
    <div>
      <p className="text-[14px] text-muted">
        {dateLabel}
        {live ? <span className="tabular-nums"> · {live.time}</span> : null}
      </p>
      <h1 className="rise mt-1 font-display text-[44px] font-normal leading-[52px] tracking-normal text-ink max-md:text-[34px] max-md:leading-[42px]">
        {word}, {name}
      </h1>
    </div>
  );
}
