"""Build world.json: country outlines, label points, regions, and tidied place names. Also checks waves.json.
Usage: world.py <ne_50m_admin_0_countries.geojson>  (Natural Earth, public domain)"""
import json, math, re, sys, unicodedata
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent
D = json.load((OUT / "data.json").open(encoding="utf-8")); A = [dict(zip(D["cols"], r)) for r in D["artists"]]
REGIONS = {
    "North America": "United States|Canada",
    "UK and Ireland": "United Kingdom|Ireland",
    "Nordic countries": "Sweden|Norway|Denmark|Finland|Iceland",
    "Europe": "Germany|France|Italy|Spain|Netherlands|Poland|Belgium|Austria|Russia|Romania|Greece|Moldova|Bosnia and Herzegovina|Ukraine|Switzerland|Kosovo|Lithuania|Portugal|Czech Republic|Serbia|Belarus|Croatia|Hungary",
    "Latin America and Caribbean": "Brazil|Mexico|Puerto Rico|Argentina|Colombia|Dominican Republic|Chile|Venezuela|Panama|Cuba|Uruguay|Guatemala|Ecuador|Nicaragua|Jamaica",
    "Africa": "Nigeria|South Africa|Algeria|Egypt|Morocco|Democratic Republic of the Congo|Ghana",
    "Middle East and Central Asia": "Turkey|Israel|Armenia|Kazakhstan",
    "South Asia": "India|Pakistan",
    "East Asia": "South Korea|Japan|China|Taiwan",
    "Southeast Asia": "Indonesia|Philippines|Singapore",
    "Australia and New Zealand": "Australia|New Zealand",
}
# the sources sometimes give a city, state or old empire instead of a country
ALIAS = {
    "United States": "Houston|Anaheim|Phoenix|Salinas|California|Orange County|Colorado Springs|Edinburg|Abilene|Albuquerque|Queens|Cincinnati|Nashville",
    "India": "Punjab|Tamil Nadu|Mumbai|Kerala|Gujarat|Rajasthan|Thiruvananthapuram|Haryana|Uttarakhand|Delhi|Pune",
    "Mexico": "Los Mochis|Nuevo León|Tepic|Tijuana|Zacatecas|Monterrey|Matamoros|Sinaloa|Mazatlan|Ciudad de México",
    "Brazil": "Barra Bonita|São Paulo|Cabreúva|Belford Roxo|Rio de Janeiro|Goiânia|Belo Horizonte",
    "United Kingdom": "Northern Ireland|Leeds|Essex", "Canada": "Toronto", "Spain": "Sevilla", "Chile": "Santiago", "Venezuela": "Valencia",
    "Poland": "Kłobuck", "Russia": "Russian Empire", "Argentina": "Buenos Aires", "Guatemala": "San Marcos", "Pakistan": "Lahore", "Colombia": "Santa Marta",
    "Czech Republic": "Kingdom of Bohemia", "Hungary": "Austria–Hungary", "": "[Worldwide]",
}
alias = {p: c for c, l in ALIAS.items() for p in l.split("|")}
NE = {"United States of America": "United States", "Czechia": "Czech Republic", "Republic of Serbia": "Serbia"}
W = 1000
def proj(lon, lat):  # Natural Earth projection
    p = math.radians(lat); l = math.radians(lon); p2 = p * p; p4 = p2 * p2
    return l * (.8707 - .131979 * p2 + p4 * (-.013791 + p4 * (.003971 * p2 - .001529 * p4))), p * (1.007226 + p2 * (.015085 + p4 * (-.044475 + .028874 * p2 - .005916 * p4)))
K = W / (2 * proj(180, 0)[0]); TOP = proj(0, 78)[1]
def xy(lon, lat): x, y = proj(lon, lat); return W / 2 + x * K, (TOP - y) * K
def simplify(p, tol):
    keep = {0, len(p) - 1}; stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop(); (x0, y0), (x1, y1) = p[a], p[b]; L = math.hypot(x1 - x0, y1 - y0); best, bi = tol, None
        for i in range(a + 1, b):
            d = abs((x1 - x0) * (y0 - p[i][1]) - (x0 - p[i][0]) * (y1 - y0)) / L if L else math.hypot(p[i][0] - x0, p[i][1] - y0)
            if d > best: best, bi = d, i
        if bi: keep.add(bi); stack += [(a, bi), (bi, b)]
    return [p[i] for i in sorted(keep)]
shapes = []; at = {}
for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]:
    q = f["properties"]; n = NE.get(q["ADMIN"], q["ADMIN"])
    if n == "Antarctica": continue
    at[n] = [round(v, 1) for v in xy(q["LABEL_X"], q["LABEL_Y"])]; g = f["geometry"]; d = ""
    for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
        p = [xy(*c[:2]) for c in poly[0]]; w = max(x for x, _ in p) - min(x for x, _ in p); h = max(y for _, y in p) - min(y for _, y in p)
        if max(w, h) < 1.2: continue
        p = simplify(p, .25)
        if len(p) > 3: d += "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in p[:-1]) + "Z"
    if d: shapes.append([n, d])
region = {c: r for r, l in REGIONS.items() for c in l.split("|")}
waves = json.load((OUT / "waves.json").open(encoding="utf-8")); bad = []
used = {alias.get(a["country"], a["country"]) for a in A} - {"", None}
bad += [f"no region: {c}" for c in used - set(region)] + [f"no point: {c}" for c in used - set(at)]
def fold(s): s = "".join(c for c in unicodedata.normalize("NFD", s) if not "̀" <= c <= "ͯ").lower().replace("&", "and"); return re.sub(r"[\W_]+", "", re.sub(r"^the ", "", s))
names = {}
for a in sorted(A, key=lambda a: a["total"] or 0): names[fold(a["name"])] = names[fold(a["name"]) + "@" + (a["country"] or "")] = a
for w in waves:
    bad += [f"{w['name']}: no point for {c}" for c in w["from"] + w["to"] if c not in at] + ([f"{w['name']}: region {w['region']}"] if w["region"] not in REGIONS else [])
    for n in w["artists"]:
        k, _, c = n.partition("@"); a = names.get(fold(k) + (c and "@" + c))  # "Name@Country" when two artists share a name
        if not a: bad.append(f"{w['name']}: {n} is not on the map")
        elif "-v" in sys.argv: print(w["name"], "|", a["name"], alias.get(a["country"], a["country"]), a["start"])
if bad: sys.exit("\n".join(bad))
need = used | {c for w in waves for c in w["from"] + w["to"]}
json.dump(dict(w=W, h=round(xy(0, -56)[1]), regions=list(REGIONS), region=region, alias=alias, at={c: at[c] for c in sorted(need)}, shapes=shapes), (OUT / "world.json").open("w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("countries", len(shapes), "waves", len(waves), "bytes", (OUT / "world.json").stat().st_size)
