-- 05_erisim_alani.sql — Aşama 4.3
-- 11 metro istasyonu için 5/10/15 dakikalık yürüme erişim alanları (ağ tabanlı) ve
-- 400/800/1200 m kuş uçuşu tamponlar. Proje kök klasöründen:
--   psql -h localhost -U postgres -d cbs_metro -f sql/05_erisim_alani.sql
--
-- Yöntem:
--  1) Her istasyondan ana yaya ağı üzerinde pgr_drivingDistance (yönsüz, 900 sn). Başlangıç düğümleri:
--     en yakın düğüm, en yakın yolun iki ucu (sql/04) ve giriş alanındaki düğümler (madde 0). Her birine
--     yürüme süresi bütçeden düşülür, her düğüm için en kısa süre alınır.
--     Çalıştırma: psql ... -v giris_yaricap=100 -f sql/05_erisim_alani.sql (verilmezse 100 m).
--  2) Ulaşılan kenarlar parça parça alınır: bütçe bir kenarın ortasında bitiyorsa kenarın yalnızca
--     yürünebilen kısmı (ST_LineSubstring) kullanılır.
--  3) Erişim alanı = bu yol parçalarının 50 m tamponu (sokağa cephesi olan yapı adası yarısı).
--     Konkav kabuk yerine bu yöntem seçildi: kabuk, ulaşılamayan boşlukları (demiryolu, otoyol,
--     dere, sanayi parseli) da alanın içine katar.
--  4) Karşılaştırma: yaya havzası oranı = ağ tabanlı alan / aynı süredeki kuramsal daire
--     (yarıçap = 75 m/dk × süre + 50 m tampon). 1'e yakın = ızgara gibi geçirgen doku.

\timing on

-- 0) İstasyon giriş alanı -----------------------------------------------------------------------
--    İnşaat süren istasyonların giriş yerleri bilinmiyor (OSM'de yok). Varsayım: istasyon merkezinin
--    :giris_yaricap metre içindeki her yaya ağı düğümü olası bir giriştir; girişten perona yürüme süresi
--    kuş uçuşu mesafe / 1,25. Yeraltı istasyonlarında girişler genelde ana caddenin iki yakasında ve
--    merkezden 50–100 m uzakta olduğundan ana senaryo 100 m. Sonucun bu varsayıma duyarlılığı
--    scripts/08_giris_duyarlilik.bat ile 0–200 m arasında test edilir.
--    Her durumda en yakın düğüm ve en yakın yolun iki ucu da başlangıçtır (sql/04 madde 5).
\if :{?giris_yaricap}
\else
\set giris_yaricap 100
\endif
DROP TABLE IF EXISTS analiz.istasyon_baslangic;
CREATE TABLE analiz.istasyon_baslangic AS
SELECT sira AS istasyon_sira, dugum AS dugum_id, min(ofset) AS ofset_sn,
       string_agg(DISTINCT tur, ', ') AS tur, :giris_yaricap AS giris_yaricap
FROM (
    SELECT sira, dugum_id AS dugum, mesafe_m / 1.25 AS ofset, 'en yakın düğüm' AS tur FROM ulasim.istasyon_dugum
    UNION ALL
    SELECT sira, kaynak_dugum, kaynak_sn, 'en yakın yol' FROM ulasim.istasyon_dugum
    UNION ALL
    SELECT sira, hedef_dugum, hedef_sn, 'en yakın yol' FROM ulasim.istasyon_dugum
    UNION ALL
    SELECT s.sira, d.id, ST_Distance(s.geom, d.geom) / 1.25, 'giriş alanı'
    FROM ulasim.metro_istasyon s
    JOIN ulasim.yaya_dugum d ON ST_DWithin(d.geom, s.geom, :giris_yaricap)
    WHERE d.bilesen = (SELECT bilesen FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY count(*) DESC LIMIT 1)
) x
GROUP BY sira, dugum;

-- 1) Her istasyondan ağ üzerindeki süreler -----------------------------------------------------
DROP TABLE IF EXISTS analiz.erisim_dugum;
CREATE TABLE analiz.erisim_dugum AS
SELECT b.istasyon_sira, dd.node AS dugum_id,
       min(dd.agg_cost + b.ofset_sn) AS sure_sn               -- istasyon → ağ bağlantısı dahil
FROM analiz.istasyon_baslangic b
CROSS JOIN LATERAL pgr_drivingDistance(
    'SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar WHERE ana_ag',
    b.dugum_id, 900 - b.ofset_sn, false) dd
GROUP BY b.istasyon_sira, dd.node;
CREATE INDEX ON analiz.erisim_dugum (istasyon_sira, dugum_id);

-- 2) Ulaşılabilen yol parçaları (süre eşiği başına) -------------------------------------------
DROP TABLE IF EXISTS analiz.erisim_yol;
CREATE TABLE analiz.erisim_yol AS
WITH esik AS (SELECT unnest(ARRAY[5, 10, 15]) AS dakika),
kenar AS (
    SELECT i.sira AS istasyon_sira, x.dakika, e.id, e.geom, e.cost,
           ds.sure_sn AS sure_bas, dt.sure_sn AS sure_son
    FROM ulasim.istasyon_dugum i
    CROSS JOIN esik x
    JOIN ulasim.yaya_kenar e ON e.ana_ag
    LEFT JOIN analiz.erisim_dugum ds ON ds.istasyon_sira = i.sira AND ds.dugum_id = e.source
    LEFT JOIN analiz.erisim_dugum dt ON dt.istasyon_sira = i.sira AND dt.dugum_id = e.target
    WHERE ds.sure_sn <= x.dakika * 60 OR dt.sure_sn <= x.dakika * 60
), oran AS (       -- kenarın baştan ve sondan yürünebilen kesri (0–1)
    SELECT *, greatest(0, least(1, (dakika * 60 - coalesce(sure_bas, 1e9)) / nullif(cost, 0))) AS k_bas,
              greatest(0, least(1, (dakika * 60 - coalesce(sure_son, 1e9)) / nullif(cost, 0))) AS k_son
    FROM kenar
)
SELECT istasyon_sira, dakika, id AS kenar_id,
       CASE WHEN k_bas + k_son >= 1 OR cost = 0 THEN geom
            WHEN k_son = 0 THEN ST_LineSubstring(geom, 0, k_bas)
            WHEN k_bas = 0 THEN ST_LineSubstring(geom, 1 - k_son, 1)
            ELSE ST_Collect(ST_LineSubstring(geom, 0, k_bas), ST_LineSubstring(geom, 1 - k_son, 1))
       END AS geom
FROM oran;

-- 3) Erişim alanı poligonları (istasyon başına) -----------------------------------------------
DROP TABLE IF EXISTS analiz.erisim_alani CASCADE;
CREATE TABLE analiz.erisim_alani AS
SELECT row_number() OVER (ORDER BY y.istasyon_sira, y.dakika)::int AS id,
       y.istasyon_sira, s.istasyon_adi, y.dakika,
       ST_Multi(ST_Buffer(ST_Collect(y.geom), 50, 'quad_segs=4'))::geometry(MultiPolygon, 5254) AS geom
FROM analiz.erisim_yol y
JOIN ulasim.metro_istasyon s ON s.sira = y.istasyon_sira
GROUP BY y.istasyon_sira, s.istasyon_adi, y.dakika;
ALTER TABLE analiz.erisim_alani ADD PRIMARY KEY (id);
ALTER TABLE analiz.erisim_alani ADD COLUMN alan_km2 numeric
    GENERATED ALWAYS AS (round((ST_Area(geom) / 1e6)::numeric, 3)) STORED;
CREATE INDEX ON analiz.erisim_alani USING gist (geom);

-- Koridor bütünü (istasyonlar birleşik): nüfus sayımında çift sayımı önlemek için
DROP TABLE IF EXISTS analiz.erisim_koridor;
CREATE TABLE analiz.erisim_koridor AS
SELECT dakika, ST_Multi(ST_Union(geom))::geometry(MultiPolygon, 5254) AS geom
FROM analiz.erisim_alani GROUP BY dakika;
ALTER TABLE analiz.erisim_koridor ADD PRIMARY KEY (dakika);
ALTER TABLE analiz.erisim_koridor ADD COLUMN alan_km2 numeric
    GENERATED ALWAYS AS (round((ST_Area(geom) / 1e6)::numeric, 3)) STORED;

-- 4) Kuş uçuşu tamponlar (geleneksel TOD yarıçapları) ----------------------------------------
DROP TABLE IF EXISTS analiz.erisim_tampon;
CREATE TABLE analiz.erisim_tampon AS
SELECT row_number() OVER (ORDER BY s.sira, m.mesafe_m)::int AS id,
       s.sira AS istasyon_sira, s.istasyon_adi, m.mesafe_m,
       ST_Buffer(s.geom, m.mesafe_m, 'quad_segs=16')::geometry(Polygon, 5254) AS geom
FROM ulasim.metro_istasyon s
CROSS JOIN (VALUES (400), (800), (1200)) AS m(mesafe_m);
ALTER TABLE analiz.erisim_tampon ADD PRIMARY KEY (id);

-- 5) Karşılaştırma: yaya havzası oranı ---------------------------------------------------------
DROP VIEW IF EXISTS analiz.v_erisim_karsilastirma;
CREATE VIEW analiz.v_erisim_karsilastirma AS
SELECT a.istasyon_sira, a.istasyon_adi, a.dakika, a.alan_km2 AS ag_alan_km2,
       round((pi() * (75 * a.dakika + 50) ^ 2 / 1e6)::numeric, 3) AS daire_alan_km2,
       round(a.alan_km2 / (pi() * (75 * a.dakika + 50) ^ 2 / 1e6)::numeric, 2) AS havza_orani
FROM analiz.erisim_alani a;

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('analiz.erisim_alani', 'İstasyon başına 5/10/15 dk yürüme erişim alanı', 'ulasim.yaya_kenar (OSM) türetme',
  'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'sql/05_erisim_alani.sql',
  'yol/istasyon verisiyle birlikte', 'pgr_drivingDistance; kısmi kenar; 50 m yol tamponu; 1,25 m/sn'),
 ('analiz.erisim_tampon', 'İstasyon başına 400/800/1200 m kuş uçuşu tampon', 'ulasim.metro_istasyon türetme',
  'https://www.wikidata.org', 'ODbL / CC0', '2026-12-13', 'sql/05_erisim_alani.sql',
  'istasyon verisiyle birlikte', 'karşılaştırma için')
ON CONFLICT (tablo_adi) DO UPDATE SET yukleme_tarihi = now(), notlar = EXCLUDED.notlar;

-- 6) Kontroller ---------------------------------------------------------------------------------
\echo '--- Koridor bütünü ---'
SELECT dakika, alan_km2 FROM analiz.erisim_koridor ORDER BY dakika;
\echo '--- İstasyon başına alan (km²) ve yaya havzası oranı ---'
SELECT istasyon_sira AS sira, istasyon_adi,
       max(ag_alan_km2) FILTER (WHERE dakika = 5)  AS dk5,
       max(ag_alan_km2) FILTER (WHERE dakika = 10) AS dk10,
       max(ag_alan_km2) FILTER (WHERE dakika = 15) AS dk15,
       max(havza_orani) FILTER (WHERE dakika = 10) AS oran10,
       max(havza_orani) FILTER (WHERE dakika = 15) AS oran15
FROM analiz.v_erisim_karsilastirma GROUP BY 1, 2 ORDER BY 1;
