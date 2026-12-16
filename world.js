"use strict";
/* The World page: where artists come from, and the waves that carried one place's music to others. */
function makeWorld({ el, esc, big, fold, row, go, artists }) {
  const NOW = new Date().getFullYear(), Y0 = 1955;
  const s = { year: NOW, wave: null, country: null, region: null }; let M, waves, timer = 0, active = false, w = 0;
  const span = v => `${v.y0} to ${v.y1 ?? "now"}`, live = (v, y) => v.y0 <= y && (v.y1 ?? NOW) >= y, list = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l.at(-1);
  const regionOf = a => M.region[a.country], byStreams = (a, b) => (b.total || 0) - (a.total || 0), home = v => v.from.map(c => M.region[c]).concat(v.region);

  function load(files) {
    if (!files) return null; [M, waves] = files;
    const find = new Map(); for (const a of [...artists()].sort((a, b) => byStreams(b, a))) { find.set(a.key, a); find.set(a.key + "@" + a.country, a); }
    for (const v of waves) v.list = v.artists.map(n => { const [k, c] = n.split("@"); return find.get(fold(k) + (c ? "@" + c : "")); }).filter(Boolean).sort(byStreams);
    return M;
  }

  /* ---------- map ---------- */
  function shownWaves() { return s.wave ? [s.wave] : s.country ? waves.filter(v => v.from.includes(s.country)) : s.region ? waves.filter(v => home(v).includes(s.region)) : waves.filter(v => live(v, s.year)); }
  function map() {
    const box = el.querySelector("#wmap"); if (!box) return; w = box.clientWidth; if (!w) return;
    const k = w / M.w, h = Math.round(M.h * k), P = c => M.at[c].map(n => n * k), on = shownWaves(), upto = s.wave || s.country || s.region ? NOW : s.year;
    const tot = new Map(); for (const a of artists()) if (M.at[a.country] && (upto >= NOW || (a.start && a.start <= upto))) tot.set(a.country, (tot.get(a.country) || 0) + (a.total || 0));
    const most = Math.max(1, ...tot.values()), R = v => Math.max(2.2, Math.sqrt(v / most) * Math.max(17, 36 * k));
    const from = new Set(on.flatMap(v => v.from)), to = new Set(on.flatMap(v => v.to)), pick = c => s.country === c || (s.region && M.region[c] === s.region);
    const land = M.shapes.map(([n, d]) => `<path d="${d}" data-c="${esc(n)}" class="${tot.has(n) ? "has" : ""} ${from.has(n) || pick(n) ? "from" : s.wave && to.has(n) ? "to" : ""}"/>`).join("");
    const dots = [...tot].sort((a, b) => b[1] - a[1]).map(([c, v]) => { const [x, y] = P(c); return `<circle cx="${x}" cy="${y}" r="${R(v)}" data-c="${esc(c)}" class="${from.has(c) || pick(c) ? "from" : ""}"><title>${esc(c)}: ${big(v)} streams</title></circle>`; }).join("");
    const seen = new Set(), arcs = []; // one arrow per pair of countries, however many waves share it
    for (const v of on) for (const a of v.from) for (const b of v.to) { const id = a + ">" + b; if (a === b || v.from.includes(b) || seen.has(id)) continue; seen.add(id);
      const [x1, y1] = P(a), [x2, y2] = P(b), d = Math.hypot(x2 - x1, y2 - y1) || 1, cx = (x1 + x2) / 2, cy = Math.max(6, (y1 + y2) / 2 - d * .28), t = Math.atan2(y2 - cy, x2 - cx), n = s.wave ? 8 : 5.5;
      arcs.push(`<g class="arc${s.wave ? " draw" : ""}"><path pathLength="1" d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}"/><polygon points="0,0 ${-n},${n * .5} ${-n},${-n * .5}" transform="translate(${x2} ${y2})rotate(${t * 180 / Math.PI})"/></g>`); }
    const boxes = [], names = [], done = new Set(), put = (c, strong) => { if (done.has(c)) return; done.add(c); const [x, y] = P(c), z = w < 600 ? 12 : 14, half = c.length * z * .3 + 2, cx = Math.min(w - half, Math.max(half, x));
      for (const dy of [R(tot.get(c) || 0) + z * .8, -R(tot.get(c) || 0) - z * .7]) { const b = [cx - half, y + dy - z * .6, cx + half, y + dy + z * .6]; if (b[1] < 0 || b[3] > h || boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue; boxes.push(b); names.push(`<text x="${cx}" y="${y + dy}" font-size="${z}" class="${strong ? "from" : ""}">${esc(c)}</text>`); return; } };
    const rank = l => [...l].sort((a, b) => (tot.get(b) || 0) - (tot.get(a) || 0));
    if (s.country) put(s.country, 1); rank(from).forEach(c => put(c, 1)); if (s.wave) rank(to).forEach(c => put(c)); else if (s.region) rank([...tot.keys()].filter(pick)).forEach(c => put(c, 1)); else if (w > 600) rank(tot.keys()).slice(0, 16).forEach(c => put(c));
    box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="World map. ${esc(on.map(v => `${v.name}: from ${list(v.from)} to ${list(v.to)}`).join(". "))}"><g class="land" transform="scale(${k})">${land}</g><g class="dots">${dots}</g>${arcs.join("")}<g class="names">${names.join("")}</g></svg>`;
  }

  /* ---------- text beside the map ---------- */
  const waveRow = v => `<li><button class="r" data-w="${v.id}"><span class="n">${esc(v.name)}<small>${esc(list(v.from))}</small></span><span class="v">${span(v)}</span></button></li>`;
  const rows = l => `<ul class="rows">${l.map(a => row(a, [a.country, a.start && "from " + a.start].filter(Boolean).join(", "), big(a.total))).join("")}</ul>`;
  function eras(l) {
    const by = new Map(); for (const a of l) if (a.start) { const d = Math.max(1950, Math.floor(a.start / 10) * 10); if (!by.has(d)) by.set(d, []); by.get(d).push(a); }
    return [...by].sort((a, b) => b[0] - a[0]).map(([d, x]) => `<h3>${d === 1950 ? "Started in the 1950s or earlier" : `Started in the ${d}s`}</h3>${rows(x.sort(byStreams).slice(0, 5))}`).join("");
  }
  function info() {
    const box = el.querySelector("#winfo"); if (!box) return; let h;
    if (s.wave) { const v = s.wave, n = waves.indexOf(v);
      h = `<h2>${esc(v.name)}</h2><p class="when">${span(v)}</p><p>${esc(v.text)}</p><p class="sub">From ${esc(list(v.from))}. Reached ${esc(list(v.to))}${v.to.length > 2 ? ", among others" : ""}.</p>
      <div class="seg"><button data-w="${waves.at(n - 1).id}">Earlier wave</button><button data-w="${waves[(n + 1) % waves.length].id}">Later wave</button><button data-all>Show all</button></div><h3>Artists in this wave</h3>${rows(v.list)}${v.also.length ? `<p class="sub">Also part of it, but not on this site: ${esc(list(v.also))}.</p>` : ""}`; }
    else if (s.country || s.region) { const name = s.country || s.region, l = artists().filter(a => s.country ? a.country === s.country : regionOf(a) === s.region), ws = shownWaves(), into = s.country ? waves.filter(v => v.to.includes(name) && !v.from.includes(name)) : [];
      const cs = s.region ? Object.keys(M.region).filter(c => M.region[c] === s.region).map(c => [c, l.filter(a => a.country === c).length]).filter(c => c[1]).sort((a, b) => b[1] - a[1]) : [];
      h = `<h2>${esc(name)}</h2><p class="when">${l.length.toLocaleString()} ${l.length === 1 ? "artist" : "artists"}</p><div class="seg">${s.country ? `<button data-r="${esc(M.region[name])}">${esc(M.region[name])}</button>` : ""}<button data-all>Show all</button></div>
      ${cs.length > 1 ? `<h3>Countries</h3><div class="tags">${cs.map(([c, n]) => `<button data-c="${esc(c)}">${esc(c)} (${n})</button>`).join("")}</div>` : ""}
      ${ws.length ? `<h3>Waves that started here</h3><ul class="rows">${ws.map(waveRow).join("")}</ul>` : ""}${into.length ? `<h3>Waves that arrived here</h3><ul class="rows">${into.map(waveRow).join("")}</ul>` : ""}${eras(l)}`; }
    else { const on = shownWaves().sort((a, b) => b.y0 - a.y0); h = `<h2>${s.year >= NOW ? "Happening now" : "In " + s.year}</h2><p class="sub">Pick a wave for its story, or a country for its artists.</p><ul class="rows">${on.map(waveRow).join("") || '<li class="sub">No waves listed for this year.</li>'}</ul>`; }
    box.innerHTML = h; box.scrollTop = 0;
  }

  /* ---------- wave timeline ---------- */
  const X = y => (y - Y0) / (NOW + 1 - Y0) * 100;
  function bars() {
    const ticks = []; for (let y = 1960; y <= NOW; y += 10) ticks.push(y);
    return `<div class="gantt"><div class="g axis" aria-hidden="true"><span></span><div class="track">${ticks.map(y => `<i style="left:${X(y)}%">${y}</i>`).join("")}</div></div>` + M.regions.map(r => { const l = waves.filter(v => v.region === r); if (!l.length) return "";
      return `<h3><button data-r="${esc(r)}">${esc(r)}</button></h3>` + l.map(v => `<button class="g" data-w="${v.id}"><span>${esc(v.name)}<small>${span(v)}</small></span><div class="track"><b style="left:${X(v.y0)}%;width:${X((v.y1 ?? NOW) + 1) - X(v.y0)}%"></b></div></button>`).join(""); }).join("") + "</div>";
  }
  function sync() {
    const all = !s.wave && !s.country && !s.region, on = new Set(shownWaves().map(v => v.id));
    el.querySelectorAll(".gantt .g[data-w]").forEach(b => { b.classList.toggle("on", on.has(b.dataset.w)); b.setAttribute("aria-pressed", s.wave?.id === b.dataset.w); });
    el.querySelectorAll("#wregions button").forEach(b => b.setAttribute("aria-pressed", b.dataset.r ? s.region === b.dataset.r : all));
    el.querySelector("#wyear").value = s.year; el.querySelector("#wyl").textContent = s.year; el.querySelector("#wyearbox").classList.toggle("off", !all);
    el.querySelector("#wplay").textContent = timer ? "Pause" : "Play";
  }
  const hash = () => history.replaceState(null, "", "#world" + (s.wave ? "-" + s.wave.id : ""));
  function render() { map(); info(); sync(); hash(); }
  function set(o, top) { stop(); Object.assign(s, { wave: null, country: null, region: null }, o); if (!active) return; render(); if (top) el.scrollTo({ top: 0, behavior: "smooth" }); }
  function stop() { clearInterval(timer); timer = 0; }
  function play() {
    if (timer) { stop(); return sync(); }
    Object.assign(s, { wave: null, country: null, region: null }); if (s.year >= NOW) s.year = Y0;
    timer = setInterval(() => { s.year++; if (s.year >= NOW) { s.year = NOW; stop(); } render(); }, 700); render();
  }
  function show() {
    active = true;
    el.innerHTML = `<div class="in world"><h2>Music around the world</h2><p class="note">Circles are sized by the Spotify streams of each country's artists today. Arrows show where a wave started and where it landed.</p>
    <div class="seg" id="wregions" role="group" aria-label="Regions"><button data-all>All</button>${M.regions.map(r => `<button data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <div id="wtop"><div><div id="wmap"></div><div id="wyearbox"><button id="wplay">Play</button><input id="wyear" type="range" min="${Y0}" max="${NOW}" step="1" aria-label="Year"><output id="wyl" for="wyear"></output></div></div><div id="winfo" aria-live="off"></div></div>
    <h2 class="gt">Every wave</h2>${bars()}<p class="note">The waves, their dates and where they landed are a hand-picked summary, not a measurement. Dates are approximate. Country outlines: Natural Earth.</p></div>`;
    render();
  }
  el.addEventListener("click", e => {
    if (!active) return; const b = e.target.closest("[data-w],[data-c],[data-r],[data-all],#wplay"); if (!b) return;
    if (b.id === "wplay") play(); else if (b.dataset.w) set({ wave: waves.find(v => v.id === b.dataset.w) }, 1); else if (b.dataset.r) set({ region: b.dataset.r }, b.closest(".gantt")); else if (b.dataset.c) { if (M.region[b.dataset.c]) set({ country: b.dataset.c }); } else set({});
  });
  el.addEventListener("input", e => { if (e.target.id === "wyear") { const y = +e.target.value; set({ year: y }); } });
  new ResizeObserver(() => { const b = active && el.querySelector("#wmap"); if (b && b.clientWidth !== w) map(); }).observe(el);
  return { load, show, leave() { if (active) { active = false; stop(); if (location.hash.startsWith("#world")) history.replaceState(null, "", location.pathname + location.search); } }, open(id) { const v = waves.find(x => x.id === id); set(v ? { wave: v } : {}); } };
}
