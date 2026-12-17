-- 07_etki.sql — Aşama 4.4
-- İstasyon, koridor ve mahalle düzeyinde metro erişiminden yararlanan nüfus ve tesisler.
-- Girdi: analiz.erisim_alani / erisim_koridor / erisim_tampon (sql/05), nufus.yapi_nokta (sql/06),
--        poi.tesis (sql/01). Proje kök klasöründen:
--   psql -h localhost -U postgres -d cbs_metro -f sql/07_etki.sql
--
-- Bir yapı noktası (dasimetrik nüfusu taşıyan bina) bir alanın içindeyse o alanın nüfusuna sayılır.
-- İstasyon tabloları örtüşür (iki istasyona yakın oturan iki kez sayılır); koridor tablosu örtüşmesiz.

\timing on

-- 1) İstasyon başına: ağ tabanlı 5/10/15 dk --------------------------------------------------------
DROP TABLE IF EXISTS analiz.istasyon_etki;
CREATE TABLE analiz.istasyon_etki AS
SELECT a.istasyon_sira, a.istasyon_adi, a.dakika, a.alan_km2,
       round(coalesce(sum(y.nufus), 0)::numeric) AS nufus,
       round(coalesce(sum(y.nufus_18_alti), 0)::numeric) AS nufus_18_alti,
       (SELECT count(*) FROM poi.tesis t WHERE t.alt_tip = 'okul' AND ST_Intersects(t.geom, a.geom)) AS okul,
       (SELECT count(*) FROM poi.tesis t WHERE t.kategori = 'saglik' AND ST_Intersects(t.geom, a.geom)) AS saglik
FROM analiz.erisim_alani a
LEFT JOIN nufus.yapi_nokta y ON ST_Intersects(y.geom, a.geom)
GROUP BY a.id, a.istasyon_sira, a.istasyon_adi, a.dakika, a.alan_km2, a.geom;
ALTER TABLE analiz.istasyon_etki ADD PRIMARY KEY (istasyon_sira, dakika);

-- 2) İstasyon başına: kuş uçuşu tampon (karşılaştırma) --------------------------------------------
DROP TABLE IF EXISTS analiz.istasyon_etki_tampon;
CREATE TABLE analiz.istasyon_etki_tampon AS
SELECT t.istasyon_sira, t.istasyon_adi, t.mesafe_m,
       round(coalesce(sum(y.nufus), 0)::numeric) AS nufus
FROM analiz.erisim_tampon t
LEFT JOIN nufus.yapi_nokta y ON ST_Intersects(y.geom, t.geom)
GROUP BY t.id, t.istasyon_sira, t.istasyon_adi, t.mesafe_m;
ALTER TABLE analiz.istasyon_etki_tampon ADD PRIMARY KEY (istasyon_sira, mesafe_m);

-- 3) Koridor bütünü (örtüşmesiz) -------------------------------------------------------------------
DROP TABLE IF EXISTS analiz.koridor_etki;
CREATE TABLE analiz.koridor_etki AS
WITH toplam AS (SELECT sum(nufus) AS n, sum(nufus_18_alti) AS n18 FROM nufus.yapi_nokta)
SELECT k.dakika, k.alan_km2,
       round(sum(y.nufus)::numeric) AS nufus,
       round((100 * sum(y.nufus) / (SELECT n FROM toplam))::numeric, 1) AS calisma_alani_payi,
       round(sum(y.nufus_18_alti)::numeric) AS nufus_18_alti,
       (SELECT count(*) FROM poi.tesis t WHERE t.alt_tip = 'okul' AND ST_Intersects(t.geom, k.geom)) AS okul,
       (SELECT count(*) FROM poi.tesis t WHERE t.kategori = 'saglik' AND ST_Intersects(t.geom, k.geom)) AS saglik
FROM analiz.erisim_koridor k
JOIN nufus.yapi_nokta y ON ST_Intersects(y.geom, k.geom)
GROUP BY k.dakika, k.alan_km2, k.geom;
ALTER TABLE analiz.koridor_etki ADD PRIMARY KEY (dakika);

-- 4) Mahalle başına: nüfusun yüzde kaçı istasyona 10 / 15 dk yürüme mesafesinde ----------------
DROP TABLE IF EXISTS analiz.mahalle_etki CASCADE;
CREATE TABLE analiz.mahalle_etki AS
WITH k AS (
    SELECT y.mahalle_gid,
           sum(y.nufus) FILTER (WHERE ST_Intersects(y.geom, k10.geom)) AS n10,
           sum(y.nufus) FILTER (WHERE ST_Intersects(y.geom, k15.geom)) AS n15
    FROM nufus.yapi_nokta y
    CROSS JOIN (SELECT geom FROM analiz.erisim_koridor WHERE dakika = 10) k10
    CROSS JOIN (SELECT geom FROM analiz.erisim_koridor WHERE dakika = 15) k15
    WHERE y.geom && k15.geom
    GROUP BY 1
)
SELECT m.osm_gid, m.ilce_adi, m.mahalle_adi, n.nufus_2025,
       round(coalesce(k.n10, 0)::numeric) AS nufus_10dk,
       round(coalesce(k.n15, 0)::numeric) AS nufus_15dk,
       round((100 * coalesce(k.n10, 0) / nullif(n.nufus_2025, 0))::numeric, 1) AS pay_10dk,
       round((100 * coalesce(k.n15, 0) / nullif(n.nufus_2025, 0))::numeric, 1) AS pay_15dk,
       m.geom
FROM nufus.mahalle m
JOIN nufus.mahalle_nufus n ON n.osm_gid = m.osm_gid
LEFT JOIN k ON k.mahalle_gid = m.osm_gid;
ALTER TABLE analiz.mahalle_etki ADD PRIMARY KEY (osm_gid);

-- 5) Kontroller ve özet ------------------------------------------------------------------------
\echo '--- Koridor (örtüşmesiz) ---'
SELECT * FROM analiz.koridor_etki ORDER BY dakika;
\echo '--- İstasyon başına (ağ tabanlı) ve 800 m tamponla karşılaştırma ---'
SELECT e.istasyon_sira AS sira, e.istasyon_adi,
       max(e.nufus) FILTER (WHERE e.dakika = 5)  AS dk5,
       max(e.nufus) FILTER (WHERE e.dakika = 10) AS dk10,
       max(e.nufus) FILTER (WHERE e.dakika = 15) AS dk15,
       max(e.nufus_18_alti) FILTER (WHERE e.dakika = 15) AS alti18_15,
       max(e.okul) FILTER (WHERE e.dakika = 15) AS okul15,
       max(e.saglik) FILTER (WHERE e.dakika = 15) AS saglik15,
       max(t.nufus) AS tampon800,
       round(max(t.nufus) / nullif(max(e.nufus) FILTER (WHERE e.dakika = 10), 0), 1) AS tampon_kat
FROM analiz.istasyon_etki e
JOIN analiz.istasyon_etki_tampon t ON t.istasyon_sira = e.istasyon_sira AND t.mesafe_m = 800
GROUP BY 1, 2 ORDER BY 1;
\echo '--- Kontrol: mahalle tablosunun toplamı koridorla aynı mı? ---'
SELECT sum(nufus_10dk) AS mahalle_10, (SELECT nufus FROM analiz.koridor_etki WHERE dakika = 10) AS koridor_10,
       sum(nufus_15dk) AS mahalle_15, (SELECT nufus FROM analiz.koridor_etki WHERE dakika = 15) AS koridor_15
FROM analiz.mahalle_etki;
\echo '--- Metrodan en çok yararlanan mahalleler (15 dk payı) ---'
SELECT ilce_adi, mahalle_adi, nufus_2025, nufus_15dk, pay_10dk, pay_15dk
FROM analiz.mahalle_etki WHERE pay_15dk > 0 ORDER BY nufus_15dk DESC LIMIT 15;
