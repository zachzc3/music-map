"""Turn cache/ into data.json and songs.json. Run fetch.py, fetch_mb.py, fetch_deezer.py (and fetch_outer.py) first."""
import json, re, math, random, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import igraph as ig, numpy as np
B = Path(__file__).resolve().parent; C = B / "cache"; OUT = B.parent
L = lambda n, d=None: json.loads((C / n).read_text(encoding="utf-8")) if (C / n).exists() else d
fold = lambda s: re.sub(r"[^\w]+", "", re.sub(r"^the ", "", "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower().replace("&", "and"))).replace("_", "")
random.seed(7); np.random.seed(7)
FAMS = ["Pop", "Rock and metal", "Hip-hop", "R&B and soul", "Country and folk", "Electronic", "Latin", "Jazz, classical, score", "Other"]
# First match wins, so specific styles come before broad ones.
RULES = [(6, r"latin|reggaeton|mexican|norte|corrido|banda|ranchera|salsa|bachata|cumbia|sertanej|mpb|samba|bossa|pagode|funk carioca|brazilian|baile|sierre|mariachi|merengue|vallenato|tejano|duranguense|grupera|bolero|urbano|forr|piseiro|arrocha|flamenco|trapeton|dembow|perreo"),
 (7, r"film|score|soundtrack|classical|opera|orchestra|jazz|swing|big band|bebop|baroque$|romantic|composer|standards|easy listening|traditional pop|crooner|show tune|musical|new age|lounge|carnatic|hindustani|ghazal|qawwali|bhajan"),
 (8, r"k-pop|j-pop|j-rock|reggae$|reggae |dancehall|ska|afrobeat|amapiano|bollywood|indian|punjabi|bhangra|christian|gospel|worship|children|nursery|christmas|comedy|opm|c-pop|mandopop|cantopop|arab|turkish|world|soca|anime|meditation|noise|indonesian|dangdut|thai|schlager|h.rspiel|v-pop|city pop|musique"),
 (2, r"hip.?hop|\brap|trap|drill|crunk|grime|g-funk|boom bap|phonk|dirty south|horrorcore|hyphy|plugg"),
 (3, r"r&b|r & b|rnb|rhythm|soul|funk|motown|quiet storm|new jack|doo.?wop|disco|urban contemporary"),
 (4, r"country|folk|americana|bluegrass|singer.?songwriter|honky|outlaw|red dirt|acoustic"),
 (5, r"electro(?!nic rock)|electronic(?! rock)|house|edm|techno|trance|dubstep|dance(?!-?pop)|garage$|drum and bass|ambient|idm|downtempo|chillout|lo-?fi|eurodance|synthwave|trip hop|big beat|hardstyle|bass|breakbeat|club|electronica|chillwave"),
 (1, r"rock|metal|punk|grunge|emo|indie(?! pop)|new wave|shoegaze|britpop|blues|hardcore|aor|progressive|psychedel|post-|goth|jangle"),
 (0, r"pop|ballad|boy band|girl group|adult contemporary|singer")]
RX = [(f, re.compile(r)) for f, r in RULES]
JUNK = re.compile(r"^(\d|top |english|british|american|german|uk$|usa|queer|gen z|female|male |european|club$|classic pop|rock and indie|pop and chart|alternative/|contemporary (pop/|rap)|singers?$|god$|aln|vyr|nuno|sxsw|christmas|hip hop rnb|french$|canadian$|indian$|turkish$|spanish$|instrumental$|producer|composers?$|alternative$|indie$|dance$|boy group|2008|hiphop$|parent|seen|australian|irish|swedish|korean|japanese|brazilian$|mexican$|italian)")
SAME = {"hip-hop": "hip hop", "rap": "hip hop", "rapping": "hip hop", "synthpop": "synth-pop", "rhythm and blues": "r&b", "rhythm & blues": "r&b", "rnb": "r&b", "pop music": "pop", "rock music": "rock", "electronic music": "electronic", "country music": "country", "folk music": "folk", "house music": "house", "trap music": "trap", "electronic dance music": "edm", "dance music": "dance-pop", "heavy metal music": "heavy metal", "folk-pop": "folk pop", "pop-punk": "pop punk", "latin trap": "latin trap", "trap latino": "latin trap", "singer/songwriter": "singer-songwriter", "regional mexican music": "regional mexican", "regional mexicano": "regional mexican", "film score": "film score", "soundtrack": "film score", "film soundtrack": "film score", "filmi": "indian film music", "bollywood": "indian film music", "classical music": "classical", "gospel music": "gospel", "ambient music": "ambient", "soul music": "soul", "jazz music": "jazz", "contemporary christian music": "contemporary christian", "latin urban": "reggaeton", "dirty south": "southern hip hop", "country folk": "country folk", "alternative pop": "alternative pop", "art-pop": "art pop"}
def norm(t):
    t = t.lower().replace("hip-hop", "hip hop").strip(); return SAME.get(t, t)
def fam(t):
    for f, r in RX:
        if r.search(t): return f

K = L("kworb.json"); W = L("wd_ids.json") + [{"sp": m["sp"], "mb": m["mb"]} for m in L("mb_ids.json")] + L("outer_ids.json", [])
for i, v in (L("outer_kworb.json") or {}).items(): K.setdefault(i, v)
by_mb = {x["mb"]: x["a"] for x in L("wd_from_mb.json") + L("wd_from_mb2.json", [])}
meta = {m["artist_mbid"]: m for f in ("lb_meta.json", "lb_meta2.json") for m in L(f, [])}
cand = defaultdict(list)
for w in W: cand[w["sp"]].append((w.get("a") or by_mb.get(w.get("mb")), w.get("mb"), int(w.get("links", 0))))
props, dates = defaultdict(lambda: defaultdict(list)), defaultdict(lambda: defaultdict(list))
for f in ("wd_props.json", "wd_props2.json"):
    for r in L(f, []): props[r["a"]][r["p"][-4:].strip("/")].append((r["v"], r.get("vLabel", "")))
for f in ("wd_dates.json", "wd_dates2.json"):
    for r in L(f, []):
        if re.match(r"\d{4}", r["v"]): dates[r["a"]][r["p"].rsplit("/")[-1]].append(int(r["v"][:4]))
first = {r["a"]: int(r["y"]) for f in ("wd_first.json", "wd_first2.json") for r in L(f, []) if r.get("y", "").isdigit()}
dz = {}
for f in ("wd_deezer.json", "wd_deezer2.json"):
    for r in L(f, []): dz.setdefault(r["a"], r["v"])
# Billboard first-chart year, from the Music Through the Decades data next door.
hot = {}
hd = OUT.parent / "zachzc3.github.io" / "music-through-the-decades" / "data" / "artist-map.json"
if hd.exists():
    for n, h in json.loads(hd.read_text(encoding="utf-8"))["artists"]:
        hot[fold(n)] = 1958 + (h[0] + 7) // 12
NOISE = re.compile(r"^disney$|white noise|rain sounds|sleep|lullab|\bcast\b|h.rspiel|bibi (blocks|und)|die drei|nature sound|baby |records$|sped up|radiance|dream supplier|league of legends|elder scrolls|the album|bluey|cocomelon|soundtrack|various artists|study music|meditation|benjamin bl|conni$|tkkg|peppa|paw patrol|f.nf freunde", re.I)
KEEP = re.compile(r"hamilton|sleep token|^sleeping with sirens|baby (keem|bash|boy|tate|rasta)|lil baby|dababy", re.I)

AREAS = {a for a, n in Counter(m["area"] for m in meta.values()).items() if a and n >= 10} - {"Los Angeles", "London", "Culiacán", "Atlanta", "Berlin", "New York", "Nashville", "Chicago", "Houston", "Toronto", "Stockholm", "Paris", "Melbourne", "Sydney", "Brooklyn", "Manchester", "Seattle", "Austin", "Miami", "San Francisco", "Philadelphia", "Detroit", "Boston", "Portland", "Dublin", "Glasgow", "Liverpool", "Birmingham"}
arts, seen = [], set()
for sp, k in K.items():
    if NOISE.search(k["name"]) and not KEEP.search(k["name"]): continue
    c = sorted(cand.get(sp, []), key=lambda x: (-bool(x[0]), -x[2], -len(meta.get(x[1], {}).get("tags", []))))
    q, mb = next(((a, m) for a, m, _ in c if a), (None, None)); mb = mb or next((m for _, m, _ in c if m), None)
    m = meta.get(mb, {}); p = props.get(q, {}); d = dates.get(q, {})
    if mb and mb in seen: continue
    seen.add(mb) if mb else 0
    tags = Counter()
    for t, n in m.get("tags", []):
        if n > 0 and not JUNK.search(t.lower()): tags[norm(t)] += n
    top = max(tags.values(), default=1)
    for v, l in p.get("P136", []):
        if l and not re.match(r"Q\d+$", l): tags[norm(l)] += max(1, top * .5)
    tags = Counter({t: n for t, n in tags.items() if fam(t) is not None})
    fs = Counter()
    for t, n in tags.items(): fs[fam(t)] += n * (.6 if t in ("pop", "latin", "electronic", "rock") else 1)
    group = None if not (m or p) else int(m.get("type") in ("Group", "Orchestra", "Choir") or (not m.get("type") and not d.get("P569")))
    birth = min(d.get("P569", [0])) or (m.get("begin_year") or 0 if m.get("type") == "Person" else 0)
    form = 0 if not group else min(d.get("P571", []) + ([m["begin_year"]] if m.get("begin_year") else []), default=0)
    work = min(d.get("P2031", []), default=0); fr = first.get(q, 0); h = hot.get(fold(k["name"]), 0)
    ok = lambda y: y and y >= 1900 and y <= 2026 and (not birth or y >= birth + 9) and (not form or y >= form - 1)
    # One stray early date is common, so career start and first dated work must agree: take the later, but never later than a first chart entry.
    two = [y for y in (fr, work) if ok(y)]; ys = ([max(two)] if two else []) + ([h] if ok(h) else [])
    start = min(ys) if ys else (form if form >= 1900 else None)
    died = max(d.get("P570", []), default=None)
    if died and start and start > died: start = None   # composers: that date is a recording, not their career
    end = max(d.get("P576", []) + d.get("P2032", []) , default=None) if group else max(d.get("P570", []), default=None)
    wc = [l for v, l in p.get("P495", []) + p.get("P27", []) if l]; area = m.get("area") or ""
    country = area if area in AREAS or not wc else wc[0]
    country = {"United States of America": "United States", "People's Republic of China": "China", "Türkiye": "Turkey", "Kingdom of Denmark": "Denmark", "Kingdom of the Netherlands": "Netherlands", "Los Angeles": "United States", "London": "United Kingdom", "Culiacán": "Mexico", "Atlanta": "United States", "Berlin": "Germany", "New York": "United States", "England": "United Kingdom", "Scotland": "United Kingdom", "Wales": "United Kingdom"}.get(country, country)
    S = L(f"songs/{sp}.json") or {"total": None, "songs": []}
    t = float(k["total"][0]) if "total" in k else (S["total"] / 1e6 if S["total"] else None)
    day = float(k["total"][1]) if "total" in k else round(sum(s[3] for s in S["songs"]) / 1e6, 3) or None
    li = round(int(k["listeners"][0]) / 1e6, 2) if "listeners" in k else None
    arts.append(dict(name=k["name"], sp=sp, mb=mb, q=q, tags=tags, fs=fs, fam=fs.most_common(1)[0][0] if fs else None, start=start, end=end if end and start and end >= start else None, group=group, country=country, total=t, daily=day, listeners=li, dz=dz.get(q), songs=S["songs"], members={v for v, _ in p.get("P527", []) + p.get("P463", [])}))
# ---- similarity: shared listeners, corrected for overall popularity
ix = {a["mb"]: i for i, a in enumerate(arts) if a["mb"]}
raw = {}
for i, a in enumerate(arts):
    for m, n, s in (L(f"similar/{a['mb']}.json", []) if a["mb"] else []):
        j = ix.get(m)
        if j is not None and j != i: e = (min(i, j), max(i, j)); raw[e] = max(raw.get(e, 0), s)
pw = np.ones(len(arts))
for (i, j), s in raw.items(): pw[i] += s; pw[j] += s
sim = defaultdict(list)
for (i, j), s in raw.items():
    c = s / math.sqrt(pw[i] * pw[j]); g = len({t for t, _ in arts[i]["tags"].most_common(8)} & {t for t, _ in arts[j]["tags"].most_common(8)})
    c *= 1 + .25 * g; sim[i].append((c, j)); sim[j].append((c, i))
# ---- collaborations: the same track listed under two artists
tr = defaultdict(list)
for i, a in enumerate(arts):
    for t, n, s, d, f in a["songs"]: tr[t].append((i, n, s))
col = defaultdict(list)
for t, l in tr.items():
    ids = sorted({x[0] for x in l})
    if 1 < len(ids) <= 8:
        for x in range(len(ids)):
            for y in range(x + 1, len(ids)): col[ids[x], ids[y]].append((l[0][2] / 1e6, l[0][1]))
COL = []
for (i, j), l in col.items():
    if arts[i]["q"] and (arts[i]["q"] in arts[j]["members"] or arts[j]["q"] in arts[i]["members"]): pass
    l.sort(reverse=True); seen_t, names = set(), []
    for s, n in l:
        b = fold(re.split(r"[(\[]| - ", n)[0])
        if b not in seen_t: seen_t.add(b); names.append(n)
    COL.append([i, j, len(names), round(sum(s for s, _ in l), 1), names[:2]])
COL.sort(key=lambda c: -c[3])
# ---- keep artists with something to place them by
deg = Counter(); [deg.update((c[0], c[1])) for c in COL]
keep = [i for i in range(len(arts)) if (sim[i] or deg[i]) and (arts[i]["total"] or arts[i]["listeners"])]
new = {o: n for n, o in enumerate(keep)}
for i in keep:   # no genre tags anywhere: borrow the colour (not the tags) from the nearest artists
    if arts[i]["fam"] is None:
        c = Counter()
        for s, j in sorted(sim[i], reverse=True)[:15]: c.update({arts[j]["fam"]: s} if arts[j]["fam"] is not None else {})
        for x in COL:
            if i in x[:2]: j = x[0] + x[1] - i; c.update({arts[j]["fam"]: .02} if arts[j]["fam"] is not None else {})
        arts[i]["guess"] = c.most_common(1)[0][0] if c else 8
for i in keep: arts[i]["fam"] = arts[i].get("guess", arts[i]["fam"]) if arts[i]["fam"] is None else arts[i]["fam"]
# ---- layout: nearest-neighbour graph, then spread overlapping dots apart
E = {}
for i in keep:
    for c, j in sorted(sim[i], reverse=True)[:10]:
        if j in new: E[tuple(sorted((new[i], new[j])))] = c
for i, j, n, s, _ in COL:
    if i in new and j in new:
        e = (new[i], new[j]); lonely = len(sim[i]) < 3 or len(sim[j]) < 3
        if lonely: E[e] = max(E.get(e, 0), .03)
G = ig.Graph(n=len(keep), edges=list(E)); w = np.array(list(E.values())); G.es["weight"] = (w / w.mean()).clip(.05, 6).tolist()
comp = G.connected_components(); big = set(max(comp, key=len))
P = np.zeros((len(keep), 2)); sub = G.induced_subgraph(sorted(big)); order = sorted(big)
ig.set_random_number_generator(random)
lay = np.array(sub.layout_fruchterman_reingold(weights="weight", niter=1500, grid=False).coords) if len(order) < 6000 else np.array(sub.layout_drl(weights="weight").coords)
lay -= np.median(lay, 0); lay = (lay - lay.mean(0)) @ np.linalg.svd(lay - lay.mean(0), full_matrices=False)[2].T; lay /= np.percentile(np.hypot(*lay.T), 90)  # long side across
P[order] = lay
rest = [i for i in range(len(keep)) if i not in big]
for n, i in enumerate(rest): a = n * 2.399; P[i] = [math.cos(a) * 1.28, math.sin(a) * 1.28]
P = P * 420
h = np.hypot(*P.T); P *= np.where(h > 440, (440 + (h - 440) * .12) / np.maximum(h, 1), 1)[:, None]
rk = lambda a: 1.5 + 13 * math.sqrt((a["total"] or 0) / 146000)
R = np.array([rk(arts[i]) for i in keep]) + .9
for _ in range(160):
    D = P[:, None] - P[None]; d = np.sqrt((D ** 2).sum(2)) + 1e-6; o = np.clip(R[:, None] + R[None] - d, 0, None); np.fill_diagonal(o, 0)
    if o.max() < .3: break
    P += (D / d[..., None] * (o * .4)[..., None]).sum(1)
assert len({tuple(p) for p in P.round(1).tolist()}) > .9 * len(keep), "artists are piled on top of each other"
# ---- regions: communities, named after the style most typical of them
com = sub.community_leiden(objective_function="modularity", weights="weight", resolution=2.2, n_iterations=10)
allc = Counter(t for i in keep for t, _ in arts[i]["tags"].most_common(6)); REG, used = [], set()
nice = lambda t: {"r&b": "R&B", "contemporary r&b": "Contemporary R&B", "alternative r&b": "Alternative R&B", "edm": "EDM", "k-pop": "K-pop", "j-pop": "J-pop", "uk rap": "UK rap", "mpb": "MPB", "opm": "OPM"}.get(t, t[0].upper() + t[1:])
grp = [[order[x] for x in m] for m in com if len(m) >= 25]; opts = []
for g, ids in enumerate(grp):
    c = Counter(t for x in ids for t, _ in arts[keep[x]]["tags"].most_common(6)); tagged = sum(bool(arts[keep[x]]["tags"]) for x in ids) or 1
    opts += [((n / tagged) * math.log(1 + (n / tagged) / (allc[t] / len(keep))) * len(ids) ** .25, g, t) for t, n in c.items() if n >= 4]
done = set()
for s, g, t in sorted(opts, reverse=True):   # best fit first, each name used once
    if g in done or t in used: continue
    done.add(g); used.add(t); md = np.median(P[grp[g]], 0); REG.append(dict(name=nice(t), x=round(float(md[0]), 1), y=round(float(md[1]), 1), n=len(grp[g])))
REG.sort(key=lambda r: -r["n"])
gen = Counter(t for i in keep for t, _ in arts[i]["tags"].most_common(5)); GL = [t for t, n in gen.most_common() if n >= 4]; gi = {t: n for n, t in enumerate(GL)}
byq = {arts[i]["q"]: new[i] for i in keep if arts[i]["q"]}
mem = defaultdict(set)
for i in keep:
    for q in arts[i]["members"]:
        if q in byq and byq[q] != new[i]: mem[new[i]].add(byq[q]); mem[byq[q]].add(new[i])
best = np.percentile([max(c for c, _ in sim[i]) for i in keep if sim[i]], 75)
cols = ["name", "sp", "fam", "genres", "start", "end", "group", "country", "total", "daily", "listeners", "dz", "x", "y", "sim", "members"]; rows = []
for n, i in enumerate(keep):
    a = arts[i]; s = [(c, new[j]) for c, j in sorted(sim[i], reverse=True) if j in new][:14]
    # match %: shared listening between the two, where 90 is a typical strong pair on the whole map
    rows.append([a["name"], a["sp"], a["fam"], [gi[t] for t, _ in a["tags"].most_common(5) if t in gi][:5], a["start"], a["end"], a["group"], a["country"], round(a["total"], 1) if a["total"] else None, a["daily"], a["listeners"], a["dz"], round(float(P[n][0]), 1), round(float(P[n][1]), 1), [[j, min(99, round(90 * (c / best) ** .35))] for c, j in s], sorted(mem[n])])
import datetime; asof = datetime.date.fromtimestamp((C / "kworb_artists.html").stat().st_mtime).strftime("%B %d, %Y")
json.dump(dict(asof=asof, cols=cols, genres=[nice(t) for t in GL], regions=REG, artists=rows,
    collabs=[[new[c[0]], new[c[1]]] + c[2:] for c in COL if c[0] in new and c[1] in new and c[3] >= 1],
    about="Sources: streams and listeners from Kworb's Spotify counts. Similarity from ListenBrainz listening sessions. Genres, years, countries and members from MusicBrainz and Wikidata. Photos and previews from Deezer. Some start years are approximate, such as when a group formed."),
    (OUT / "data.json").open("w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
json.dump({arts[i]["sp"]: [[s[1], round(s[2] / 1e6, 1)] for s in arts[i]["songs"][:8]] for i in keep}, (OUT / "songs.json").open("w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("artists", len(keep), "of", len(arts), "collabs", len(COL), "components", len(comp), "rest", len(rest), "no start", sum(arts[i]["start"] is None for i in keep), "no tags", sum(not arts[i]["tags"] for i in keep), "no sim", sum(not sim[i] for i in keep))
print(Counter(FAMS[arts[i]["fam"]] for i in keep)); print([(r["name"], r["n"]) for r in REG])
