"""Download the open data behind the map into cache/. Safe to re-run: finished downloads are skipped."""
import json, re, time, html, sys
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from concurrent.futures import ThreadPoolExecutor

C = Path(__file__).resolve().parent / "cache"; C.mkdir(exist_ok=True)
UA = {"User-Agent": "Mozilla/5.0 (compatible; music-map-builder/1.0)"}

def get(url, data=None, headers=None, tries=5, js=False):
    for n in range(tries):
        try:
            with urlopen(Request(url, data=data, headers={**UA, **(headers or {})}), timeout=90) as r:
                t = r.read().decode("utf-8")
                if js: json.loads(t)  # an empty or broken reply counts as a failure and is retried
                return t
        except Exception as e:
            err = e; time.sleep(3 * (n + 1))
    raise err

def sparql(q):
    out = json.loads(get("https://query.wikidata.org/sparql", urlencode({"query": q}).encode(),
                         {"Accept": "application/sparql-results+json"}))
    return [{k: v["value"].replace("http://www.wikidata.org/entity/", "") for k, v in b.items()} for b in out["results"]["bindings"]]

def cached(name, fn):
    p = C / name
    if p.exists(): return json.loads(p.read_text(encoding="utf-8"))
    d = fn(); p.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8"); return d

def kworb():
    out = {}
    for f, key in (("artists", "total"), ("listeners", "listeners")):
        p = C / f"kworb_{f}.html"
        if not p.exists(): p.write_text(get(f"https://kworb.net/spotify/{f}.html"), encoding="utf-8")
        for m in re.finditer(r'<a href="(?:/spotify/)?artist/(\w{22})[^"]*">(.*?)</a>.*?</td>(.*?)</tr>', p.read_text(encoding="utf-8"), re.S):
            nums = [x.replace(",", "") for x in re.findall(r"<td[^>]*>(.*?)</td>", m[3], re.S)]
            out.setdefault(m[1], {"name": html.unescape(m[2])})[key] = nums
    return out

def parse_songs(t):
    rows = re.findall(r'<div>(\*? ?)<a href="https://open.spotify.com/track/(\w{22})"[^>]*>(.*?)</a>.*?</td><td>([\d,]*)</td><td>([\d,]*)', t)
    tot = re.search(r'Streams</td><td>([\d,]+)', t)
    return {"total": int(tot[1].replace(",", "")) if tot else None,
            "songs": [[a, html.unescape(b), int(n.replace(",", "") or 0), int(d.replace(",", "") or 0), int("*" in s)] for s, a, b, n, d in rows]}

def songs_page(i): return parse_songs(get(f"https://kworb.net/spotify/artist/{i}_songs.html", tries=2))

def chunks(l, n): return [l[i:i + n] for i in range(0, len(l), n)]

def many(items, n, fn, name):
    def run():
        out = []
        for i, c in enumerate(chunks(items, n)):
            out += fn(c); print(name, i, len(out), flush=True); time.sleep(.5)
        return out
    return cached(name + ".json", run)

if __name__ == "__main__":
    K = cached("kworb.json", kworb); print("kworb", len(K))
    V = lambda c, p="": " ".join(p + (x if p else f'"{x}"') for x in c)
    W = many(sorted(K), 250, lambda c: sparql(f"""SELECT ?sp ?a ?aLabel ?mb ?links WHERE{{VALUES ?sp {{{V(c)}}} ?a wdt:P1902 ?sp; wikibase:sitelinks ?links. OPTIONAL{{?a wdt:P434 ?mb}}
      SERVICE wikibase:label{{bd:serviceParam wikibase:language "en,mul"}}}}"""), "wd_ids")
    Q = sorted({w["a"] for w in W}); print("wikidata artists", len(Q))
    many(Q, 200, lambda c: sparql(f"""SELECT ?a ?p ?v ?vLabel WHERE{{VALUES ?a {{{V(c,'wd:')}}} VALUES ?p {{wdt:P136 wdt:P31 wdt:P495 wdt:P27 wdt:P527 wdt:P463 wdt:P740 wdt:P19}} ?a ?p ?v.
      SERVICE wikibase:label{{bd:serviceParam wikibase:language "en,mul"}}}}"""), "wd_props")
    many(Q, 300, lambda c: sparql(f"""SELECT ?a ?p ?v WHERE{{VALUES ?a {{{V(c,'wd:')}}} VALUES ?p {{wdt:P569 wdt:P570 wdt:P571 wdt:P576 wdt:P2031 wdt:P2032}} ?a ?p ?v}}"""), "wd_dates")
    many(Q, 150, lambda c: sparql(f"""SELECT ?a (MIN(YEAR(?d)) AS ?y) WHERE{{VALUES ?a {{{V(c,'wd:')}}} ?s wdt:P175 ?a; wdt:P577 ?d}} GROUP BY ?a"""), "wd_first")
    extra = cached("mb_ids.json", list)  # from fetch_mb.py
    mb = sorted({w["mb"] for w in W + extra if "mb" in w}); print("mbids", len(mb))
    many(mb, 50, lambda c: [{k: x.get(k) for k in ("artist_mbid", "name", "area", "begin_year", "end_year", "type", "gender")} | {"tags": [[t["tag"], t["count"]] for t in (x.get("tag") or {}).get("artist", [])], "rels": x.get("rels")}
        for x in json.loads(get("https://api.listenbrainz.org/1/metadata/artist/?inc=tag%20artist&artist_mbids=" + ",".join(c), js=True))], "lb_meta")
    S = C / "similar"; S.mkdir(exist_ok=True)
    def sim(m):
        p = S / f"{m}.json"
        if p.exists(): return
        d = json.loads(get("https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=" + m +
            "&algorithm=session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30", js=True))
        p.write_text(json.dumps([[x["artist_mbid"], x["name"], x["score"]] for x in d], ensure_ascii=False), encoding="utf-8")
    def safe(m):
        try: sim(m)
        except Exception as e: print("similar failed", m, e, flush=True)
    P = C / "songs"; P.mkdir(exist_ok=True)
    def songs(i):
        p = P / f"{i}.json"
        if p.exists(): return
        try: t = get(f"https://kworb.net/spotify/artist/{i}_songs.html", tries=3)
        except Exception as e: print("songs failed", i, e, flush=True); return
        p.write_text(json.dumps(parse_songs(t), ensure_ascii=False), encoding="utf-8")
        time.sleep(.3)
    with ThreadPoolExecutor(6) as ex:
        f = [ex.submit(lambda l: [safe(m) for m in l], mb[k::3]) for k in range(3)] + [ex.submit(lambda l: [songs(i) for i in l], list(K)[k::3]) for k in range(3)]
        [x.result() for x in f]
    print("DONE similar", len(list(S.iterdir())))
