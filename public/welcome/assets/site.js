(() => {
  const cfg = window.ORQESTRA || {};
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Demo links and download buttons come from config.js
  $$("[data-demo]").forEach(a => { if (cfg.DEMO_URL) a.href = cfg.DEMO_URL; });
  const dlg = $("#dlg");
  $$("[data-download]").forEach(b => {
    if (cfg.DOWNLOAD_URL) { const a = document.createElement("a"); a.className = b.className; a.href = cfg.DOWNLOAD_URL; a.innerHTML = b.innerHTML; a.setAttribute("download", ""); b.replaceWith(a); }
    else b.addEventListener("click", () => { closeDrawer(); dlg.showModal(); });
  });
  if (cfg.DOWNLOAD_URL) $$("[data-soon]").forEach(s => s.remove());
  $("#dlg-x").addEventListener("click", () => dlg.close());
  $("#dlg-how").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });

  // nav: solid after the hero, current section highlighted
  const nav = $("#nav");
  const setNav = () => nav.classList.toggle("solid", scrollY > 80);
  setNav(); addEventListener("scroll", () => requestAnimationFrame(setNav), { passive: true });
  const links = $$(".links a");
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(l => l.classList.toggle("on", l.getAttribute("href") === "#" + e.target.id)); }), { rootMargin: "-45% 0px -50% 0px" });
  ["features", "how", "security", "faq"].forEach(id => io.observe($("#" + id)));

  // mobile drawer
  const burger = $("#burger"), drawer = $("#drawer");
  function closeDrawer() { drawer.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); burger.setAttribute("aria-label", "Open menu"); document.body.style.overflow = ""; }
  burger.addEventListener("click", () => {
    const open = !drawer.classList.contains("open");
    drawer.classList.toggle("open", open); burger.setAttribute("aria-expanded", String(open)); burger.setAttribute("aria-label", open ? "Close menu" : "Open menu"); document.body.style.overflow = open ? "hidden" : "";
  });
  $$("#drawer a").forEach(a => a.addEventListener("click", closeDrawer));
  addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });
  burger.style.zIndex = 60; $(".nav-cta").style.position = "relative";

  // reveal once
  const rv = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); rv.unobserve(e.target); } }), { threshold: .12 });
  $$(".rv").forEach(el => rv.observe(el));

  // device tilt flattens as you scroll
  const dev = $(".device");
  if (!reduce) {
    const tick = () => { const y = Math.min(scrollY, 520) / 520; dev.style.setProperty("--tilt", (8 - 8 * y) + "deg"); dev.style.setProperty("--lift", (-24 * y) + "px"); };
    tick(); addEventListener("scroll", () => requestAnimationFrame(tick), { passive: true });
  } else dev.style.setProperty("--tilt", "0deg");

  // showcase tabs
  const tabs = $$(".tab"), panes = $$(".pane"), imgs = $$("#shot img");
  function pick(i, focus) {
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; });
    panes.forEach((p, k) => p.classList.toggle("on", k === i));
    imgs.forEach((m, k) => m.classList.toggle("on", k === i));
    if (focus) tabs[i].focus();
  }
  tabs.forEach((t, i) => { t.addEventListener("click", () => pick(i)); t.addEventListener("keydown", e => {
    if (e.key === "ArrowRight") { e.preventDefault(); pick((i + 1) % tabs.length, true); }
    if (e.key === "ArrowLeft") { e.preventDefault(); pick((i + tabs.length - 1) % tabs.length, true); } }); });
  // gentle autoplay until the visitor touches it
  let auto = null, cur = 0, touched = false;
  const show = $(".show");
  ["pointerdown", "keydown"].forEach(ev => $(".tabs").addEventListener(ev, () => { touched = true; clearInterval(auto); }));
  new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting && !touched && !reduce) { clearInterval(auto); auto = setInterval(() => { cur = (cur + 1) % tabs.length; pick(cur); }, 5500); }
    else clearInterval(auto);
  }), { threshold: .4 }).observe(show);

  // role tabs
  const rt = $$(".rtab"), rp = $$(".rpane");
  rt.forEach((t, i) => t.addEventListener("click", () => { rt.forEach((x, k) => x.setAttribute("aria-selected", String(k === i))); rp.forEach((p, k) => p.hidden = k !== i); }));

  // tagline: words light up as they cross the middle of the screen
  const tl = $("#tagline"), words = tl.textContent.trim().split(/\s+/);
  tl.innerHTML = words.map((w, i) => `<span class="w${/^(evidence|person|decision)/i.test(w) ? " acc" : ""}">${w}</span>`).join(" ");
  const ws = $$(".w", tl);
  if (reduce) ws.forEach(w => w.classList.add("on"));
  else {
    const upd = () => { const line = innerHeight * .62; ws.forEach(w => w.classList.toggle("on", w.getBoundingClientRect().top < line)); };
    upd(); addEventListener("scroll", () => requestAnimationFrame(upd), { passive: true }); addEventListener("resize", upd);
  }

  // copy buttons
  $$("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.lastElementChild.textContent = "Copied"; } catch { b.lastElementChild.textContent = "Press Ctrl C"; }
    setTimeout(() => b.lastElementChild.textContent = "Copy", 1800);
  }));
})();

(() => {
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ic = n => `<svg class="i"><use href="#i-${n}"/></svg>`;

  // every feature, grouped
  const F = [
    ["dash","Dashboard","Who is in, late and away today, pending requests, attendance trend, open roles and recent activity.","people"],
    ["users","People directory","Search, departments, managers, status, photos, CSV import and account invites.","people"],
    ["clock","Attendance","Check in and out, late detection from your work policy, month views and a team view.","people"],
    ["cal","Leave","Types, yearly balances, approval with a note, a calendar of who is away and a personal .ics feed.","people"],
    ["door","Exit handover","A task list per leaving person, a successor, warnings when behind, and data retention after.","people"],
    ["list","Tasks","Assign, accept or decline, submit for review, approve or send back. Overdue and on time rates.","work"],
    ["flow","Projects","Anyone starts one and invites people. Board, team, discussion and about tabs.","work"],
    ["msg","Messages","Write to people or a whole department, reply to everyone, per person delete.","work"],
    ["folder","Files","Share a file with colleagues, stored on your FTP server or in the database.","work"],
    ["mega","Announcements","Post to everyone with an approval step for non admins, and unread counts.","work"],
    ["brief","Hiring pipeline","Jobs, applications, stages, scorecards, interviews and offers with approval.","hiring"],
    ["globe","Public jobs site","Open roles, candidate accounts, applications, status pages and my applications.","hiring"],
    ["mic","AI interview","Full screen room, one question at a time, by voice on the candidate's device or typing.","hiring"],
    ["shield","Best evidence first","Applicants ordered by evidence against your criteria, with reasons. No score.","hiring"],
    ["cal","Candidates pick the time","Offer 2 to 5 interview times, the candidate books one, and it lands in both calendars.","hiring"],
    ["file","Offer letters","Start date, reply by date and terms as a PDF. Accept by typing a name, or decline.","hiring"],
    ["users","Website audience","Everyone who signed up on the jobs site, with applications and contact details.","hiring"],
    ["wallet","Salary and payslips","Packages, advances, monthly payroll and a payslip PDF that shows its working.","money"],
    ["chart","Reports","Attendance, leave, hiring funnel, payroll and headcount as CSV or PDF.","money"],
    ["bot","Orqi assistant","Ask about your own company. Read only, respects roles, and company wide questions are logged.","ai"],
    ["flow","Agents","Describe a watcher in words. It compiles to a checked workflow and proposes actions for approval.","ai"],
    ["spark","Evidence checked AI review","CV claims marked verified, self reported or missing, so you know what to confirm.","ai"],
    ["gear","Your AI endpoint","Address, key, model, limits and a Test button. No drop downs, nothing to guess.","ai"],
    ["bell","Notifications","A bell on every page, optional email, and daily reminders for work that is due.","trust"],
    ["file","Logbook","Who did what and when, including downloads. Super Admin only.","trust"],
    ["lock","Sealed secrets","AI, FTP and email keys are encrypted at rest and never sent to the browser.","trust"],
    ["key","API and webhooks","Read only API with scoped keys, signed webhooks and calendar feeds.","trust"],
    ["shield","Privacy tools","Consent records, data export, anonymising and retention for candidates.","trust"],
    ["key","Single sign on","Optional sign in through any OpenID Connect provider.","trust"],
    ["monitor","Desktop app","An optional Tauri window that runs Orqestra on your computer in fast mode.","trust"],
  ];
  const MAIN = ["Hiring pipeline","AI interview","Dashboard","Leave","Best evidence first","Salary and payslips","Orqi assistant","Agents","Reports","Candidates pick the time","Offer letters","Notifications"];
  F.sort((a, b) => { const x = MAIN.indexOf(a[1]), y = MAIN.indexOf(b[1]); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
  const PH = ["office","pavilion","marsh","river","confluence","stones","bay","pond"];
  const label = {people:"People",work:"Work",hiring:"Hiring",money:"Money",ai:"AI",trust:"Trust"};
  const grid = $("#fgrid");
  grid.innerHTML = F.map(([i,t,d,g]) => `<article class="fc" data-g="${g}"><div class="ic">${ic(i)}</div><h3>${t}</h3><p>${d}</p><span class="tg">${label[g]}</span></article>`).join("");
  const cards = $$(".fc", grid);
  const show = (f) => { let k = 0; cards.forEach(c => { const ok = f === "all" || c.dataset.g === f; c.classList.remove("in"); c.classList.toggle("out", !ok); if (ok) setTimeout(() => c.classList.add("in"), reduce ? 0 : 40 * k++); }); };
  const fio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { show("all"); fio.disconnect(); } }), { threshold: .1 });
  fio.observe(grid);
  $$(".fchips button").forEach(b => b.addEventListener("click", () => { $$(".fchips button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); show(b.dataset.f); }));
  cards.forEach(c => c.addEventListener("pointermove", e => { const r = c.getBoundingClientRect(); c.style.setProperty("--mx", (e.clientX - r.left) + "px"); c.style.setProperty("--my", (e.clientY - r.top) + "px"); }));

  // marquee
  const names = F.map(f => [f[0], f[1]]);
  const row = names.map(([i,t]) => `<span class="mq">${ic(i)}${t}</span>`).join("");
  $("#marq").innerHTML = row + row;

  // scroll progress + count up
  const bar = $("#progress");
  const sp = () => { const h = document.documentElement.scrollHeight - innerHeight; bar.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`; };
  addEventListener("scroll", () => requestAnimationFrame(sp), { passive: true }); sp();
  const cio = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; cio.unobserve(e.target); const el = e.target, n = +el.dataset.n, pre = el.dataset.pre || "";
    if (reduce || n === 0) { el.textContent = pre + n; return; }
    const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 1400), v = Math.round(n * (1 - Math.pow(1 - k, 3))); el.textContent = pre + v; if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }), { threshold: .6 });
  $$("[data-n]").forEach(el => cio.observe(el));

  // magnetic buttons
  if (!reduce && matchMedia("(pointer:fine)").matches) $$(".btn-lg,.btn-dark").forEach(b => { b.classList.add("mag");
    b.addEventListener("pointermove", e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .15}px,${(e.clientY - r.top - r.height / 2) * .25}px)`; });
    b.addEventListener("pointerleave", () => b.style.transform = ""); });
  // card tilt
  if (!reduce && matchMedia("(pointer:fine)").matches) $$(".card").forEach(c => { c.addEventListener("pointermove", e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.transform = `perspective(900px) rotateX(${-y * 5}deg) rotateY(${x * 6}deg) translateY(-6px)`; }); c.addEventListener("pointerleave", () => c.style.transform = ""); });

  // hero particles
  const bg = $("#bg"), hero = $(".frame");
  if (bg && !reduce) { hero.prepend(bg); const g = bg.getContext("2d"); let W, H, P = [];
    const size = () => { W = bg.width = hero.clientWidth; H = bg.height = 880; P = Array.from({ length: Math.min(70, W / 22 | 0) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2 + .6, v: Math.random() * .35 + .1, a: Math.random() * .5 + .2 })); };
    size(); addEventListener("resize", size); let on = true; new IntersectionObserver(e => on = e[0].isIntersecting).observe(hero);
    const draw = () => { if (on) { g.clearRect(0, 0, W, H); P.forEach(p => { p.y -= p.v; p.x += Math.sin(p.y / 60) * .2; if (p.y < -4) { p.y = H + 4; p.x = Math.random() * W; } g.fillStyle = `rgba(255,255,255,${p.a})`; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.3); g.fill(); }); } requestAnimationFrame(draw); }; draw(); }

  // live: pipeline board
  const board = $("#board");
  if (board) {
    const cols = $$(".col", board); board.style.position = "relative", ppl = [["Nadia R.","Product Designer","#1a7fbf"],["Imran H.","Sales Executive","#3ecf8e"],["Tania S.","Frontend Engineer","#ffb703"],["Rafi A.","Support Lead","#ff6b6b"],["Mehnaz K.","Data Analyst","#8b5cf6"]];
    const st = ppl.map((_, i) => i % 4); const els = ppl.map(([n, r, c]) => { const d = document.createElement("div"); d.className = "pc"; d.style.setProperty("--c", c); d.innerHTML = `${n}<small>${r}</small>`; board.appendChild(d); return d; });
    const place = () => { const used = [0,0,0,0]; els.forEach((d, i) => { const c = st[i], k = used[c]++; d.style.left = 0; d.style.top = 0; d.style.transform = `translate(${cols[c].offsetLeft + 8 + k * 104}px,${cols[c].offsetTop + 18}px)`; }); };
    place(); addEventListener("resize", place);
    if (!reduce) setInterval(() => { const i = Math.random() * els.length | 0; st[i] = (st[i] + 1) % 4; place(); }, 1800);
  }

  // live: AI interview orb + typed question
  const orb = $("#orb");
  if (orb) { const g = orb.getContext("2d"), N = 420, pts = Array.from({ length: N }, (_, i) => ({ a: i / N * 6.283, o: Math.random() * 6.283, s: .6 + Math.random() * .8 }));
    let vis = true; new IntersectionObserver(e => vis = e[0].isIntersecting).observe(orb);
    const f = t => { if (vis) { g.clearRect(0, 0, 320, 320); const lvl = reduce ? .3 : .5 + .5 * Math.sin(t / 380) * Math.sin(t / 970); pts.forEach(p => { const r = 84 + lvl * 22 * Math.sin(p.a * 5 + t / 420 + p.o) + Math.sin(t / 700 + p.o) * 6 * p.s; const x = 160 + Math.cos(p.a + t / 5200) * r, y = 160 + Math.sin(p.a + t / 5200) * r; g.fillStyle = `rgba(${127 + (p.s * 60 | 0)},${208},255,${.35 + .5 * p.s / 1.4})`; g.beginPath(); g.arc(x, y, 1.9, 0, 6.3); g.fill(); }); } requestAnimationFrame(f); }; requestAnimationFrame(f);
    const qs = ["Tell me about a time a plan changed late.","How do you decide what to do first when everything is urgent?","What did you learn from your last project?"], q = $("#iq"); let qi = 0;
    const type = () => { const t = qs[qi++ % qs.length]; let k = 0; q.firstChild && (q.textContent = ""); const id = setInterval(() => { q.textContent = t.slice(0, ++k); if (k >= t.length) { clearInterval(id); setTimeout(type, 2600); } }, reduce ? 0 : 32); if (reduce) { q.textContent = t; clearInterval(id); } };
    type(); }

  // live: notification toasts
  const tw = $("#toasts");
  if (tw) { const T = [["cal","Leave approved","Annual leave, 3 days"],["wallet","Payslip is ready","November, download as PDF"],["list","A teammate gave you a task","Due Thursday"],["mic","AI interview finished","Evidence ready to review"],["brief","New application","Product Designer"],["flow","Project invite","Accept or decline"]]; let n = 0;
    const add = () => { const [i, t, d] = T[n++ % T.length]; const el = document.createElement("div"); el.className = "toast"; el.innerHTML = `<i>${ic(i)}</i><div><b>${t}</b><span>${d}</span></div>`; tw.prepend(el); while (tw.children.length > 4) tw.lastChild.remove(); };
    add(); add(); if (!reduce) setInterval(add, 2200); }
})();

(() => {
  const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // hero slideshow
  const sl = $$("#slides .sl"); let si = 0;
  if (sl.length > 1 && !reduce) setInterval(() => { sl[si].classList.remove("on"); si = (si + 1) % sl.length; sl[si].classList.add("on"); }, 6500);
  // carousel
  const tr = $("#fgrid"), prev = $(".cb.prev"), next = $(".cb.next"), dots = $("#cdots");
  const vis = () => $$(".fc", tr).filter(c => !c.classList.contains("out"));
  const step = () => { const c = vis()[0]; return c ? c.offsetWidth + 16 : 300; };
  const ND = 8;
  const buildDots = () => { dots.innerHTML = Array.from({ length: ND }, (_, i) => `<button aria-label="Go to part ${i + 1} of ${ND}"></button>`).join(""); $$("button", dots).forEach((b, i) => b.addEventListener("click", () => { const max = tr.scrollWidth - tr.clientWidth; tr.scrollTo({ left: max * i / (ND - 1), behavior: "smooth" }); })); upd(); };
  const upd = () => { const max = Math.max(1, tr.scrollWidth - tr.clientWidth), k = Math.round(tr.scrollLeft / max * (ND - 1)); $$("button", dots).forEach((b, i) => b.classList.toggle("on", i === k)); prev.disabled = tr.scrollLeft < 8; next.disabled = tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 8; };
  prev.addEventListener("click", () => tr.scrollBy({ left: -step() * 2, behavior: "smooth" }));
  next.addEventListener("click", () => tr.scrollBy({ left: step() * 2, behavior: "smooth" }));
  tr.addEventListener("scroll", () => requestAnimationFrame(upd), { passive: true });
  tr.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); next.click(); } if (e.key === "ArrowLeft") { e.preventDefault(); prev.click(); } });
  // drag with mouse
  let down = false, sx = 0, sl0 = 0, moved = 0;
  tr.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") return; down = true; sx = e.clientX; sl0 = tr.scrollLeft; moved = 0; tr.classList.add("drag"); });
  addEventListener("pointermove", e => { if (!down) return; moved = e.clientX - sx; tr.scrollLeft = sl0 - moved; });
  addEventListener("pointerup", () => { down = false; tr.classList.remove("drag"); });
  // autoplay until touched
  let auto = null, touched = false; const go = () => { if (tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 8) tr.scrollTo({ left: 0, behavior: "smooth" }); else tr.scrollBy({ left: step(), behavior: "smooth" }); };
  ["pointerdown", "keydown", "wheel", "touchstart"].forEach(ev => $(".car").addEventListener(ev, () => { touched = true; clearInterval(auto); }, { passive: true }));
  new IntersectionObserver(es => es.forEach(e => { clearInterval(auto); if (e.isIntersecting && !touched && !reduce) auto = setInterval(go, 3600); }), { threshold: .5 }).observe(tr);
  $$(".fchips button").forEach(b => b.addEventListener("click", () => { tr.scrollTo({ left: 0 }); setTimeout(buildDots, 700); }));
  addEventListener("resize", buildDots); setTimeout(buildDots, 300);
})();
