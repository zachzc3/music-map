"use strict";
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/^the /, "").replace(/[^\p{L}\p{N}]+/gu, "");
const big = m => m == null ? "n/a" : m >= 1000 ? (m / 1000).toFixed(m >= 99950 ? 0 : 1) + "B" : m >= 1 ? m.toFixed(m >= 100 ? 0 : 1) + "M" : Math.max(1, Math.round(m * 1000)) + "K";
const FAMS = ["Pop", "Rock and metal", "Hip-hop", "R&B and soul", "Country and folk", "Electronic", "Latin", "Jazz, classical, score", "Other"];
const SIZE = { total: "total streams", listeners: "monthly listeners", daily: "streams a day", partners: "artists worked with" };
const cv = $("c"), ctx = cv.getContext("2d");
const st = { view: "map", fams: new Set(FAMS.keys()), y0: null, y1: null, genre: "", country: "", size: "total", lines: "both", together: 1, level: "medium", via: "fans", mine: false, sel: -1, hover: -1, chart: "total", small: false, tab: "recs", range: "" };
let D, A, songs, adj = [], fans = [], cam = { map: null, time: null, collab: null }, laneH = 1, W = 0, H = 0, col = {}, raf = 0, yLo, yHi, regionTag = [], audio = new Audio(), playing = null;
let mine = new Map();
try { mine = new Map(JSON.parse(localStorage.mapMine || "[]")); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.mapMine = JSON.stringify([...mine]); } catch { /* storage unavailable */ } };

/* ---------- listening history: songs = { key: [title, artist, { "2026-07": plays }] } ---------- */
let hist = null, histN = new Map(), histAll = new Map();
try { hist = JSON.parse(localStorage.mapHist || "null"); } catch { /* storage unavailable */ }
const has = sp => mine.has(sp) || (histAll.get(sp) || 0) >= 3;
const monthOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
const playsIn = (m, range) => { let n = 0; for (const k in m) if (k.startsWith(range)) n += m[k]; return n; };
function artistOf(name) { let i = byName(name); if (i < 0) for (const p of name.split(/,| & | x | feat\.? /i)) if ((i = byName(p)) >= 0) break; return i; }
function countHist() {
  histN = new Map(); histAll = new Map(); if (!hist) return;
  const memo = new Map();
  for (const [, a, m] of Object.values(hist.songs)) { if (!memo.has(a)) memo.set(a, artistOf(a)); const i = memo.get(a); if (i < 0) continue; const sp = A[i].sp; histAll.set(sp, (histAll.get(sp) || 0) + playsIn(m, "")); const n = playsIn(m, st.range); if (n) histN.set(sp, (histN.get(sp) || 0) + n); }
}
function saveHist() {
  for (let min = 1; min < 6; min++) { try { const songs = min === 1 ? hist.songs : Object.fromEntries(Object.entries(hist.songs).filter(e => playsIn(e[1][2], "") >= min)); localStorage.mapHist = JSON.stringify({ ...hist, songs }); return min; } catch { /* full: drop the least played songs and retry */ } }
  return 0;
}
async function importFiles(files) {
  const out = $("imported"); out.textContent = "Reading…"; await new Promise(r => setTimeout(r, 30));
  const { plays, names, notes } = await readListening([...files]), msg = []; let added = 0, again = 0;
  if (plays.length) {
    hist ||= { songs: {}, seen: [] };
    const bounds = {}, batch = new Set(); // exports overlap, so skip any play inside a stretch of time already loaded from the same service
    for (const [t, a, d, src] of plays) { const s = +d, b = bounds[src] ||= [s, s]; b[0] = Math.min(b[0], s); b[1] = Math.max(b[1], s);
      const id = `${src}|${fold(t)}|${Math.floor(s / 60000)}`; if (batch.has(id)) { again++; continue; } batch.add(id); // the same play listed in two files
      if (hist.seen.some(w => w[0] === src && s >= w[1] && s <= w[2])) { again++; continue; }
      const e = hist.songs[fold(t) + "|" + fold(a)] ||= [t, a, {}], k = monthOf(d); e[2][k] = (e[2][k] || 0) + 1; added++; }
    for (const src in bounds) hist.seen.push([src, ...bounds[src]]);
    const kept = saveHist(); msg.push(`Added ${added.toLocaleString()} ${added === 1 ? "play" : "plays"}.`); if (again) msg.push(`Skipped ${again.toLocaleString()} from dates already loaded.`);
    if (kept > 1) msg.push(`This browser's storage is nearly full, so songs played under ${kept} times will not be remembered next time.`); if (!kept) msg.push("This browser could not save it, so it will be gone when you close the page.");
    st.tab = "songs"; st.range = "";
  }
  if (names.length) { let n = 0; for (const x of names) { const i = artistOf(x); if (i >= 0) { mine.set(A[i].sp, (mine.get(A[i].sp) || 0) + 1); n++; } } save(); msg.push(`Matched ${n} of ${names.length} songs to artists on the map.`); }
  countHist(); refilter(); $("imported").textContent = [...msg, ...notes].join(" ") || "Nothing to read in that file."; $("imported").closest("details").open = true;
}

const val = a => a[st.size] || 0;
const passes = a => st.fams.has(a.fam) && (!st.genre || a.genres.includes(+st.genre)) && (!st.country || a.country === st.country)
  && ((st.y0 == null && st.y1 == null) || (a.start && a.start >= (st.y0 ?? 0) && a.start <= (st.y1 ?? 9999))) && (!st.mine || has(a.sp));
function refilter() {
  let n = 0; for (const a of A) n += a.on = passes(a);
  if (st.view === "collab") { const all = A.filter(a => a.cx != null), on = all.filter(a => a.on && shown(a)).length, e = pairs.filter(drawn).length; $("count").textContent = `${on.toLocaleString()} of ${all.length.toLocaleString()} artists, ${e.toLocaleString()} ${e === 1 ? "pairing" : "pairings"}`; }
  else $("count").textContent = `${n.toLocaleString()} of ${A.length.toLocaleString()} artists`;
  resize(); if (st.view === "charts") charts(); if (st.view === "you") forYou(); draw();
}
function resize() {
  const top = Math.max(...A.map(val));
  for (const a of A) a.r = 1.6 + 15 * Math.sqrt(val(a) / top);
}

/* ---------- canvas ---------- */
function theme() {
  const p = document.createElement("i"); document.body.append(p);
  const g = v => { p.style.color = `var(--${v})`; return getComputedStyle(p).color; };
  col = { bg: g("bg"), ink: g("ink"), mute: g("mute"), dim: g("dim"), line: g("line"), f: FAMS.map((_, i) => g("f" + i)) }; p.remove();
}
const CANVAS = ["map", "collab", "time"];
const XY = a => st.view === "time" ? [a.tx, a.ty] : st.view === "collab" ? [a.cx, a.cy] : [a.x, a.y];
const shown = a => st.view === "time" ? a.start : st.view === "collab" ? a.cx != null && a.most >= st.together : true;
let path = null, game = null, line = null, lines = []; // chain drawn on the map, link game, pairing under the pointer, pairings on screen
let knows = []; // each artist's collaborators, for quick checks
let pairs = []; // collabs, most songs together first
const drawn = c => c[2] >= st.together && A[c[0]].on && A[c[1]].on;
function fit(only) {
  if (st.view === "time") { const s = Math.min(4, Math.max(1, (yHi - yLo) * 10 * (H - 80) / (W - 60) / laneH)); for (const a of A) a.ty = a.ty0 * s; }
  const l = A.filter(a => shown(a) && (!only || a.on)); if (!l.length) return;
  const q = (k, p) => { const s = l.map(a => XY(a)[k]).sort((m, n) => m - n); return s[Math.floor((s.length - 1) * p)]; };
  const x0 = q(0, .002), x1 = q(0, .998), y0 = q(1, .002), y1 = q(1, .998);
  const k = Math.min((W - 60) / Math.max(x1 - x0, 20), (H - 70) / Math.max(y1 - y0, 20), 12);
  cam[st.view] = { k, x: W / 2 - k * (x0 + x1) / 2, y: H / 2 - k * (y0 + y1) / 2 }; draw();
}
const scaleR = k => Math.min(2.6, Math.max(.45, Math.pow(k / cam.base, .55) * cam.baseR));
const draw = () => { if (!raf) raf = requestAnimationFrame(paint); };
function paint() {
  raf = 0; $("plays").hidden = !!game; const v = cam[st.view]; if (!v || !W) return;
  const dpr = devicePixelRatio || 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = col.bg; ctx.fillRect(0, 0, W, H);
  const R = scaleR(v.k), focus = st.sel >= 0 ? st.sel : st.hover, near = path && !game ? new Map(path.map(i => [i, {}])) : focus >= 0 ? links(focus) : null;
  if (game) for (const i of [...game.trail, game.to]) if (!near.has(i)) near.set(i, {});
  if (st.view === "time") axes(v);
  const pos = a => { const [x, y] = XY(a); a.sx = x * v.k + v.x; a.sy = y * v.k + v.y; a.sr = a.r * R * (st.view === "collab" ? .62 : 1); return a.sx > -40 && a.sx < W + 40 && a.sy > -40 && a.sy < H + 40; };
  const vis = []; for (const a of A) if (shown(a) && pos(a)) vis.push(a);
  if (st.view === "collab") web(v, !!near);
  for (const a of vis) if (!a.on) { ctx.fillStyle = col.dim; ctx.beginPath(); ctx.arc(a.sx, a.sy, Math.min(a.sr, 2), 0, 7); ctx.fill(); }
  ctx.lineWidth = 1;
  for (const a of vis) if (a.on) {
    ctx.globalAlpha = near && a.i !== focus && !near.has(a.i) ? .16 : 1; ctx.fillStyle = col.f[a.fam];
    ctx.beginPath(); ctx.arc(a.sx, a.sy, a.sr, 0, 7); ctx.fill();
    if (a.sr > 4) { ctx.strokeStyle = col.bg; ctx.stroke(); }
    if (has(a.sp) && a.sr > 3.4) { ctx.strokeStyle = col.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(a.sx, a.sy, a.sr + 1.5, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
  }
  ctx.globalAlpha = 1;
  if (near) {
    const f = A[focus]; if (shown(f)) {
      for (const [i, kind] of near) { const b = A[i]; if (!shown(b) || !b.on || !(kind.col || kind.sim)) continue; if (b.sx === undefined) pos(b);
        ctx.strokeStyle = kind.col ? col.ink : col.mute; ctx.globalAlpha = kind.col ? .75 : .5; ctx.lineWidth = kind.col ? 1 + Math.min(4, Math.sqrt(kind.col[1]) / 2) : 1; ctx.setLineDash(kind.col ? [] : [3, 4]);
        ctx.beginPath(); ctx.moveTo(f.sx, f.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke(); }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      for (const i of [...near.keys(), focus]) { const b = A[i]; if (!shown(b) || (!b.on && i !== focus)) continue; ctx.fillStyle = col.f[b.fam]; ctx.beginPath(); ctx.arc(b.sx, b.sy, Math.max(b.sr, 3), 0, 7); ctx.fill(); }
      ctx.strokeStyle = col.ink; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(f.sx, f.sy, Math.max(f.sr, 3) + 3, 0, 7); ctx.stroke();
    }
  }
  if (line) stroke(line[0], line[1], 4);
  const chain = game ? game.trail : path; if (chain) for (let n = 1; n < chain.length; n++) stroke(chain[n - 1], chain[n], 5);
  if (game) { const t = A[game.to]; ctx.strokeStyle = col.f[1]; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(t.sx, t.sy, Math.max(t.sr, 3) + 6, 0, 7); ctx.stroke(); }
  labels(vis, near, focus, v);
}
function stroke(i, j, w) {
  const a = A[i], b = A[j]; if (!shown(a) || !shown(b)) return;
  ctx.strokeStyle = col.ink; ctx.lineWidth = w; ctx.setLineDash(adj[i].some(e => e[0] === j) ? [] : [8, 7]); ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke(); ctx.setLineDash([]);
  for (const x of [a, b]) { ctx.fillStyle = col.f[x.fam]; ctx.beginPath(); ctx.arc(x.sx, x.sy, Math.max(x.sr, 5), 0, 7); ctx.fill(); ctx.strokeStyle = col.ink; ctx.lineWidth = 2; ctx.stroke(); }
}
/* Every pairing as a line: coloured when both artists share a genre family, thicker for more songs. Zoomed out, only the strongest are drawn. */
function web(v, faint) {
  const cap = 7000 * Math.max(1, v.k / cam.base) ** 1.5, groups = new Map(); let n = 0; lines = [];
  for (const c of pairs) {
    if (c[2] < st.together || n >= cap) break; if (!drawn(c)) continue; n++; const a = A[c[0]], b = A[c[1]];
    if (Math.max(a.sx, b.sx) < 0 || Math.min(a.sx, b.sx) > W || Math.max(a.sy, b.sy) < 0 || Math.min(a.sy, b.sy) > H) continue;
    lines.push(c); const w = c[2] >= 10 ? 2 : c[2] >= 3 ? 1 : 0, id = (a.fam === b.fam ? a.fam : 9) * 3 + w; let p = groups.get(id); if (!p) groups.set(id, p = new Path2D()); p.moveTo(a.sx, a.sy); p.lineTo(b.sx, b.sy);
  }
  for (const [id, p] of groups) { const w = id % 3, f = Math.floor(id / 3); ctx.strokeStyle = f === 9 ? col.mute : col.f[f]; ctx.lineWidth = [.6, 1, 2][w]; ctx.globalAlpha = [.2, .32, .55][w] * (faint ? .25 : 1); ctx.stroke(p); }
  ctx.globalAlpha = 1;
}
function labels(vis, near, focus, v) {
  const boxes = [], clash = b => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.strokeStyle = col.bg;
  const put = (t, x, y, s, w, c, force) => { ctx.font = `${w} ${s}px Archivo, system-ui, sans-serif`; const m = ctx.measureText(t).width / 2 + 3, b = [x - m, y - s * .6, x + m, y + s * .6];
    if (!force && clash(b)) return; boxes.push(b); ctx.lineWidth = 4; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); };
  if (focus >= 0 && shown(A[focus])) put(A[focus].name, A[focus].sx, A[focus].sy - Math.max(A[focus].sr, 3) - 13, 17, 800, col.ink, 1);
  if (st.view !== "time" && !near && v.k < cam.base * 3.2) for (const r of st.view === "collab" ? D.cregions : D.regions) put(r.name, r.x * v.k + v.x, r.y * v.k + v.y, Math.max(14, Math.min(22, 9 + Math.sqrt(r.n) * .75)), 800, col.ink);
  const pool = near ? [...near.keys()].map(i => A[i]).filter(a => a.i !== focus && a.on && shown(a)) : vis.filter(a => a.on);
  pool.sort((a, b) => b.r - a.r); if (path || game) { const first = new Set(game ? [game.to, ...game.trail] : path); pool.sort((a, b) => first.has(b.i) - first.has(a.i)); } const cap = near ? 60 : Math.min(220, 26 + 22 * v.k / cam.base);
  for (const a of pool.slice(0, cap)) { const inside = a.sr > 17 && a.name.length * 5.5 < a.sr * 2; put(a.name, a.sx, inside ? a.sy : a.sy + a.sr + 9, 13, 500, col.ink); }
}
function axes(v) {
  ctx.strokeStyle = col.line; ctx.lineWidth = 1; ctx.fillStyle = col.mute; ctx.font = "500 13px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "top";
  const step = v.k * 10 * 10 > 60 ? 10 : 20, every = v.k * 100 > 420 ? 1 : v.k * 100 > 260 ? 5 : step;
  for (let y = Math.ceil(yLo / every) * every; y <= yHi; y += every) { const x = (y - 1950) * 10 * v.k + v.x; if (x < 0 || x > W) continue; ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, H); ctx.stroke(); ctx.fillText(y, x, 8); }
}
function links(i) {
  const m = new Map();
  if (st.view === "collab") { for (const e of adj[i]) if (e[1] >= st.together) m.set(e[0], { col: e }); return m; }
  if (st.lines !== "col") A[i].sim.forEach(([j, s]) => m.set(j, { sim: s }));
  if (st.lines !== "sim") adj[i].slice(0, 40).forEach(e => m.set(e[0], { ...m.get(e[0]), col: e }));
  return m;
}
function timeline() {
  const lanes = FAMS.map((_, f) => A.filter(a => a.fam === f && a.start && a.start >= 1940)); let base = 0;
  for (const a of A) if (a.start && a.start < 1940) a.tx = null;
  lanes.forEach(l => {
    l.sort((a, b) => (b.total || 0) - (a.total || 0)); const cells = new Map(); let top = 0;
    for (const a of l) { const n = cells.get(a.start) || 0; cells.set(a.start, n + 1); const c = n % 3, row = Math.floor(n / 3); a.tx = (a.start - 1950) * 10 + (c - 1) * 3.1; a.ty = row; top = Math.max(top, row); }
    for (const a of l) a.ty = base + (a.ty % 2 ? 1 : -1) * Math.ceil(a.ty / 2) * 3.3 + top * 1.65; base += top * 3.3 + 16;
  });
  for (const a of A) a.ty0 = a.ty; laneH = base;
  for (const a of A) if (a.start && a.tx == null) { a.start0 = a.start; a.tx = (1940 - 1950) * 10; a.ty = 0; }
}

/* ---------- pointer ---------- */
const pts = new Map(); let moved = 0, pinch = 0;
const at = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
function pick(x, y) { let best = -1, bd = 1e9; for (const a of A) { if (!a.on || !shown(a)) continue; const d = Math.hypot(a.sx - x, a.sy - y) - a.sr; if (d < 7 && d < bd) { bd = d; best = a.i; } } return best; }
function pickLine(x, y) { // only once lines are far enough apart to tell which one you mean
  if (st.view !== "collab" || game || (st.sel < 0 && cam.collab.k < cam.base * 1.5)) return null; let best = null, bd = 5;
  const l = st.sel < 0 ? lines : adj[st.sel].filter(e => e[1] >= st.together && A[e[0]].on).map(e => [st.sel, ...e]);
  for (const c of l) { const a = A[c[0]], b = A[c[1]], dx = b.sx - a.sx, dy = b.sy - a.sy, t = Math.max(0, Math.min(1, ((x - a.sx) * dx + (y - a.sy) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a.sx + t * dx - x, a.sy + t * dy - y); if (d < bd) { bd = d; best = c; } }
  return best;
}
function tipLine(c, p) {
  if (c?.[0] !== line?.[0] || c?.[1] !== line?.[1]) { line = c; draw(); } if (!c) return; const [i, j, n, m, l] = c, t = $("tip"); t.hidden = false;
  t.innerHTML = `<b>${esc(A[i].name)} and ${esc(A[j].name)}</b>${n} ${n === 1 ? "song" : "songs"}, ${big(m)} streams<br>${esc(l.join(", "))}${n > l.length ? ` and ${n - l.length} more` : ""}`;
  t.style.left = Math.max(4, Math.min(p[0] + 14, W - 264)) + "px"; t.style.top = Math.max(4, Math.min(p[1] + 14, H - 110)) + "px";
}
function zoom(f, x, y) { const v = cam[st.view], k = Math.min(cam.base * 40, Math.max(cam.base * .5, v.k * f)); f = k / v.k; v.x = x - (x - v.x) * f; v.y = y - (y - v.y) * f; v.k = k; draw(); }
cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); moved = 0; pinch = 0; });
cv.addEventListener("pointermove", e => {
  if (!A) return; const p = at(e), o = pts.get(e.pointerId);
  if (o) {
    moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); pts.set(e.pointerId, p); $("tip").hidden = true;
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
    else { const v = cam[st.view]; v.x += p[0] - o[0]; v.y += p[1] - o[1]; draw(); } return;
  }
  if (e.pointerType === "touch") return;
  const h = pick(...p), t = $("tip"); cv.classList.toggle("hot", h >= 0); t.hidden = h < 0;
  if (h >= 0) { const a = A[h]; t.innerHTML = `<b>${esc(a.name)}</b>${esc([D.genres[a.genres[0]], a.start && "from " + a.start].filter(Boolean).join(", "))}<br>${st.size === "partners" ? a.partners : big(val(a))} ${SIZE[st.size]}${st.view === "collab" && st.size !== "partners" ? `<br>${a.partners} ${SIZE.partners}` : ""}`;
    t.style.left = Math.min(p[0] + 14, W - 230) + "px"; t.style.top = Math.min(p[1] + 14, H - 90) + "px"; }
  if (h !== st.hover) { st.hover = h; draw(); }
  tipLine(h < 0 ? pickLine(...p) : null, p);
});
const up = e => { const p = pts.get(e.pointerId); pts.delete(e.pointerId); pinch = 0; if (p && moved < 8 && e.type === "pointerup") { const h = pick(...p); if (game) { if (h >= 0) step(h); return; } const c = h < 0 && pickLine(...p); if (c) return tipLine(c, p); tipLine(null); $("tip").hidden = true; h >= 0 ? select(h) : close(); } };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
cv.addEventListener("pointerleave", e => { if (e.pointerType === "touch") return; $("tip").hidden = true; tipLine(null); if (st.hover >= 0) { st.hover = -1; draw(); } });
cv.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), ...at(e)); }, { passive: false });
cv.addEventListener("keydown", e => { const d = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (d) { e.preventDefault(); cam[st.view].x += d[0]; cam[st.view].y += d[1]; draw(); } else if (e.key === "+" || e.key === "=") zoom(1.4, W / 2, H / 2); else if (e.key === "-") zoom(.7, W / 2, H / 2); });
$("zoom").addEventListener("click", e => { const z = e.target.dataset.z; if (z) +z ? zoom(+z, W / 2, H / 2) : fit(); });

/* ---------- same circle: artists who share collaborators but have no song together in the data ---------- */
const common = (i, j) => { const [s, b] = adj[i].length < adj[j].length ? [i, j] : [j, i]; return adj[s].filter(e => knows[b].has(e[0])).map(e => e[0]); };
const could = (i, j) => i !== j && !A[j].end && !knows[i].has(j) && !(A[i].members || []).includes(j);
function circle(i) { // shared collaborators, eased down for artists who work with everybody
  const n = new Map(); for (const [k] of adj[i]) for (const [j] of adj[k]) n.set(j, (n.get(j) || 0) + 1);
  return [...n].filter(([j, c]) => c > 1 && could(i, j)).sort((x, y) => y[1] / adj[y[0]].length ** .25 - x[1] / adj[x[0]].length ** .25).slice(0, 5);
}
const names = l => { const t = [...l].sort((x, y) => (A[y].total || 0) - (A[x].total || 0)).slice(0, 3).map(k => A[k].name); return t.join(", "); };
function missing() {
  const top = A.filter(a => a.on && !a.end && a.partners > 4).sort((a, b) => (b.listeners || 0) - (a.listeners || 0)).slice(0, 500), out = [];
  for (let x = 0; x < top.length; x++) for (let y = 0; y < x; y++) { const i = top[y].i, j = top[x].i; if (!could(i, j)) continue; let n = 0; const [s, b] = adj[i].length < adj[j].length ? [i, j] : [j, i]; for (const e of adj[s]) if (knows[b].has(e[0])) n++; if (n > 4) out.push([i, j, n]); }
  return out.sort((p, q) => q[2] - p[2]).slice(0, 100);
}

/* ---------- artist panel ---------- */
const deezer = path => new Promise((ok, no) => { const n = "dz" + Math.random().toString(36).slice(2), s = document.createElement("script"); const end = f => v => { delete window[n]; s.remove(); f(v); };
  window[n] = end(v => v.error ? no(v.error) : ok(v)); s.onerror = end(no); s.src = `https://api.deezer.com/${path}${path.includes("?") ? "&" : "?"}output=jsonp&callback=${n}`; document.head.append(s); });
const row = (a, small, v, bar) => `<li><button class="r" data-a="${a.i}"><i class="dot" style="--c:var(--f${a.fam})"></i><span class="n">${esc(a.name)}<small>${esc(small)}</small>${bar == null ? "" : `<i class="bar" style="--c:var(--f${a.fam});width:${Math.max(1, bar * 100)}%"></i>`}</span><span class="v">${esc(v)}</span></button></li>`;
function close() { st.sel = -1; path = game = line = null; $("panel").hidden = true; audio.pause(); history.replaceState(null, "", location.pathname + location.search + (st.view === "collab" ? "#collabs" : "")); draw(); }
function go(i) { if (!CANVAS.includes(st.view)) view("map"); if (st.view === "collab" && A[i].most < st.together && A[i].cx != null) { st.together = 1; $("together").value = 1; refilter(); } select(i); centre(i); }
function centre(i) { const a = A[i], v = cam[st.view]; if (!shown(a)) return view("map"), centre(i); measure(); v.k = Math.max(v.k, cam.base * 3); const [x, y] = XY(a); v.x = W / 2 - x * v.k; v.y = (innerWidth <= 860 ? H * .2 : H / 2) - y * v.k; draw(); }
function select(i) {
  path = game = line = null; $("tip").hidden = true; st.sel = i; st.hover = -1; const a = A[i], p = $("panel"); audio.pause(); history.replaceState(null, "", "#" + a.sp);
  const sim = a.sim.slice(0, 10).map(([j, s]) => row(A[j], D.genres[A[j].genres[0]] || FAMS[A[j].fam], Math.round(s) + "% match")).join("");
  const gems = a.sim.map(([j]) => A[j]).filter(b => b.listeners && a.listeners && b.listeners < a.listeners / 3).sort((m, n) => m.listeners - n.listeners).slice(0, 4);
  const collab = st.view === "collab", co = (collab ? [...adj[i]].sort((p, q) => q[1] - p[1] || q[2] - p[2]).slice(0, 40) : adj[i].slice(0, 12)).map(([j, n, m, t]) => row(A[j], t.join(", ") + (collab && n > t.length ? ` and ${n - t.length} more` : ""), collab ? `${n} ${n === 1 ? "song" : "songs"}` : big(m))).join("");
  const near = a.end ? [] : circle(i).map(([j, n]) => row(A[j], `Both worked with ${names(common(i, j))}`, `${n} shared`)).join("");
  const together = `<h3>${collab ? `Made songs with ${a.partners} ${a.partners === 1 ? "artist" : "artists"} here` : "Songs together, by streams"}</h3><ul class="rows">${co || '<li class="sub">None found with artists on this map.</li>'}</ul>${near.length ? `<h3>Same circle, no song together here</h3><p class="sub">They share these collaborators, but no song by both is in this data.</p><ul class="rows">${near}</ul>` : ""}`;
  p.innerHTML = `<div class="top"><div class="ph" style="--c:var(--f${a.fam})"></div><div><h2>${esc(a.name)}</h2><p class="sub">${esc([a.group ? "Group" : a.group === 0 ? "Solo artist" : "", a.country].filter(Boolean).join(", "))}</p><p class="sub">${a.start ? `Started around ${a.start}` : "Start year unknown"}${a.end ? `, ended ${a.end}` : ""}</p></div><button id="x" aria-label="Close">✕</button></div>
  <div class="tags">${a.genres.map(g => `<button data-g="${g}">${esc(D.genres[g])}</button>`).join("")}</div>
  <dl><div><dt>Total streams</dt><dd>${big(a.total)}</dd></div><div><dt>Monthly listeners</dt><dd>${big(a.listeners)}</dd></div><div><dt>Streams a day</dt><dd>${big(a.daily)}</dd></div></dl>
  <div class="acts"><button id="star" aria-pressed="${mine.has(a.sp)}">${mine.has(a.sp) ? "In my artists" : "Add to my artists"}</button><a target="_blank" rel="noopener" href="https://music.youtube.com/search?q=${encodeURIComponent(a.name)}">YouTube Music</a><a target="_blank" rel="noopener" href="https://open.spotify.com/artist/${a.sp}">Spotify</a></div>
  ${collab ? together : ""}<h3>Biggest songs</h3><ul class="rows" id="songs"><li class="sub">Loading…</li></ul>
  ${a.members?.length ? `<h3>Connected members and groups</h3><ul class="rows">${a.members.map(j => row(A[j], A[j].group ? "Group" : "Member", "")).join("")}</ul>` : ""}
  <h3>Fans also play</h3><ul class="rows">${sim || '<li class="sub">Not enough listening data.</li>'}</ul>
  ${gems.length ? `<h3>Similar but less famous</h3><ul class="rows">${gems.map(b => row(b, D.genres[b.genres[0]] || "", big(b.listeners) + " a month")).join("")}</ul>` : ""}
  ${collab ? "" : together}
  <h3>How are they connected?</h3><input id="conn" list="names" placeholder="Another artist" aria-label="Connect to another artist"><div id="path"></div>`;
  p.hidden = false; p.scrollTop = 0; measure(); draw();
  songsFor(a);
}
async function songsFor(a) {
  const el = $("songs"); songs ||= fetch("songs.json").then(r => r.json());
  let list = []; try { list = (await songs)[a.sp] || []; } catch { songs = null; }
  if (A[st.sel] !== a) return;
  el.innerHTML = list.map(([t, m]) => `<li><button class="r" disabled data-t="${esc(fold(t.split(/[([]| - /)[0]))}"><span class="n">${esc(t)}</span><span class="v">${big(m)}</span></button></li>`).join("") || '<li class="sub">No song list.</li>';
  if (!a.dz) return;
  try {
    const [info, top] = await Promise.all([deezer("artist/" + a.dz), deezer(`artist/${a.dz}/top?limit=50`)]); if (A[st.sel] !== a) return;
    if (info.picture_medium) { const im = new Image(); im.alt = ""; im.onload = () => A[st.sel] === a && document.querySelector("#panel .ph")?.replaceWith(im); im.src = info.picture_medium; }
    for (const b of el.querySelectorAll("button")) { const m = top.data.find(t => t.preview && fold(t.title_short) === b.dataset.t); if (!m) continue; b.disabled = false; b.dataset.p = m.preview; b.insertAdjacentHTML("afterbegin", '<span class="pl" aria-label="Play 30 seconds">▶</span>'); }
  } catch { /* photos and previews are extras */ }
}
$("panel").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; if (game) return gameClick(b);
  if (b.id === "x") close(); else if (b.dataset.a) go(+b.dataset.a);
  else if (b.dataset.g) { $("genre").value = st.genre = b.dataset.g; refilter(); }
  else if (b.id === "star") { const a = A[st.sel]; mine.has(a.sp) ? mine.delete(a.sp) : mine.set(a.sp, 1); save(); b.setAttribute("aria-pressed", mine.has(a.sp)); b.textContent = mine.has(a.sp) ? "In my artists" : "Add to my artists"; refilter(); }
  else if (b.dataset.p) { const on = playing === b && !audio.paused; document.querySelectorAll(".pl").forEach(x => x.textContent = "▶"); if (on) return audio.pause(); audio.src = b.dataset.p; audio.play().catch(() => {}); playing = b; b.querySelector(".pl").textContent = "❚❚"; }
});
audio.addEventListener("ended", () => document.querySelectorAll(".pl").forEach(x => x.textContent = "▶"));
$("panel").addEventListener("change", e => {
  if (e.target.id === "conn") connect(byName(e.target.value));
});
function connect(t) {
  const out = $("path"); path = null; draw(); if (t < 0) { out.innerHTML = '<p class="sub">That artist is not on the map.</p>'; return; } if (t === st.sel) { out.innerHTML = '<p class="sub">Pick a different artist.</p>'; return; }
  const walk = next => { const prev = new Map([[st.sel, null]]), q = [st.sel]; while (q.length && !prev.has(t)) { const i = q.shift(); for (const [j, why] of next(i)) if (!prev.has(j)) { prev.set(j, [i, why]); q.push(j); } } return prev.has(t) && prev; };
  const byCollab = i => adj[i].map(e => [e[0], "made " + e[3][0]]);
  let prev = walk(byCollab), how = "through songs they made together";
  if (!prev) { prev = walk(i => [...byCollab(i), ...fans[i].map(j => [j, "shared fans"])]); how = "through songs and shared fans"; }
  if (!prev) { out.innerHTML = '<p class="sub">Nothing on this map links these two.</p>'; return; }
  const steps = []; let i = t; while (prev.get(i)) { const [f, why] = prev.get(i); steps.unshift([i, why]); i = f; }
  out.innerHTML = `<div class="path"><b>${steps.length} ${steps.length === 1 ? "step" : "steps"}, ${how}</b><span>${esc(A[st.sel].name)}</span>${steps.map(([j, s]) => `<small>${esc(s)}</small><button data-a="${j}">${esc(A[j].name)}</button>`).join("")}</div><button id="sharePath">Share this chain</button>`;
  path = [st.sel, ...steps.map(s => s[0])]; frame(path); $("sharePath").scrollIntoView({ block: "nearest" }); history.replaceState(null, "", `#path-${A[st.sel].sp}-${A[t].sp}`);
  $("sharePath").onclick = () => window.shareProject?.("Music Map", `${A[path[0]].name} to ${A[t].name} in ${steps.length} ${steps.length === 1 ? "step" : "steps"} ${how}: ${path.map(i => A[i].name).join(" → ")}`);
}
function frame(ids) { // move the map so these artists are all in view, above the sheet on a phone
  measure(); const l = ids.map(i => A[i]).filter(shown).map(XY); if (!l.length) return; const xs = l.map(p => p[0]), ys = l.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), h = innerWidth <= 860 ? H * .38 : H, v = cam[st.view];
  v.k = Math.min(cam.base * 4, (W - 120) / Math.max(x1 - x0, 1), (h - 90) / Math.max(y1 - y0, 1)); v.x = W / 2 - v.k * (x0 + x1) / 2; v.y = h / 2 - v.k * (y0 + y1) / 2; draw();
}

/* ---------- link game: get from one artist to another through songs made together ---------- */
function stepsFrom(i) { const d = new Map([[i, 0]]), q = [i]; for (const x of q) for (const [j] of adj[x]) if (!d.has(j)) { d.set(j, d.get(x) + 1); q.push(j); } return d; }
const LEVELS = { easy: [100, 2, 2], medium: [250, 3, 4], hard: [600, 4, 6] }; // how many of the most played artists to draw from, fewest and most steps
function puzzle(level, rnd) {
  const [size, lo, hi] = LEVELS[level], top = A.filter(a => a.cx != null).sort((a, b) => (b.listeners || 0) - (a.listeners || 0) || a.i - b.i).slice(0, size), any = l => l[Math.floor(rnd() * l.length)].i;
  for (;;) { const from = any(top), d = stepsFrom(from), l = top.filter(a => d.get(a.i) >= lo && d.get(a.i) <= hi); if (l.length) return [from, any(l)]; }
}
const dayKey = (d = new Date()) => `${monthOf(d)}-${String(d.getDate()).padStart(2, "0")}`;
let dailyMemo = null; // the same two artists for everyone on a given date
function daily() {
  const key = dayKey(); if (dailyMemo?.key === key) return dailyMemo; let s = 2166136261; for (const c of key) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  return dailyMemo = { key, pair: puzzle("medium", rnd) };
}
let score = { last: "", streak: 0, best: 0, steps: 0 }; try { score = { ...score, ...JSON.parse(localStorage.mapDaily || "{}") }; } catch { /* storage unavailable */ }
const streak = () => { const y = new Date(); y.setDate(y.getDate() - 1); return score.last === dayKey() || score.last === dayKey(y) ? score.streak : 0; };
function record(steps) { // only the first result each day counts; 0 means the answer was shown
  const key = game.day; if (!key || key !== dayKey() || score.last === key) return; const n = steps ? streak() + 1 : 0;
  score = { last: key, streak: n, best: Math.max(score.best, n), steps }; try { localStorage.mapDaily = JSON.stringify(score); } catch { /* storage unavailable */ }
}
function play(from, to) {
  if (st.view !== "collab") view("collab"); $("reset").onclick(); if (from == null) [from, to] = puzzle(st.level, Math.random);
  const dist = stepsFrom(to); if (!dist.get(from)) return; audio.pause(); path = line = null; $("tip").hidden = true;
  game = { from, to, dist, trail: [from], best: dist.get(from), shown: false, day: daily().pair.join() === [from, to].join() ? daily().key : "" }; history.replaceState(null, "", `#play-${A[from].sp}-${A[to].sp}`); turn(); frame([from, to]);
}
function step(j) { const g = game, cur = g.trail.at(-1); if (cur === g.to || !adj[cur].some(e => e[0] === j)) return; g.trail.push(j); turn(); frame([j, g.to]); }
function turn() {
  const g = game, cur = g.trail.at(-1), won = cur === g.to, n = g.trail.length - 1, p = $("panel"), s = k => `${k} ${k === 1 ? "step" : "steps"}`; st.sel = cur; st.hover = -1;
  if (won) record(g.shown ? 0 : n); const run = streak();
  const songs = (a, b) => adj[a].find(e => e[0] === b)[3][0], list = [...adj[cur]].sort((x, y) => (A[y[0]].total || 0) - (A[x[0]].total || 0));
  p.innerHTML = `${g.day ? `<p class="sub gday">Daily puzzle, ${new Date(g.day + "T12:00").toLocaleDateString(undefined, { month: "long", day: "numeric" })}</p>` : ""}<div class="gtop"><h2>${won ? (g.shown ? "Here is the shortest way" : n === g.best ? "Shortest possible!" : "You made it!") : `Get from ${esc(A[g.from].name)} to ${esc(A[g.to].name)}`}</h2><button id="x" aria-label="Close">✕</button></div>
  <p class="note" aria-live="polite">${won ? (g.shown ? `It takes ${s(n)}.` : n === g.best ? `You linked them in ${s(n)}.` : `You took ${s(n)}. It can be done in ${g.best}.`) : `Keep picking someone the last artist has made a song with. It can be done in ${s(g.best)}${n ? `, and you have used ${n}` : ""}.`}</p>
  <div class="path" ${n ? "" : "hidden"}><span><b>${esc(A[g.from].name)}</b></span>${g.trail.slice(1).map((j, k) => `<small>made ${esc(songs(g.trail[k], j))}</small><span><b>${esc(A[j].name)}</b></span>`).join("")}</div>
  <div class="acts gacts">${won ? `<button id="gagain">Try this one again</button>${g.shown ? "" : '<button id="gshare">Share</button>'}` : `${n ? '<button id="gundo">Go back a step</button>' : ""}<button id="gshow">Show me</button>`}<span class="glev" role="group" aria-label="New puzzle by difficulty"><span>New:</span>${Object.keys(LEVELS).map(l => `<button data-level="${l}" aria-pressed="${!g.day && st.level === l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join("")}</span></div>
  ${g.day && score.last === g.day ? `<p class="note">${score.steps ? `Today's result: ${s(score.steps)}. ` : "You saw today's answer, so your streak starts again tomorrow. "}${run ? `Streak: ${run} ${run === 1 ? "day" : "days"}. ` : ""}Best: ${score.best}. A new puzzle comes at midnight.</p>` : ""}
  ${won ? "" : `<h3>Who has ${esc(A[cur].name)} made songs with?</h3><input id="gfind" type="search" placeholder="Search these ${list.length}" aria-label="Search collaborators"><ul class="rows" id="gl">${list.map(([j, , , t]) => row(A[j], t[0], j === g.to ? "Target" : "")).join("")}</ul>`}`;
  p.hidden = false; p.scrollTop = 0; measure(); draw();
}
$("panel").addEventListener("input", e => { if (e.target.id !== "gfind") return; const t = fold(e.target.value); for (const b of $("gl").querySelectorAll("button")) b.parentNode.hidden = !A[b.dataset.a].key.includes(t); });
$("play").onclick = () => play(); $("daily").onclick = () => play(...daily().pair);
function gameClick(b) {
  const g = game; if (b.dataset.a) step(+b.dataset.a); else if (b.id === "x") close(); else if (b.dataset.level) { st.level = b.dataset.level; play(); } else if (b.id === "gagain") play(g.from, g.to); else if (b.id === "gundo") { g.trail.pop(); turn(); frame([g.trail.at(-1), g.to]); }
  else if (b.id === "gshow") { g.trail = [g.from]; let i = g.from; while (i !== g.to) { i = adj[i].find(e => g.dist.get(e[0]) === g.dist.get(i) - 1)[0]; g.trail.push(i); } g.shown = true; turn(); frame(g.trail); }
  else if (b.id === "gshare") window.shareProject?.("Music Map", `${g.day ? `Daily puzzle, ${g.day}${streak() > 1 ? `, ${streak()} days in a row` : ""}: ` : ""}I linked ${A[g.from].name} to ${A[g.to].name} through songs in ${g.trail.length - 1} steps. The shortest is ${g.best}. Can you?`);
}

/* ---------- lists ---------- */
const CH = { total: "Total streams", listeners: "Monthly listeners", daily: "Streams a day", collabs: "Biggest collabs", linked: "Most connected", odd: "Unlikely collabs", missing: "Missing collabs", lands: "Most countries" };
const odd = ([i, j]) => { const a = A[i], b = A[j]; return a.fam !== b.fam && a.genres.length && b.genres.length && a.sim.length && b.sim.length && !fans[i].includes(j) && !a.sim.some(([x]) => b.sim.some(([y]) => x === y)); };
function charts() {
  const on = A.filter(a => a.on), k = st.chart; let h;
  if (k === "collabs" || k === "odd") { const l = D.collabs.filter(c => A[c[0]].on && A[c[1]].on && (k === "collabs" || odd(c))).slice(0, 100), m = l[0]?.[3]; h = l.map(([i, j, n, s, t]) => row(A[i], `with ${A[j].name}: ${t.join(", ")}`, big(s), s / m)).join(""); }
  else if (k === "missing") { const l = missing(); h = l.map(([i, j, n]) => row(A[i], `and ${A[j].name}: both worked with ${names(common(i, j))}`, `${n} shared`, n / l[0][2])).join(""); }
  else { const f = k === "linked" ? a => adj[a.i].length : k === "lands" ? a => a.lands : a => a[k] || 0, l = on.sort((a, b) => f(b) - f(a)).slice(0, 100).filter(f), m = l.length && f(l[0]); h = l.map((a, n) => row(a, `${n + 1}. ${[D.genres[a.genres[0]], a.start].filter(Boolean).join(", ")}`, k === "linked" ? f(a) + " artists" : k === "lands" ? f(a) + " countries" : big(f(a)), f(a) / m)).join(""); }
  $("list").innerHTML = `<div class="in"><h2>Biggest artists</h2><p class="note">Follows the genre, year and country filters above. Spotify counts from Kworb, ${esc(D.asof)}.${k === "collabs" ? " Streams are for all the songs two artists share." : k === "linked" ? " Counts how many other artists on the map they share a song with." : k === "odd" ? " Pairs from different genre families whose closest matches by listeners have nobody in common. Streams are for all the songs they share." : k === "missing" ? " Pairs who share the most collaborators but have no song together in this data, among the 500 most played artists that match the filters. The data can miss songs, so some may have recorded together." : k === "lands" ? " Counts the home countries of everyone they share a song with." : ""}</p><div class="seg">${Object.entries(CH).map(([id, n]) => `<button data-ch="${id}" aria-pressed="${id === k}">${n}</button>`).join("")}</div><ul class="rows">${h || '<li class="sub">Nothing matches these filters.</li>'}</ul><p class="note">${D.about}</p></div>`;
}
function recsVia() { // people your artists have made songs with
  const s = new Map(); for (const a of A) { const w = histN.size ? histN.get(a.sp) || 0 : mine.get(a.sp); if (!w) continue; for (const [j, n] of adj[a.i]) { if (has(A[j].sp)) continue; const e = s.get(j) || { s: 0, why: [] }, p = Math.sqrt(w) * Math.log2(1 + n); e.s += p; e.why.push([p, a.name]); s.set(j, e); } }
  return [...s].map(([j, e]) => ({ a: A[j], s: e.s / A[j].partners ** .25, why: e.why.sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1]) })).filter(r => r.a.on && (!st.small || (r.a.listeners || 0) < 8)).sort((x, y) => y.s - x.s);
}
function recs() {
  const s = new Map(); for (const a of A) { const w = histN.size ? histN.get(a.sp) || 0 : mine.get(a.sp); if (!w) continue; for (const [j, v] of a.sim) { if (has(A[j].sp)) continue; const e = s.get(j) || { s: 0, why: [] }; const p = Math.sqrt(w) * v; e.s += p; e.why.push([p, a.name]); s.set(j, e); } }
  return [...s].map(([j, e]) => ({ a: A[j], s: e.s, why: e.why.sort((x, y) => y[0] - x[0]).slice(0, 3).map(x => x[1]) })).filter(r => r.a.on && (!st.small || (r.a.listeners || 0) < 8)).sort((x, y) => y.s - x.s);
}
function forYou() {
  const was = st.mine; if (was) { st.mine = false; for (const a of A) a.on = passes(a); } const l = (st.via === "songs" ? recsVia() : recs()).slice(0, 80); if (was) { st.mine = true; for (const a of A) a.on = passes(a); }
  const songs = hist ? Object.values(hist.songs).map(([t, a, m]) => [t, a, playsIn(m, st.range)]).filter(x => x[2]) : [], months = hist ? [...new Set(Object.values(hist.songs).flatMap(x => Object.keys(x[2])))].sort().reverse() : [];
  const total = songs.reduce((n, x) => n + x[2], 0), label = k => k.length === 4 ? k : new Date(k + "-15").toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const years = [...new Set(months.map(k => k.slice(0, 4)))], tab = hist ? st.tab : "recs"; let body;
  if (tab === "songs") { songs.sort((x, y) => y[2] - x[2]); body = songs.slice(0, 100).map(([t, a, n], k) => { const i = artistOf(a); return `<li class="song"><button class="r" ${i < 0 ? "disabled" : `data-a="${i}"`}><i class="dot" style="--c:var(--f${i < 0 ? 8 : A[i].fam})"></i><span class="n">${esc(t)}<small>${k + 1}. ${esc(a)}</small><i class="bar" style="--c:var(--f${i < 0 ? 8 : A[i].fam});width:${n / songs[0][2] * 100}%"></i></span><span class="v">${n} ${n === 1 ? "play" : "plays"}</span></button><a target="_blank" rel="noopener" aria-label="Find ${esc(t)} on YouTube Music" href="https://music.youtube.com/search?q=${encodeURIComponent(a === "Artist not listed" ? t : t + " " + a)}">Play</a></li>`; }).join(""); }
  else if (tab === "artists") { const m = new Map(); for (const [, a, n] of songs) { if (a === "Artist not listed") continue; const i = artistOf(a), k = i < 0 ? a : i; const e = m.get(k) || [0, 0, a, i]; e[0] += n; e[1]++; m.set(k, e); } const r = [...m.values()].sort((x, y) => y[0] - x[0]).slice(0, 100); body = r.map(([n, c, a, i], k) => { const sub = `${k + 1}. ${c} ${c === 1 ? "song" : "songs"}`, v = n + (n === 1 ? " play" : " plays"); return i < 0 ? `<li><button class="r" disabled><i class="dot" style="--c:var(--f8)"></i><span class="n">${esc(a)}<small>${sub}</small><i class="bar" style="--c:var(--f8);width:${n / r[0][0] * 100}%"></i></span><span class="v">${v}</span></button></li>` : row(A[i], sub, v, n / r[0][0]); }).join(""); }
  else body = l.map(r => row(r.a, (st.via === "songs" ? "Made songs with " : "Because you like ") + r.why.join(", "), r.a.listeners ? big(r.a.listeners) + " a month" : "", r.s / l[0].s)).join("");
  const on = v => `aria-pressed="${tab === v}"`, open = $("load1")?.open ?? !(hist || mine.size);
  $("list").innerHTML = `<div class="in"><h2>For you</h2><p class="note">${hist ? `${total.toLocaleString()} plays of ${songs.length.toLocaleString()} songs${st.range ? " in " + label(st.range) : ` from ${label(months.at(-1))} to ${label(months[0])}`}. Only you can see this: it stays in this browser.` : mine.size ? `Based on ${mine.size} artists you marked. An artist ranks higher when fans of several of yours also play them.` : "Load your listening history or add artists you like, and this page suggests who to try next."}</p>
  ${hist ? `<div class="seg"><button data-tab="songs" ${on("songs")}>Most played songs</button><button data-tab="artists" ${on("artists")}>Most played artists</button><button data-tab="recs" ${on("recs")}>Suggestions</button><select id="range" aria-label="Time period"><option value="">All time</option>${years.map(y => `<option ${y === st.range ? "selected" : ""}>${y}</option>`).join("")}${months.slice(0, 24).map(k => `<option value="${k}" ${k === st.range ? "selected" : ""}>${label(k)}</option>`).join("")}</select></div>` : ""}
  <details id="load1" ${open ? "open" : ""}><summary>Load your listening history</summary>
   <div id="drop"><label for="files"><b>Choose files</b> or drop them here</label><input id="files" type="file" multiple accept=".zip,.json,.html,.csv"><p class="sub">They are read on your device and never uploaded.</p></div>
   <p class="note"><b>YouTube Music:</b> go to <a target="_blank" rel="noopener" href="https://takeout.google.com/settings/takeout/custom/youtube">Google Takeout</a>, choose only <i>history</i> under YouTube, and load the zip it emails you. If your account deletes old history, load a new export every few months and this page adds it to the last one.</p>
   <p class="note"><b>Spotify:</b> request your data on the <a target="_blank" rel="noopener" href="https://www.spotify.com/account/privacy/">privacy page</a>. Account data covers about the past year. Extended streaming history covers everything but takes longer to arrive.</p>
   <p class="note"><b>Wrapped or Recap cards</b> are pictures, so type the artists they show into the list below.</p><p class="sub" id="imported" aria-live="polite"></p>${hist ? '<button id="forget">Forget my listening history</button>' : ""}</details>
  <details id="load2"><summary>Add artists from a list</summary><p class="note">One artist per line. The list stays in this browser.</p><textarea id="paste" aria-label="Artist names, one per line"></textarea><button id="addall">Add these artists</button><p class="sub" id="pasted" aria-live="polite"></p>${mine.size ? '<button id="wipe">Remove all my artists</button>' : ""}</details>
  ${tab === "recs" ? `<div class="seg">${l.length?'<button id="shareRecs">Share top suggestions</button>':''}<button data-via="fans" aria-pressed="${st.via === "fans"}">Shared fans</button><button data-via="songs" aria-pressed="${st.via === "songs"}">Worked with my artists</button><button id="small" aria-pressed="${st.small}">Under 8M listeners a month</button></div>` : ""}
  <ul class="rows">${body || (hist || mine.size ? '<li class="sub">Nothing matches.</li>' : "")}</ul></div>`;
  if ($("shareRecs")) $("shareRecs").onclick = () => window.shareProject("Music Map", "My Music Map discoveries: " + l.slice(0,5).map(r => r.a.name).join(", "));
}
$("list").addEventListener("change", e => { if (e.target.id === "files") importFiles(e.target.files); else if (e.target.id === "range") { st.range = e.target.value; countHist(); forYou(); } });
for (const t of ["dragover", "dragleave", "drop"]) $("list").addEventListener(t, e => { const d = e.target.closest?.("#drop"); if (!d) return; e.preventDefault(); d.classList.toggle("over", t === "dragover"); if (t === "drop") importFiles(e.dataTransfer.files); });
$("list").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.a) go(+b.dataset.a); else if (b.dataset.ch) { st.chart = b.dataset.ch; charts(); } else if (b.id === "small") { st.small = !st.small; forYou(); }
  else if (b.dataset.via) { st.via = b.dataset.via; forYou(); }
  else if (b.dataset.tab) { st.tab = b.dataset.tab; forYou(); }
  else if (b.id === "forget") { if (confirm("Remove your listening history from this browser? Your export files are not touched.")) { hist = null; st.range = ""; try { localStorage.removeItem("mapHist"); } catch { /* storage unavailable */ } countHist(); refilter(); } }
  else if (b.id === "wipe") { if (confirm("Remove all your marked artists from this browser?")) { mine.clear(); save(); refilter(); } }
  else if (b.id === "addall") { const miss = []; let n = 0; for (const t of $("paste").value.split("\n").map(x => x.trim()).filter(Boolean)) { const i = byName(t); if (i < 0) miss.push(t); else { mine.set(A[i].sp, mine.get(A[i].sp) || 1); n++; } } save(); refilter(); $("pasted").textContent = `Added ${n}.` + (miss.length ? ` Not on the map: ${miss.slice(0, 20).join(", ")}${miss.length > 20 ? ` and ${miss.length - 20} more` : ""}.` : ""); $("pasted").closest("details").open = true; }
});

/* ---------- world ---------- */
const world = makeWorld({ el: $("list"), esc, big, fold, row, go: i => go(i), artists: () => A });

/* ---------- controls ---------- */
let index; const byName = t => index.get(fold(t)) ?? -1;
function measure() { const b = $("stage").getBoundingClientRect(); if (!b.width) return; const dpr = devicePixelRatio || 1; if (W !== b.width || H !== b.height || cv.width !== Math.round(b.width * dpr)) { W = b.width; H = b.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } }
function view(v) {
  const was = st.view; st.view = v; const canvas = CANVAS.includes(v); document.body.classList.toggle("collab", v === "collab"); document.body.classList.toggle("nofilter", v === "world"); $("stage").hidden = !canvas; $("list").hidden = canvas;
  document.querySelectorAll("nav button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v));
  if (!canvas) { $("panel").hidden = true; st.sel = -1; path = game = line = null; audio.pause(); if (v === "world") world.show(); else { world.leave(); v === "charts" ? charts() : forYou(); } $("list").scrollTop = 0; return; }
  world.leave(); measure(); $("tip").hidden = true; st.hover = -1; line = null; if (was !== v) path = null; if (!cam[v]) fit(); cam.base = cam[v].fit ??= cam[v].k;
  if (was !== v && (was === "collab" || v === "collab")) { refilter(); if (st.sel >= 0) { if (shown(A[st.sel])) select(st.sel), centre(st.sel); else close(); } else history.replaceState(null, "", location.pathname + location.search + (v === "collab" ? "#collabs" : "")); }
  draw();
}
document.querySelector("nav").addEventListener("click", e => e.target.dataset.v && view(e.target.dataset.v));
$("ftoggle").onclick = () => { const o = $("filters").classList.toggle("open"); $("ftoggle").setAttribute("aria-expanded", o); };
$("fams").innerHTML = FAMS.map((f, i) => `<button data-f="${i}" aria-pressed="true"><i class="dot" style="--c:var(--f${i})"></i>${esc(f)}</button>`).join("");
$("fams").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; const f = +b.dataset.f;
  if (st.fams.size === FAMS.length) st.fams = new Set([f]); else st.fams.has(f) ? st.fams.delete(f) : st.fams.add(f);
  if (!st.fams.size) st.fams = new Set(FAMS.keys()); famsUI(); refilter();
});
const famsUI = () => document.querySelectorAll("#fams button").forEach(b => b.setAttribute("aria-pressed", st.fams.has(+b.dataset.f)));
for (const k of ["genre", "country", "size", "lines"]) $(k).onchange = e => { st[k] = e.target.value; refilter(); };
$("together").onchange = e => { st.together = +e.target.value; if (st.sel >= 0 && !shown(A[st.sel])) close(); refilter(); };
for (const k of ["y0", "y1"]) $(k).onchange = e => { const v = parseInt(e.target.value, 10); st[k] = v || null; refilter(); };
$("mine").onchange = e => { st.mine = e.target.checked; refilter(); };
$("reset").onclick = () => { Object.assign(st, { fams: new Set(FAMS.keys()), y0: null, y1: null, genre: "", country: "", mine: false, together: 1 }); $("together").value = 1; for (const k of ["y0", "y1", "genre", "country"]) $(k).value = ""; $("mine").checked = false; famsUI(); refilter(); };
$("lucky").onclick = () => { const near = recs().slice(0, 300).map(r => r.a), l = near.length > 20 ? near : A.filter(a => a.on && !has(a.sp) && a.sim.length); if (l.length) go(l[Math.floor(Math.random() * l.length)].i); };
let hit = 0;
$("q").addEventListener("input", () => {
  const t = fold($("q").value), h = $("hits"); if (!t || !A) { h.hidden = true; $("q").setAttribute("aria-expanded", false); return; }
  const l = A.filter(a => a.key.includes(t)).sort((a, b) => (b.key === t) - (a.key === t) || b.key.startsWith(t) - a.key.startsWith(t) || (b.total || 0) - (a.total || 0)).slice(0, 10); hit = 0;
  h.innerHTML = l.map((a, n) => `<li role="option" aria-selected="${!n}" data-a="${a.i}">${esc(a.name)}<span>${esc(D.genres[a.genres[0]] || "")}</span></li>`).join("") || "<li>No artist by that name</li>"; h.hidden = false; $("q").setAttribute("aria-expanded", true);
});
$("q").addEventListener("keydown", e => {
  const l = [...$("hits").querySelectorAll("[data-a]")]; if (e.key === "Escape") return $("hits").hidden = true; if (!l.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); hit = (hit + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length; l.forEach((x, n) => x.setAttribute("aria-selected", n === hit)); l[hit].scrollIntoView({ block: "nearest" }); }
  if (e.key === "Enter") l[hit]?.click();
});
$("hits").addEventListener("click", e => { const l = e.target.closest("[data-a]"); if (!l) return; $("hits").hidden = true; $("q").value = ""; go(+l.dataset.a); });
document.addEventListener("click", e => { if (!e.target.closest(".find")) $("hits").hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape" && st.sel >= 0) close(); });

/* ---------- start ---------- */
(async () => {
  const worldFiles = Promise.all(["world.json", "waves.json"].map(f => fetch(f).then(r => r.json()))).catch(() => null);
  try { D = await (await fetch("data.json")).json(); } catch { $("load").textContent = "The map data did not load. Reload the page to try again."; return; }
  const K = D.cols; A = D.artists.map((r, i) => { const a = { i }; K.forEach((k, n) => a[k] = r[n]); a.key = fold(a.name); return a; });
  const places = world.load(await worldFiles); document.querySelector('nav [data-v="world"]').hidden = !places;
  if (places) for (const a of A) if (a.country in places.alias) a.country = places.alias[a.country]; // some sources give a city instead of a country
  index = new Map(); for (const a of [...A].sort((p, q) => (p.total || 0) - (q.total || 0))) index.set(a.key, a.i);
  adj = A.map(() => []); for (const [i, j, n, m, t] of D.collabs) { adj[i].push([j, n, m, t]); adj[j].push([i, n, m, t]); }
  A.forEach((a, i) => { a.partners = adj[i].length; knows[i] = new Set(adj[i].map(e => e[0])); a.lands = new Set(adj[i].map(e => A[e[0]].country).filter(Boolean)).size; a.most = adj[i].reduce((m, e) => Math.max(m, e[1]), 0); }); pairs = [...D.collabs].sort((p, q) => q[2] - p[2] || q[3] - p[3]);
  document.querySelector('nav [data-v="collab"]').hidden = !D.cregions;
  fans = A.map(a => a.sim.map(x => x[0])); A.forEach(a => a.sim.forEach(([j]) => { if (!fans[j].includes(a.i)) fans[j].push(a.i); }));
  if (!mine.size && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) try { const r = await fetch("mine.json"); if (r.ok) { const m = await r.json(); mine = new Map(Object.entries(m)); } } catch { /* optional private file */ }
  countHist(); if (hist) st.tab = "songs";
  yLo = 1940; yHi = new Date().getFullYear(); timeline(); theme();
  const cnt = (f) => { const m = new Map(); for (const a of A) for (const x of f(a)) if (x !== "" && x != null) m.set(x, (m.get(x) || 0) + 1); return [...m].filter(x => x[1] > 4); };
  $("genre").innerHTML = '<option value="">Any</option>' + cnt(a => a.genres).sort((p, q) => D.genres[p[0]].localeCompare(D.genres[q[0]])).map(([g, n]) => `<option value="${g}">${esc(D.genres[g])} (${n})</option>`).join("");
  $("country").innerHTML = '<option value="">Anywhere</option>' + cnt(a => [a.country]).sort((p, q) => q[1] - p[1]).map(([c, n]) => `<option value="${esc(c)}">${esc(c)} (${n})</option>`).join("");
  const dl = document.createElement("datalist"); dl.id = "names"; dl.innerHTML = A.slice().sort((p, q) => (q.total || 0) - (p.total || 0)).map(a => `<option value="${esc(a.name)}">`).join(""); document.body.append(dl);
  $("load").hidden = true; measure(); cam.baseR = Math.min(1, Math.max(.5, Math.min(W, H) / 800)); cam.base = 1; refilter(); fit(); view("map");
  const ro = new ResizeObserver(() => { const w = W, h = H; measure(); if (CANVAS.includes(st.view)) { const v = cam[st.view]; v.x += (W - w) / 2; v.y += (H - h) / 2; paint(); } }); ro.observe($("stage"));
  const re = () => { theme(); draw(); }; matchMedia("(prefers-color-scheme:dark)").addEventListener("change", re);
  document.fonts?.ready.then(draw);
  const fromHash = () => { if (location.hash === "#daily" && D.cregions) return play(...daily().pair); const two = location.hash.match(/^#(path|play)-(\w+)-(\w+)$/); if (two && D.cregions) { const [i, j] = [two[2], two[3]].map(s => A.findIndex(a => a.sp === s)); if (i < 0 || j < 0 || i === j) return; if (two[1] === "play") return play(i, j); if (st.view !== "collab") view("collab"); go(i); $("conn").value = A[j].name; connect(j); return; } if (location.hash === "#collabs" && D.cregions) { if (st.view !== "collab") view("collab"); return; } if (/^#world(-|$)/.test(location.hash) && places) { world.open(location.hash.slice(7)); if (st.view !== "world") view("world"); return; } const i = A.findIndex(a => a.sp === location.hash.slice(1)); if (i >= 0 && i !== st.sel) go(i); }; addEventListener("hashchange", fromHash); fromHash();
})();
}
