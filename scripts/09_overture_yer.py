"""09_overture_yer.py — Overture places parquet → düz CSV (veri/islenmis/overture_yer.csv)

İndirme (bir kez, sürüm sabit):
  overturemaps download --bbox=29.333,40.752,29.753,41.044 -f geoparquet -t place -r 2026-11-18.0 \
      -o veri/ham/overture/yerler_2026-11-18.parquet
Sonra: python -I scripts/09_overture_yer.py  →  psql ... -f sql/10_varis_noktalari.sql
"""
import csv
from pathlib import Path

import pyarrow.parquet as pq
from shapely import wkb

KOK = Path(__file__).resolve().parent.parent
GIRDI = KOK / "veri/ham/overture/yerler_2026-11-18.parquet"
CIKTI = KOK / "veri/islenmis/overture_yer.csv"

t = pq.read_table(GIRDI, columns=["id", "geometry", "confidence", "names", "basic_category", "taxonomy",
                                  "operating_status", "sources"])
CIKTI.parent.mkdir(parents=True, exist_ok=True)
with open(CIKTI, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["id", "ad", "temel_kategori", "ust_kategori", "alt_kategori", "guven", "durum", "kaynak", "lon", "lat"])
    for r in t.to_pylist():
        g = wkb.loads(r["geometry"])
        tx = r["taxonomy"] or {}
        hier = tx.get("hierarchy") or []
        kaynak = ",".join(sorted({s["dataset"] for s in (r["sources"] or []) if s.get("dataset") != "Overture"}))
        w.writerow([r["id"], (r["names"] or {}).get("primary"), r["basic_category"],
                    hier[0] if hier else None, hier[1] if len(hier) > 1 else None,
                    round(r["confidence"], 3) if r["confidence"] is not None else None,
                    r["operating_status"], kaynak, round(g.x, 7), round(g.y, 7)])
print("yazıldı:", CIKTI, t.num_rows)
