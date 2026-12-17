-- 15_webgis_izgara.sql — WebGIS "noktayı sorgula" aracı için 100 m'lik sorgu ızgarası.
-- Her hücre: istasyona AĞ ÜZERİNDEN yürüme süresi (30 dk'ya kadar; analizlerdeki 15 dk eşiği araçta gösterilir)
--            + hücredeki konut binalarının metroya en iyi bağlantısı (analiz.yapi_metro_baglanti).
-- Izgara derece cinsinden (0,0012° boylam × 0,0009° enlem ≈ 101 × 100 m) kurulur: tarayıcı koordinat
-- dönüşümü yapmadan, tıklanan noktanın hücresini doğrudan bulur.
-- Çalıştırma: PGCLIENTENCODING=UTF8 psql -h localhost -U postgres -w -d cbs_metro -f sql/15_webgis_izgara.sql
\encoding UTF8
\timing on

-- 1) Düğümlerin en yakın istasyona yürüme süresi (sql/05 ile aynı yöntem, eşik 1800 sn)
DROP TABLE IF EXISTS tmp_dd30;
CREATE TEMP TABLE tmp_dd30 AS
SELECT DISTINCT ON (dd.node) dd.node AS dugum_id, b.istasyon_sira, dd.agg_cost + b.ofset_sn AS sure_sn
FROM analiz.istasyon_baslangic b
CROSS JOIN LATERAL pgr_drivingDistance(
    'SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar WHERE ana_ag',
    b.dugum_id, 1800 - b.ofset_sn, false) dd
ORDER BY dd.node, dd.agg_cost + b.ofset_sn;
ALTER TABLE tmp_dd30 ADD COLUMN geom geometry(Point, 5254);
UPDATE tmp_dd30 t SET geom = d.geom FROM ulasim.yaya_dugum d WHERE d.id = t.dugum_id;
CREATE INDEX ON tmp_dd30 USING gist (geom);
ANALYZE tmp_dd30;

-- 2) Derece ızgarası (ulaşılan düğümlerin kapsamı + 200 m)
DROP TABLE IF EXISTS analiz.webgis_izgara;
CREATE TABLE analiz.webgis_izgara AS
WITH k AS (SELECT ST_Transform(ST_SetSRID(ST_Extent(geom)::geometry, 5254), 4326) g FROM tmp_dd30),
s AS (SELECT floor(ST_XMin(g) / 0.0012)::int i0, ceil(ST_XMax(g) / 0.0012)::int i1,
             floor(ST_YMin(g) / 0.0009)::int j0, ceil(ST_YMax(g) / 0.0009)::int j1 FROM k),
h AS (SELECT i, j, ST_Transform(ST_SetSRID(ST_MakePoint((i + 0.5) * 0.0012, (j + 0.5) * 0.0009), 4326), 5254) AS merkez
      FROM s, generate_series(s.i0, s.i1) i, generate_series(s.j0, s.j1) j)
SELECT h.i, h.j, n.istasyon_sira,
       round((n.sure_sn + n.uzaklik / 1.25) / 60)::int AS yurume_dk,   -- hücre merkezinden düğüme kuş uçuşu yaklaşım
       h.merkez
FROM h
CROSS JOIN LATERAL (SELECT t.istasyon_sira, t.sure_sn, t.geom <-> h.merkez AS uzaklik
                    FROM tmp_dd30 t ORDER BY t.geom <-> h.merkez LIMIT 1) n
WHERE n.uzaklik <= 150 AND n.sure_sn + n.uzaklik / 1.25 <= 1800;

-- 3) Hücredeki konut binalarının metroya en iyi bağlantısı
ALTER TABLE analiz.webgis_izgara ADD COLUMN baglanti smallint, ADD COLUMN sabah_sefer int, ADD COLUMN nufus int;
WITH y AS (
  SELECT floor(ST_X(ST_Transform(b.geom, 4326)) / 0.0012)::int i, floor(ST_Y(ST_Transform(b.geom, 4326)) / 0.0009)::int j,
         left(b.baglanti, 1)::smallint s, b.sabah_sefer, b.nufus
  FROM analiz.yapi_metro_baglanti b WHERE b.nufus > 0)
UPDATE analiz.webgis_izgara z SET baglanti = a.s, sabah_sefer = a.sefer, nufus = a.nufus
FROM (SELECT i, j, min(s) s, max(sabah_sefer)::int sefer, round(sum(nufus))::int nufus FROM y GROUP BY i, j) a
WHERE a.i = z.i AND a.j = z.j;

SELECT count(*) hucre, count(baglanti) binali, max(yurume_dk), sum(nufus) FROM analiz.webgis_izgara;

-- 4) Dışa aktarım: [i, j, dk, istasyon, bağlantı|null, sabah_sefer|null]
\pset format unaligned
\pset tuples_only on
\o webgis/veri/izgara.js
SELECT 'VERI.izgara = {"di":0.0012,"dj":0.0009,"h":' ||
       json_agg(json_build_array(i, j, yurume_dk, istasyon_sira, baglanti, sabah_sefer) ORDER BY i, j) || '};'
FROM analiz.webgis_izgara;
\o
