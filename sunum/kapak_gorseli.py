"""Kapak görseli: her konut yapısı bir nokta, renk = metroya bağlantı türü (koyu zemin).
Çalıştır: python -I sunum/kapak_gorseli.py   →  sunum/gorsel/kapak.png
Veri: analiz.yapi_metro_baglanti (72.662 konut adayı yapı), nufus.ilce, analiz.metro_koridor.eksen, ulasim.metro_istasyon.
"""
import json
import os
import subprocess
from PIL import Image, ImageDraw

KOK = os.path.dirname(os.path.abspath(__file__))
CIKTI = os.path.join(KOK, "gorsel", "kapak.png")
W, H, SS = 3200, 1800, 3          # çıktı boyutu ve yumuşatma için üst örnekleme
ZEMIN, KARA, SINIR = (27, 36, 48), (34, 45, 59), (58, 72, 90)
# pafta 05 ile aynı anlam: mavi = bağlı (koyu: yürüme, açık: otobüs), kırmızı = zayıf
RENK = {"yurume": (77, 150, 235), "otobus": (168, 205, 245), "zayif": (240, 92, 76)}


def sorgu(sql):
    env = dict(os.environ, PGCLIENTENCODING="UTF8")
    r = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-w", "-d", "cbs_metro", "-At", "-c", sql],
                       capture_output=True, text=True, encoding="utf-8", env=env, check=True)
    return [s for s in r.stdout.splitlines() if s]


yapi = [s.split("|") for s in sorgu(
    "SELECT round(ST_X(geom)), round(ST_Y(geom)), CASE WHEN baglanti LIKE '1%' THEN 'yurume' "
    "WHEN baglanti LIKE '2%' OR baglanti LIKE '3%' THEN 'otobus' ELSE 'zayif' END, nufus "
    "FROM analiz.yapi_metro_baglanti")]
ilce = [json.loads(s) for s in sorgu("SELECT ST_AsGeoJSON(ST_SimplifyPreserveTopology(geom, 15), 0) FROM nufus.ilce")]
eksen = json.loads(sorgu("SELECT ST_AsGeoJSON(ST_Simplify(eksen, 5), 0) FROM analiz.metro_koridor")[0])
ist = [tuple(map(float, s.split("|"))) for s in sorgu("SELECT ST_X(geom), ST_Y(geom) FROM ulasim.metro_istasyon ORDER BY sira")]

# Kapsam: metro ekseninin çevresi (3 km pay) — kırsal kuzey dışarıda kalır, koridor öne çıkar
x0, y0, x1, y1 = map(float, sorgu("SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e) FROM "
                                  "(SELECT ST_Expand(ST_Envelope(eksen), 3000) e FROM analiz.metro_koridor) k")[0].split("|"))
# Harita sağda, başlık solda: yüksekliği hafifçe taşar (kenardan kesilir), sağa yaslanır
olcek = (H * 1.04) / (y1 - y0)
ox = W * SS - ((x1 - x0) * olcek * SS) + W * SS * 0.02
oy = -H * SS * 0.02


def px(x, y):
    return (ox + (x - x0) * olcek * SS, oy + (y1 - y) * olcek * SS)


img = Image.new("RGB", (W * SS, H * SS), ZEMIN)
d = ImageDraw.Draw(img)
for g in ilce:
    poligonlar = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    for p in poligonlar:
        d.polygon([px(*c) for c in p[0]], fill=KARA, outline=SINIR, width=2 * SS)
r0 = 2.0 * SS
for sinif in ("otobus", "yurume", "zayif"):       # zayıf bağlantı en üstte görünsün
    for x, y, s, n in yapi:
        if s != sinif:
            continue
        cx, cy = px(float(x), float(y))
        r = r0 * (1.35 if float(n) > 40 else 1.0)
        if -9 < cx < W * SS + 9 and -9 < cy < H * SS + 9:
            d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=RENK[s])
cizgiler = eksen["coordinates"] if eksen["type"] == "MultiLineString" else [eksen["coordinates"]]
for c in cizgiler:
    d.line([px(*k) for k in c], fill=(245, 245, 240), width=7 * SS, joint="curve")
for x, y in ist:
    cx, cy = px(x, y)
    r = 9 * SS
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=ZEMIN, outline=(245, 245, 240), width=4 * SS)
img = img.resize((W, H), Image.LANCZOS)
img.save(CIKTI, optimize=True)
say = {k: sum(1 for r in yapi if r[2] == k) for k in RENK}
print("yazıldı:", CIKTI, say)
