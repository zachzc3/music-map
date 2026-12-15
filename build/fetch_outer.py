"""Widen the map past the biggest streamers: artists you have (private list) and the ones their fans also play."""
from fetch import *
import math, unicodedata
from collections import Counter, defaultdict
import sys
fold = lambda s: re.sub(r"[^\w]+", "", re.sub(r"^the ", "", "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower().replace("&", "and"))).replace("_", "")
def library(path):
    import openpyxl
    c = Counter(); rows = openpyxl.load_workbook(path, read_only=True, data_only=True)["All Songs"].iter_rows(min_row=2, max_col=2, values_only=True)
    for s, a in rows:
        if not a: continue
        c[a] += 1
        parts = re.split(r",| & | x ", a)
        if len(parts) > 1:
            for p in parts: c[p.strip()] += 1
    return c
if __name__ == "__main__":
    LIB = {}
    for n, k in library(sys.argv[1]).items(): LIB[fold(n)] = LIB.get(fold(n), 0) + k
    K = cached("kworb.json", dict); W = cached("wd_ids.json", list) + cached("mb_ids.json", list)
    known = {w["mb"] for w in W if "mb" in w}; spn = {w["mb"]: K[w["sp"]]["name"] for w in W if "mb" in w and w["sp"] in K}
    have = {fold(k["name"]) for k in K.values()}
    score, name, seen_n = Counter(), {}, Counter()
    for m in known:
        p = C / "similar" / f"{m}.json"
        if not p.exists(): continue
        d = json.loads(p.read_text(encoding="utf-8")); tot = sum(x[2] for x in d) or 1; w = math.sqrt(LIB.get(fold(spn.get(m, "")), 0))
        for b, n, s in d:
            if not n or b in known or fold(n) in have: continue
            name[b] = n; score[b] += (w + .15) * s / tot * 10; seen_n[b] += 1
    mine = [b for b in name if fold(name[b]) in LIB]
    for b in mine: score[b] += 1000
    pick = [b for b, _ in score.most_common(1500)]
    print("library names not in top lists but found:", len(mine), "picked", len(pick))
    V = lambda c, p="": " ".join(p + (x if p else f'"{x}"') for x in c)
    I = many(pick, 250, lambda c: sparql("SELECT ?mb ?a ?sp ?links WHERE{VALUES ?mb {%s} ?a wdt:P434 ?mb; wdt:P1902 ?sp; wikibase:sitelinks ?links}" % V(c)), "outer_ids")
    Q = sorted({i["a"] for i in I} | {x["a"] for x in cached("wd_from_mb.json", list)})
    cached("wd_from_mb2.json", list)
    many(Q, 200, lambda c: sparql(f"""SELECT ?a ?p ?v ?vLabel WHERE{{VALUES ?a {{{V(c,'wd:')}}} VALUES ?p {{wdt:P136 wdt:P31 wdt:P495 wdt:P27 wdt:P527 wdt:P463}} ?a ?p ?v. SERVICE wikibase:label{{bd:serviceParam wikibase:language "en,mul"}}}}"""), "wd_props2")
    many(Q, 300, lambda c: sparql(f"""SELECT ?a ?p ?v WHERE{{VALUES ?a {{{V(c,'wd:')}}} VALUES ?p {{wdt:P569 wdt:P570 wdt:P571 wdt:P576 wdt:P2031 wdt:P2032}} ?a ?p ?v}}"""), "wd_dates2")
    many(Q, 150, lambda c: sparql(f"""SELECT ?a (MIN(YEAR(?d)) AS ?y) WHERE{{VALUES ?a {{{V(c,'wd:')}}} ?s wdt:P175 ?a; wdt:P577 ?d}} GROUP BY ?a"""), "wd_first2")
    many(Q, 300, lambda c: sparql("SELECT ?a ?v WHERE{VALUES ?a {%s} ?a wdt:P2722 ?v}" % V(c, "wd:")), "wd_deezer2")
    mb = sorted({i["mb"] for i in I})
    many(mb, 50, lambda c: [{k: x.get(k) for k in ("artist_mbid", "name", "area", "begin_year", "end_year", "type", "gender")} | {"tags": [[t["tag"], t["count"]] for t in (x.get("tag") or {}).get("artist", [])]}
        for x in json.loads(get("https://api.listenbrainz.org/1/metadata/artist/?inc=tag%20artist&artist_mbids=" + ",".join(c), js=True))], "lb_meta2")
    def one(i):
        m, sp = i["mb"], i["sp"]
        p = C / "similar" / f"{m}.json"
        try:
            if not p.exists():
                d = json.loads(get("https://labs.api.listenbrainz.org/similar-artists/json?artist_mbids=" + m + "&algorithm=session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30", js=True))
                p.write_text(json.dumps([[x["artist_mbid"], x["name"], x["score"]] for x in d], ensure_ascii=False), encoding="utf-8")
            p = C / "songs" / f"{sp}.json"
            if not p.exists(): p.write_text(json.dumps(songs_page(sp), ensure_ascii=False), encoding="utf-8")
        except Exception as e: print("failed", m, sp, e, flush=True)
    with ThreadPoolExecutor(3) as ex: list(ex.map(one, I))
    (C / "outer_kworb.json").write_text(json.dumps({i["sp"]: {"name": name[i["mb"]]} for i in I if (C / "songs" / f"{i['sp']}.json").exists()}, ensure_ascii=False), encoding="utf-8")
    print("DONE outer")
