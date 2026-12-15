"""Deezer artist ids from Wikidata (used for live photos, top songs and 30-second previews)."""
from fetch import *
if __name__ == "__main__":
    W = cached("wd_ids.json", list); Q = sorted({w["a"] for w in W})
    D = many(Q, 300, lambda c: sparql("SELECT ?a ?v WHERE{VALUES ?a {%s} ?a wdt:P2722 ?v}" % " ".join("wd:" + x for x in c)), "wd_deezer")
    print(len({d["a"] for d in D}), "of", len(Q))
