-- 04_yaya_agi.sql — Aşama 3.2
-- ulasim.yol (OSM yaya yolları) üzerinden pgRouting için yaya ağı (kenar + düğüm) kurar.
-- Proje kök klasöründen:
--   psql -h localhost -U postgres -d cbs_metro -f sql/04_yaya_agi.sql
--
-- Yöntem:
--  1) OSM'de bir yol (way) kavşaktan bölünmeden geçebilir. Kavşak = iki yolun paylaştığı
--     köşe noktası (OSM düğümü). Yollar yalnızca bu ortak noktalardan bölünür.
--     Köprü/alt geçit ortak nokta paylaşmadığı için yanlışlıkla bağlanmaz
--     (ST_Node gibi "her kesişimden böl" yöntemlerinin hatası budur).
--  2) Maliyet = uzunluk / 1,25 m/sn (≈4,5 km/sa yürüme), saniye cinsinden; iki yönde aynı.
--  3) Düğümler pgr_extractVertices ile çıkarılır (pgRouting 4'te pgr_createTopology yok).
--  4) Bağlantılı bileşenler bulunur; analizde yalnızca en büyük bileşen kullanılır.

\timing on

-- 1) Ortak köşe noktalarından bölme --------------------------------------------------------
DROP TABLE IF EXISTS ulasim.yaya_kenar CASCADE;
CREATE TABLE ulasim.yaya_kenar AS
WITH kose AS (                     -- her yolun köşe noktaları (sıra numarasıyla)
    SELECT y.osm_gid, d.path[1] AS i, d.geom AS g, ST_NPoints(y.geom) AS n
    FROM ulasim.yol y, ST_DumpPoints(y.geom) d
), ortak AS (                      -- birden fazla yolda (ya da aynı yolda iki kez) geçen noktalar
    SELECT ST_AsBinary(g) AS wkb FROM kose GROUP BY 1 HAVING count(*) > 1
), kesim AS (                      -- her yolun kesim noktaları: uçlar + ortak iç noktalar
    SELECT k.osm_gid, k.i
    FROM kose k
    WHERE k.i = 1 OR k.i = k.n OR ST_AsBinary(k.g) IN (SELECT wkb FROM ortak)
), aralik AS (                     -- ardışık kesim noktaları = bir kenar
    SELECT osm_gid, i AS bas, lead(i) OVER (PARTITION BY osm_gid ORDER BY i) AS son
    FROM kesim
)
SELECT row_number() OVER (ORDER BY a.osm_gid, a.bas)::bigint AS id,
       a.osm_gid, y.yol_adi, y.yol_tipi,
       ST_MakeLine(k.g ORDER BY k.i)::geometry(LineString, 5254) AS geom
FROM aralik a
JOIN ulasim.yol y ON y.osm_gid = a.osm_gid
JOIN kose k ON k.osm_gid = a.osm_gid AND k.i BETWEEN a.bas AND a.son
WHERE a.son IS NOT NULL
GROUP BY a.osm_gid, a.bas, y.yol_adi, y.yol_tipi;

DELETE FROM ulasim.yaya_kenar WHERE ST_Length(geom) = 0;   -- tekrarlanan nokta artıkları
ALTER TABLE ulasim.yaya_kenar ADD PRIMARY KEY (id);

-- 2) Maliyet ----------------------------------------------------------------------------------
ALTER TABLE ulasim.yaya_kenar
    ADD COLUMN uzunluk_m double precision,
    ADD COLUMN cost double precision,
    ADD COLUMN reverse_cost double precision,
    ADD COLUMN source bigint,
    ADD COLUMN target bigint;
UPDATE ulasim.yaya_kenar
SET uzunluk_m = ST_Length(geom),
    cost = ST_Length(geom) / 1.25,
    reverse_cost = ST_Length(geom) / 1.25;

-- 3) Düğümler ve kaynak/hedef -----------------------------------------------------------------
DROP TABLE IF EXISTS ulasim.yaya_dugum CASCADE;
CREATE TABLE ulasim.yaya_dugum AS
SELECT id, in_edges, out_edges, x, y, ST_SetSRID(geom, 5254)::geometry(Point, 5254) AS geom
FROM pgr_extractVertices('SELECT id, geom FROM ulasim.yaya_kenar ORDER BY id');
ALTER TABLE ulasim.yaya_dugum ADD PRIMARY KEY (id);

UPDATE ulasim.yaya_kenar e SET source = v.id
FROM (SELECT id, unnest(out_edges) AS kenar FROM ulasim.yaya_dugum) v WHERE v.kenar = e.id;
UPDATE ulasim.yaya_kenar e SET target = v.id
FROM (SELECT id, unnest(in_edges) AS kenar FROM ulasim.yaya_dugum) v WHERE v.kenar = e.id;

ALTER TABLE ulasim.yaya_dugum DROP COLUMN in_edges, DROP COLUMN out_edges;
CREATE INDEX ON ulasim.yaya_kenar USING gist (geom);
CREATE INDEX ON ulasim.yaya_kenar (source);
CREATE INDEX ON ulasim.yaya_kenar (target);
CREATE INDEX ON ulasim.yaya_dugum USING gist (geom);

-- 4) Bağlantılı bileşenler --------------------------------------------------------------------
ALTER TABLE ulasim.yaya_dugum ADD COLUMN bilesen bigint;
UPDATE ulasim.yaya_dugum d SET bilesen = c.component
FROM pgr_connectedComponents('SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar') c
WHERE c.node = d.id;

ALTER TABLE ulasim.yaya_kenar ADD COLUMN ana_ag boolean;
WITH ana AS (SELECT bilesen FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY count(*) DESC LIMIT 1)
UPDATE ulasim.yaya_kenar e SET ana_ag = (d.bilesen = (SELECT bilesen FROM ana))
FROM ulasim.yaya_dugum d WHERE d.id = e.source;

-- 5) İstasyonların ağa bağlanması ------------------------------------------------------------------
--    İki bağlantı birlikte tutulur; erişim hesabı (sql/05) hangisi daha kısa yürüyüş veriyorsa onu kullanır:
--      a) en yakın düğüm (kavşak/yol ucu), kuş uçuşu
--      b) en yakın KENARA izdüşüm: dik mesafe + yol boyunca kenarın iki ucuna mesafe
--    İlk sürümde (15.12) yalnızca (a) vardı. Düğümler yalnızca kavşaklarda olduğundan en yakın düğüm bazen
--    çıkmaz bir patikanın ucu çıktı (Yenikent: 30 m ötedeki sokak yerine 175 m'lik patika; 96 m ötedeki
--    durağa 784 m yürüme). Yalnızca (b) ise uzun bir kenarın ortasına düşen istasyonu, yanı başındaki
--    kavşak yerine kenar boyunca dolaştırıyor (Darıca Cumhuriyet Meydanı). İstasyon girişleri henüz belli
--    olmadığından ikisinin en kısası alınır.
DROP TABLE IF EXISTS ulasim.istasyon_dugum;
CREATE TABLE ulasim.istasyon_dugum AS
SELECT s.sira, s.istasyon_adi,
       d.id AS dugum_id, round(ST_Distance(s.geom, d.geom)::numeric, 1) AS mesafe_m,       -- (a)
       k.id AS kenar_id, round(k.kesir::numeric, 4) AS kesir, round(k.dik_m::numeric, 1) AS kenar_mesafe_m,  -- (b)
       k.source AS kaynak_dugum, (k.dik_m + k.kesir * k.uzunluk_m) / 1.25 AS kaynak_sn,
       k.target AS hedef_dugum, (k.dik_m + (1 - k.kesir) * k.uzunluk_m) / 1.25 AS hedef_sn
FROM ulasim.metro_istasyon s
CROSS JOIN LATERAL (
    SELECT d.id, d.geom FROM ulasim.yaya_dugum d
    WHERE d.bilesen = (SELECT bilesen FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY count(*) DESC LIMIT 1)
    ORDER BY d.geom <-> s.geom LIMIT 1
) d
CROSS JOIN LATERAL (
    SELECT e.id, e.source, e.target, e.uzunluk_m,
           ST_Distance(e.geom, s.geom) AS dik_m, ST_LineLocatePoint(e.geom, s.geom) AS kesir
    FROM ulasim.yaya_kenar e WHERE e.ana_ag
    ORDER BY e.geom <-> s.geom LIMIT 1
) k;

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('ulasim.yaya_kenar', 'Yaya ağı kenarları (kavşaklardan bölünmüş), maliyet = saniye', 'ulasim.yol (OSM) türetme',
  'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'sql/04_yaya_agi.sql', 'yol verisiyle birlikte',
  'yürüme hızı 1,25 m/sn; ana_ag = en büyük bağlantılı bileşen'),
 ('ulasim.yaya_dugum', 'Yaya ağı düğümleri (pgr_extractVertices)', 'ulasim.yaya_kenar türetme',
  'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'sql/04_yaya_agi.sql', 'yol verisiyle birlikte',
  'bilesen = pgr_connectedComponents')
ON CONFLICT (tablo_adi) DO UPDATE SET yukleme_tarihi = now(), notlar = EXCLUDED.notlar;

-- 6) Kontroller ---------------------------------------------------------------------------------
\echo '--- Ağ boyutu ---'
SELECT (SELECT count(*) FROM ulasim.yol) AS osm_yol,
       count(*) AS kenar,
       (SELECT count(*) FROM ulasim.yaya_dugum) AS dugum,
       round(sum(uzunluk_m)::numeric / 1000) AS toplam_km,
       (SELECT round(sum(ST_Length(geom))::numeric / 1000) FROM ulasim.yol) AS osm_km,
       count(*) FILTER (WHERE source IS NULL OR target IS NULL) AS kopuk_uc
FROM ulasim.yaya_kenar;
\echo '--- Bileşenler (en büyük 5) ---'
SELECT bilesen, count(*) AS dugum FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY 2 DESC LIMIT 5;
SELECT ana_ag, count(*) AS kenar, round(sum(uzunluk_m)::numeric / 1000) AS km FROM ulasim.yaya_kenar GROUP BY 1;
\echo '--- İstasyonların ana ağa uzaklığı ---'
SELECT * FROM ulasim.istasyon_dugum ORDER BY sira;
