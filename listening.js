"use strict";
/* Reads listening-history exports inside the browser. Nothing is sent anywhere.
   readListening(files) -> { plays: [[title, artist, Date, source]], names: [artist], notes: [text] } */
window.readListening = async files => {
  const plays = [], names = [], notes = [];
  const clean = s => s === "Release - Topic" ? "Artist not listed" : s.replace(/ - Topic$/, "") // "Release" is YouTube's stand-in for a missing artist
    .replace(/VEVO$/i, "").trim();
  const isDate = d => d instanceof Date && !isNaN(d);
  const add = (t, a, d, src) => { if (t && a && isDate(d)) plays.push([t.trim(), clean(a), d, src]); };

  function json(d) {
    if (!Array.isArray(d)) return false;
    let hit = false;
    for (const x of d) {
      if (!x || typeof x !== "object") continue;
      if ("titleUrl" in x || "header" in x) { // Google Takeout
        hit = true;
        if (x.header === "YouTube Music" && x.subtitles?.[0]?.name) add(String(x.title).replace(/^Watched /, ""), x.subtitles[0].name, new Date(x.time), "youtube");
      } else if ("msPlayed" in x) { hit = true; if (x.msPlayed >= 30000) add(x.trackName, x.artistName, new Date(String(x.endTime).replace(" ", "T") + "Z"), "spotify"); } // Spotify account data
      else if ("ms_played" in x) { hit = true; if (x.ms_played >= 30000) add(x.master_metadata_track_name, x.master_metadata_album_artist_name, new Date(x.ts), "spotify"); } // Spotify extended history
    }
    return hit;
  }
  function html(t) { // Google Takeout's default format
    let hit = false;
    for (const part of t.split('<div class="outer-cell').slice(1)) {
      hit = true; if (!/mdl-typography--title">YouTube Music</.test(part)) continue;
      const el = new DOMParser().parseFromString('<div class="' + part, "text/html").querySelector(".content-cell"), a = el?.querySelectorAll("a");
      if (a?.length < 2) continue;
      const when = el.lastChild?.textContent.trim().replace(/[\u202f\u00a0]/g, " ").replace(/ [A-Z]{2,5}$/, "");
      add(a[0].textContent, a[1].textContent, new Date(when), "youtube");
    }
    return hit;
  }
  function csv(t) { // playlist exports: take the artist column
    const rows = []; let row = [], c = "", q = false;
    for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ",") { row.push(c); c = ""; } else if (ch === "\n") { row.push(c.replace(/\r$/, "")); rows.push(row); row = []; c = ""; } else c += ch; }
    if (c || row.length) rows.push([...row, c]);
    const k = (rows[0] || []).findIndex(h => /artist/i.test(h) && !/uri|id|genre|url/i.test(h)); if (k < 0) return false;
    for (const r of rows.slice(1)) if (r[k]) names.push(r[k].split(/[;,]/)[0].trim());
    return true;
  }
  async function unzip(file) { // reads only the listening files out of a zip, however large the zip is
    const tail = new DataView(await file.slice(Math.max(0, file.size - 65558)).arrayBuffer()); let e = tail.byteLength - 22;
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw Error("not a zip");
    const size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
    if (start === 0xffffffff) throw Error("zip too large");
    const b = new Uint8Array(await file.slice(start, start + size).arrayBuffer()), d = new DataView(b.buffer), out = [];
    for (let p = 0; p + 46 <= b.length && d.getUint32(p, true) === 0x02014b50;) {
      const nl = d.getUint16(p + 28, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      if (/(watch-history\.(json|html)|Streaming_?History.*\.json)$/i.test(name) && !/video|podcast/i.test(name.split("/").pop())) {
        const method = d.getUint16(p + 10, true), len = d.getUint32(p + 20, true), at = d.getUint32(p + 42, true);
        const h = new DataView(await file.slice(at, at + 30).arrayBuffer()), from = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
        let blob = file.slice(from, from + len); if (method === 8) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob();
        out.push([name, await blob.text()]);
      }
      p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
    }
    return out;
  }
  function text(name, t) {
    t = t.replace(/^\ufeff/, ""); let ok = false, n = plays.length;
    try { ok = /^\s*[[{]/.test(t) ? json(JSON.parse(t)) : /^\s*</.test(t) ? html(t) : csv(t); } catch { ok = false; }
    if (!ok) notes.push(`${name}: not a listening history I can read.`); else if (plays.length === n && !names.length) notes.push(`${name}: no music plays found in it.`);
  }
  for (const f of files) {
    if (/^image\//.test(f.type)) { notes.push(`${f.name}: that is a picture. Type the artists it shows into the box instead.`); continue; }
    try {
      if (/\.zip$/i.test(f.name)) { const l = await unzip(f); if (!l.length) notes.push(`${f.name}: no listening history inside. Check that history was included in the export.`); for (const [n, t] of l) text(n.split("/").pop(), t); }
      else text(f.name, await f.text());
    } catch (e) { notes.push(`${f.name}: could not be opened${e.message === "zip too large" ? " because it is over 4 GB. Unzip it and choose the watch-history file" : ""}.`); }
  }
  return { plays, names, notes };
};
