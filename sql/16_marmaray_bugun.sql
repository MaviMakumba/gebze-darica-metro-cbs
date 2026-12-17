-- 16_marmaray_bugun.sql — Bugünkü raylı sistem (Marmaray banliyö) istasyonlarına 15 dk yürüme erişimi
-- Amaç: sunumdaki "bugün → metroyla" karşılaştırması yerel veriyle yapılsın (Kocaeli geneli istatistik yerine).
-- Yöntem sql/05 ile aynı: istasyonun 100 m çevresindeki ana yaya ağı düğümleri olası giriş, ağ üzerinde
-- 1,25 m/sn, 900 sn; kenarlar kısmen yürünür, 50 m tampon; nüfus nufus.yapi_nokta (sql/06).
-- İstasyonlar: OSM railway=station, çalışma alanı (3 ilçe) içinde kalanlar (Çayırova, GTÜ-Fatih, Osmangazi,
-- Darıca, Gebze). Gebze istasyonu M1'in Gebze Gar istasyonuyla aynı yer.
-- Çalıştırma: psql -h localhost -U postgres -d cbs_metro -f sql/16_marmaray_bugun.sql

DROP TABLE IF EXISTS analiz.marmaray_istasyon;
CREATE TABLE analiz.marmaray_istasyon AS
SELECT row_number() OVER (ORDER BY ST_X(ST_Transform(p.geom, 5254)))::int AS sira, p.name AS istasyon_adi,
       ST_Transform(p.geom, 5254)::geometry(Point, 5254) AS geom
FROM ham.osm_points p
WHERE p.railway = 'station'
  AND EXISTS (SELECT 1 FROM nufus.ilce i WHERE ST_Intersects(i.geom, ST_Transform(p.geom, 5254)));

DROP TABLE IF EXISTS pg_temp.mb;
CREATE TEMP TABLE mb AS
SELECT s.sira, d.id AS dugum_id, min(ST_Distance(s.geom, d.geom) / 1.25) AS ofset_sn
FROM analiz.marmaray_istasyon s
JOIN ulasim.yaya_dugum d ON ST_DWithin(d.geom, s.geom, 100)
WHERE d.bilesen = (SELECT bilesen FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY count(*) DESC LIMIT 1)
GROUP BY s.sira, d.id;

CREATE TEMP TABLE md AS
SELECT b.sira, dd.node AS dugum_id, min(dd.agg_cost + b.ofset_sn) AS sure_sn
FROM mb b
CROSS JOIN LATERAL pgr_drivingDistance(
    'SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar WHERE ana_ag',
    b.dugum_id, 900 - b.ofset_sn, false) dd
GROUP BY b.sira, dd.node;
CREATE INDEX ON md (dugum_id);

DROP TABLE IF EXISTS analiz.marmaray_erisim;
CREATE TABLE analiz.marmaray_erisim AS
WITH dug AS (SELECT dugum_id, min(sure_sn) AS sure_sn FROM md GROUP BY 1),
kenar AS (
    SELECT e.id, e.geom, e.cost, ds.sure_sn AS sure_bas, dt.sure_sn AS sure_son
    FROM ulasim.yaya_kenar e
    LEFT JOIN dug ds ON ds.dugum_id = e.source
    LEFT JOIN dug dt ON dt.dugum_id = e.target
    WHERE e.ana_ag AND (ds.sure_sn <= 900 OR dt.sure_sn <= 900)
), oran AS (
    SELECT *, greatest(0, least(1, (900 - coalesce(sure_bas, 1e9)) / nullif(cost, 0))) AS k_bas,
              greatest(0, least(1, (900 - coalesce(sure_son, 1e9)) / nullif(cost, 0))) AS k_son
    FROM kenar
)
SELECT 15 AS dakika, ST_Multi(ST_Union(ST_Buffer(
       CASE WHEN k_bas + k_son >= 1 OR cost = 0 THEN geom
            WHEN k_son = 0 THEN ST_LineSubstring(geom, 0, k_bas)
            WHEN k_bas = 0 THEN ST_LineSubstring(geom, 1 - k_son, 1)
            ELSE ST_Collect(ST_LineSubstring(geom, 0, k_bas), ST_LineSubstring(geom, 1 - k_son, 1)) END,
       50, 'quad_segs=4')))::geometry(MultiPolygon, 5254) AS geom
FROM oran;

-- Karşılaştırma: bugün (Marmaray) / yalnız M1 / M1 + Marmaray (birleşik alan, çift sayım yok)
DROP TABLE IF EXISTS analiz.rayli_erisim_karsilastirma;
CREATE TABLE analiz.rayli_erisim_karsilastirma AS
WITH t AS (SELECT sum(nufus) AS n FROM nufus.yapi_nokta),
m AS (SELECT geom FROM analiz.marmaray_erisim),
k AS (SELECT geom FROM analiz.erisim_koridor WHERE dakika = 15),
alan AS (
    SELECT 'bugün: Marmaray' AS durum, 1 AS sira, (SELECT geom FROM m) AS geom
    UNION ALL SELECT 'yalnız M1', 2, (SELECT geom FROM k)
    UNION ALL SELECT 'M1 + Marmaray', 3, ST_Union((SELECT geom FROM m), (SELECT geom FROM k))
)
SELECT a.sira, a.durum, round(sum(y.nufus)::numeric) AS nufus_15dk,
       round((100 * sum(y.nufus) / (SELECT n FROM t))::numeric, 1) AS pay
FROM alan a JOIN nufus.yapi_nokta y ON ST_Intersects(y.geom, a.geom)
GROUP BY a.sira, a.durum;

\echo '--- Marmaray istasyonları (çalışma alanı) ---'
SELECT sira, istasyon_adi FROM analiz.marmaray_istasyon ORDER BY sira;
\echo '--- Raylı sisteme 15 dk yürüme: bugün ve metroyla ---'
SELECT * FROM analiz.rayli_erisim_karsilastirma ORDER BY sira;
