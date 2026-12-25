// k6 load test (FR-M12-06, Plan 10.7). Owner: Person C.
//   npx tsx loadtest/prepare.ts            (once, against a disposable *_loadtest database)
//   k6 run -e BASE_URL=http://localhost:3000 loadtest/checkin.js
// Scenarios:
//   checkin  300 employees check in over 5 minutes (each once), through the real check-in server action
//   browse   100 concurrent users open the leave and agents pages for 5 minutes
//   agents   one scheduler tick during the traffic; seed 20 due agents in the disposable database
// Targets: check-in p95 < 500 ms, pages p95 < 1.5 s, errors < 0.5 percent.
import http from "k6/http";
import { check, sleep } from "k6";
import { SharedArray } from "k6/data";
import { Counter } from "k6/metrics";
import exec from "k6/execution";

const BASE = __ENV.BASE_URL || "http://localhost:3000";
const prep = JSON.parse(open("./.sessions.json"));
const cookies = new SharedArray("cookies", () => prep.cookies);
const checkinAttempts = new Counter("checkin_attempts");
const CHECKINS = Number(__ENV.CHECKINS || cookies.length);
const BROWSERS = Number(__ENV.BROWSERS || 100);
const DURATION = __ENV.DURATION || "5m";
const CRON_SECRET = __ENV.CRON_SECRET;
if (!CRON_SECRET) throw new Error("Set CRON_SECRET for the disposable app");
if (!prep.adminCookie || !Number.isInteger(CHECKINS) || CHECKINS < 1 || CHECKINS > cookies.length) {
  throw new Error("Prepare an admin session and at least one distinct employee session per check-in");
}
if (!Number.isInteger(BROWSERS) || BROWSERS < 1) throw new Error("BROWSERS must be a positive integer");

export const options = {
  scenarios: {
    // 300 check-ins spread evenly over 5 minutes (one per second), each employee once.
    checkin: {
      executor: "constant-arrival-rate",
      exec: "checkIn",
      rate: CHECKINS,
      timeUnit: DURATION,
      duration: DURATION,
      preAllocatedVUs: 20,
      maxVUs: 100,
    },
    browse: {
      executor: "constant-vus",
      exec: "browse",
      vus: BROWSERS,
      duration: DURATION,
    },
    agents: {
      executor: "shared-iterations",
      exec: "runAgents",
      vus: 1,
      iterations: 1,
      startTime: __ENV.AGENTS_START || "10s",
      maxDuration: "70s",
    },
  },
  thresholds: {
    "http_req_duration{scenario:checkin}": ["p(95)<500"],
    "http_req_duration{scenario:browse}": ["p(95)<1500"],
    "http_req_duration{name:/agents}": ["p(95)<1500"],
    "http_req_duration{name:/portal/leave}": ["p(95)<1500"],
    "http_req_failed": ["rate<0.005"],
    "checks": ["rate>0.995"],
    "checks{scenario:checkin}": ["rate>0.995"],
    "checks{scenario:browse}": ["rate>0.995"],
    "checks{scenario:agents}": ["rate==1"],
    "checkin_attempts": [`count==${CHECKINS}`],
    "dropped_iterations": ["count==0"],
  },
};

const jar = (i) => ({ cookies: { orq_session_v3: cookies[i % cookies.length] } });

export function checkIn() {
  const i = exec.scenario.iterationInTest;
  // Arrival-rate executors can schedule a final extra iteration at the duration boundary.
  if (i >= CHECKINS) return;
  checkinAttempts.add(1);
  const res = http.post(`${BASE}/portal/attendance`, "[]", {
    ...jar(i),
    headers: { "Next-Action": prep.checkInAction, "Content-Type": "text/plain;charset=UTF-8", Accept: "text/x-component" },
    tags: { name: "check-in" },
  });
  check(res, {
    "check-in 200": (r) => r.status === 200,
    "check-in ok": (r) => r.body && r.body.includes('"ok":true'),
    "check-in created": (r) => r.body && r.body.includes('"already":false'),
  });
}

export function browse() {
  // Employees open the leave page; admins open the agents page (employees cannot see it).
  const i = exec.vu.idInTest;
  const agents = i % 2 === 1;
  const page = agents ? "/agents" : "/portal/leave";
  const params = agents ? { cookies: { orq_session_v3: prep.adminCookie } } : jar(i);
  const res = http.get(`${BASE}${page}`, { ...params, tags: { name: page }, redirects: 0 });
  check(res, { "page 200": (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);
}

export function runAgents() {
  const res = http.get(`${BASE}/api/cron/agents`, {
    headers: { Authorization: `Bearer ${CRON_SECRET}` },
    timeout: "65s",
    tags: { name: "agent scheduler" },
  });
  check(res, {
    "scheduler 200": (r) => r.status === 200,
    "scheduler ran 20 agents": (r) => {
      try { return r.json().agents.ran === 20; } catch { return false; }
    },
  });
}
