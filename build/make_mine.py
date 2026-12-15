"""Private: mark the artists in your own library. Writes mine.json (not committed)."""
import json, sys, re
from fetch_outer import library, fold, C
D = json.loads((C.parent.parent / "data.json").read_text(encoding="utf-8")); ix = {}
for r in sorted(D["artists"], key=lambda r: r[8] or 0): ix[fold(r[0])] = r[1]
lib = library(sys.argv[1]); out, miss = {}, {}
for n, k in lib.items():
    s = ix.get(fold(n))
    if s: out[s] = out.get(s, 0) + k
    elif not re.search(r",| & ", n): miss[n] = k
(C.parent.parent / "mine.json").write_text(json.dumps(out), encoding="utf-8")
print("marked", len(out), "not on map", len(miss), sorted(miss.items(), key=lambda x: -x[1])[:60])
