"""Find MusicBrainz ids (and through them Wikidata items) for artists whose Spotify id Wikidata lacks."""
from fetch import *
def lookup(c):
    time.sleep(1.2)
    u = "https://musicbrainz.org/ws/2/url?fmt=json&inc=artist-rels&" + "&".join("resource=https://open.spotify.com/artist/" + i for i in c)
    try: d = json.loads(get(u))
    except Exception as e:
        if "404" in str(e): return []
        raise
    d = d.get("urls", [d])
    return [{"sp": x["resource"][-22:], "mb": r["artist"]["id"], "name": r["artist"]["name"]} for x in d for r in x.get("relations", []) if "artist" in r]
if __name__ == "__main__":
    K = cached("kworb.json", dict); W = cached("wd_ids.json", list); have = {w["sp"] for w in W}
    M = many([k for k in K if k not in have], 50, lookup, "mb_ids")
    print("musicbrainz", len({m["sp"] for m in M}))
    X = many(sorted({m["mb"] for m in M}), 250, lambda c: sparql("SELECT ?mb ?a ?links WHERE{VALUES ?mb {%s} ?a wdt:P434 ?mb; wikibase:sitelinks ?links}" % " ".join(f'"{x}"' for x in c)), "wd_from_mb")
    print("wikidata via mb", len({x["mb"] for x in X}))
