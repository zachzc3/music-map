"""Lay out the Collabs page: artists near the people they make songs with. Adds cx, cy and cregions to data.json. Run after build.py."""
import json, math, random
from collections import Counter, defaultdict
from pathlib import Path
import igraph as ig, numpy as np
F = Path(__file__).resolve().parent.parent / "data.json"; D = json.loads(F.read_text(encoding="utf-8"))
random.seed(7); np.random.seed(7); ig.set_random_number_generator(random)
if "cx" in D["cols"]: D["artists"] = [r[:-2] for r in D["artists"]]; D["cols"] = D["cols"][:-2]   # run again on the same file
A = [dict(zip(D["cols"], r)) for r in D["artists"]]
adj = defaultdict(list)
for i, j, n, *_ in D["collabs"]: adj[i].append((j, n)); adj[j].append((i, n))
# ---- each artist's closest partners: songs together, corrected for how much both collaborate overall
tot = {i: sum(math.sqrt(n) for _, n in l) for i, l in adj.items()}; E = {}
for i, l in adj.items():
    for c, j in sorted(((math.sqrt(n) / math.sqrt(tot[i] * tot[j]), j) for j, n in l), reverse=True)[:8]: E[min(i, j), max(i, j)] = c
ids = sorted(adj); at = {i: n for n, i in enumerate(ids)}
w = np.array(list(E.values())); G = ig.Graph(n=len(ids), edges=[(at[i], at[j]) for i, j in E]); G.es["weight"] = (w / w.mean()).clip(.1, 5).tolist()
comps = sorted(G.connected_components(), key=len, reverse=True); order = comps[0]; sub = G.induced_subgraph(order)
lay = np.array(sub.layout_fruchterman_reingold(weights="weight", niter=1000, grid=False).coords)
lay -= np.median(lay, 0); lay = (lay - lay.mean(0)) @ np.linalg.svd(lay - lay.mean(0), full_matrices=False)[2].T; lay /= np.percentile(np.hypot(*lay.T), 90)   # long side across
P = np.zeros((len(ids), 2)); h = np.hypot(*lay.T); even = np.sqrt((h.argsort().argsort() + 1) / len(h))   # open up the crowded middle: halfway to an evenly filled circle
P[order] = lay / np.maximum(h, 1e-6)[:, None] * (.35 * np.minimum(h, 1.3) + .65 * even)[:, None] * [660, 470]
edge = np.array([700, 510])
for k, c in enumerate(comps[1:]):   # the few circles that never touch the main web go around the outside
    t = k / (len(comps) - 1) * math.tau
    for m, x in enumerate(c): u = m / len(c) * math.tau; P[x] = [math.cos(t) * edge[0] + 5 * math.cos(u), math.sin(t) * edge[1] + 5 * math.sin(u)]
R = np.array([2.4 + 13 * math.sqrt((A[i]["total"] or 0) / 146000) for i in ids])
for _ in range(60):   # spread overlapping dots apart
    d2 = P[:, None] - P[None]; d = np.sqrt((d2 ** 2).sum(2)) + 1e-6; o = np.clip(R[:, None] + R[None] - d, 0, None); np.fill_diagonal(o, 0)
    if o.max() < .3: break
    P += (d2 / d[..., None] * (o * .4)[..., None]).sum(1)
# ---- region names: groups who work together, named after the style most typical of them
com = sub.community_leiden(objective_function="modularity", weights="weight", resolution=1.6, n_iterations=10)
grp = [[order[x] for x in m] for m in com if len(m) >= 30]; allc = Counter(g for i in ids for g in A[i]["genres"]); opts = []
for g, m in enumerate(grp):
    c = Counter(t for x in m for t in A[ids[x]]["genres"]); tagged = sum(bool(A[ids[x]]["genres"]) for x in m) or 1
    opts += [((n / tagged) * math.log(1 + (n / tagged) / (allc[t] / len(ids))) * len(m) ** .25, g, t) for t, n in c.items() if n >= 4]
REG, done, used = [], set(), set()
for s, g, t in sorted(opts, reverse=True):
    if g in done or t in used: continue
    done.add(g); used.add(t); Q = P[grp[g]]; md = np.median(Q, 0)
    if np.median(np.hypot(*(Q - md).T)) > 150: print("too spread out to label:", D["genres"][t], len(Q)); continue
    where = Counter(A[ids[x]]["country"] for x in grp[g] if A[ids[x]]["country"]); land, n = where.most_common(1)[0]
    share = sum(A[i]["country"] == land for i in ids if t in A[i]["genres"]) / allc[t]   # one country's scene under a worldwide style: use the country
    REG.append(dict(name=land if n > .7 * where.total() and share < .3 and land not in ("United States", "United Kingdom") else D["genres"][t], x=round(float(md[0]), 1), y=round(float(md[1]), 1), n=len(grp[g])))
D["cregions"] = sorted(REG, key=lambda r: -r["n"]); D["cols"] += ["cx", "cy"]
for i, r in enumerate(D["artists"]): r += [round(float(v), 1) for v in P[at[i]]] if i in at else [None, None]
F.write_text(json.dumps(D, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
L = [np.hypot(*(P[at[i]] - P[at[j]])) for i, j, *_ in D["collabs"]]; q = np.random.permutation(len(ids))
print("artists", len(ids), "separate circles", len(comps) - 1, "median distance: partners", round(float(np.median(L))), "any two", round(float(np.median(np.hypot(*(P - P[q]).T))))); print([(r["name"], r["n"]) for r in D["cregions"]])
