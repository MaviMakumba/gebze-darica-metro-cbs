-- 03_tuik_nufus.sql — Aşama 1.2 / 3.3
-- TÜİK ADNKS 2025 mahalle nüfusunu (toplam + 18 yaş kırılımı) yükler ve OSM mahalle
-- poligonlarıyla (nufus.mahalle) eşleştirir. Proje kök klasöründen:
--   psql -h localhost -U postgres -d cbs_metro -f sql/03_tuik_nufus.sql
--
-- Kaynak dosyalar TÜİK MEDAS'tan indirilen pivot çıktılarıdır ('|' ayraçlı, başlıkta 5 satır
-- açıklama). Ham dosyaya dokunulmaz: her satır tek sütun olarak alınır, ayrıştırma SQL'de yapılır.

-- 1) Ham satırlar (değiştirilmeden). Ayraç olarak dosyada geçmeyen bir karakter (0x01) verildi.
DROP TABLE IF EXISTS ham.tuik_nufus_satir, ham.tuik_18yas_satir;
CREATE TABLE ham.tuik_nufus_satir (satir text);
CREATE TABLE ham.tuik_18yas_satir (satir text);
\copy ham.tuik_nufus_satir FROM 'veri/ham/tuik/adnks_2025_mahalle_nufus_pivot.csv' WITH (FORMAT text, DELIMITER E'\x01', ENCODING 'UTF8')
\copy ham.tuik_18yas_satir FROM 'veri/ham/tuik/adnks_2025_mahalle_18yas_pivot.csv' WITH (FORMAT text, DELIMITER E'\x01', ENCODING 'UTF8')

-- 2) Ayrıştırma: "Kocaeli(İlçe/İlçe Bel./X Mah.)-KOD"
DROP TABLE IF EXISTS nufus.mahalle_nufus CASCADE;  -- v_mahalle_nufus aşağıda yeniden kurulur
CREATE TABLE nufus.mahalle_nufus AS
WITH t AS (
    SELECT regexp_match(satir, 'Kocaeli\(([^/]+)/[^/]+/(.+) Mah\.\)-(\d+)\|([\d.]+)\|') AS m
    FROM ham.tuik_nufus_satir
), y AS (
    SELECT regexp_match(satir, '\)-(\d+)\|([\d.]+)\|([\d.]+)\|([\d.]+)\|') AS m
    FROM ham.tuik_18yas_satir
)
SELECT t.m[3]::int                       AS tuik_kod,
       t.m[1]                            AS ilce_adi,
       t.m[2]                            AS tuik_mahalle_adi,
       upper(t.m[2] COLLATE "tr-TR-x-icu") AS esles_adi,
       t.m[4]::numeric::int              AS nufus_2025,
       y.m[2]::numeric::int              AS nufus_18_ustu,
       y.m[3]::numeric::int              AS nufus_18_alti
FROM t
LEFT JOIN y ON y.m[1]::int = t.m[3]::int
WHERE t.m IS NOT NULL;
ALTER TABLE nufus.mahalle_nufus ADD PRIMARY KEY (tuik_kod);

-- 3) Ad eşleşmesinde istisnalar (gerekçeli). Diğer tüm mahalleler büyük harf adla birebir eşleşir.
DROP TABLE IF EXISTS meta.mahalle_ad_eslesme;
CREATE TABLE meta.mahalle_ad_eslesme (ilce_adi text, tuik_esles_adi text, osm_esles_adi text, gerekce text);
INSERT INTO meta.mahalle_ad_eslesme VALUES
 ('Darıca', 'YENİ', 'YENİ MAHALLE', 'OSM adı "Yeni Mahalle"; "Mahallesi" eki olmadığından kırpılmadı'),
 ('Çayırova', 'YENİ', 'YENİ MAHALLE', 'OSM adı "Yeni Mahalle"; "Mahallesi" eki olmadığından kırpılmadı'),
 ('Gebze',  'MUALLİMKÖY', 'MUALLİM', 'OSM adı "Muallim Mahallesi"; resmi adı Muallimköy (TÜİK kodu 958066)');

ALTER TABLE nufus.mahalle_nufus ADD COLUMN osm_gid int;
UPDATE nufus.mahalle_nufus n
SET osm_gid = m.osm_gid
FROM nufus.mahalle m
LEFT JOIN meta.mahalle_ad_eslesme e ON e.ilce_adi = m.ilce_adi AND e.osm_esles_adi = m.esles_adi
WHERE m.ilce_adi = n.ilce_adi
  AND coalesce(e.tuik_esles_adi, m.esles_adi) = n.esles_adi;

-- 4) Kolay kullanım: nüfuslu mahalle katmanı (QGIS'te doğrudan açılabilir)
DROP VIEW IF EXISTS nufus.v_mahalle_nufus;
CREATE VIEW nufus.v_mahalle_nufus AS
SELECT m.osm_gid, m.ilce_adi, m.mahalle_adi, n.tuik_kod, n.nufus_2025, n.nufus_18_ustu, n.nufus_18_alti,
       round(100.0 * n.nufus_18_alti / nullif(n.nufus_2025, 0), 1) AS pay_18_alti,
       m.alan_km2,
       round(n.nufus_2025 / nullif(m.alan_km2, 0)) AS yogunluk_kisi_km2,
       m.geom
FROM nufus.mahalle m
LEFT JOIN nufus.mahalle_nufus n ON n.osm_gid = m.osm_gid;

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('nufus.mahalle_nufus', 'Mahalle nüfusu 2025 (toplam, 18 yaş üstü/altı); Darıca, Gebze, Çayırova, Dilovası',
  'TÜİK ADNKS (MEDAS)', 'https://biruni.tuik.gov.tr/medas/', 'TÜİK; kaynak gösterilerek kullanım', '2025-12-31',
  'elle: MEDAS pivot çıktısı indirildi, SQL ile ayrıştırıldı', 'yıllık (Şubat)',
  '18 yaş altı = öğrenci profili vekil göstergesi; OSM ile eşleşme istisnaları meta.mahalle_ad_eslesme')
ON CONFLICT (tablo_adi) DO UPDATE SET yukleme_tarihi = now();

-- 5) Kontroller
\echo '--- İlçe toplamları (beklenen: Çayırova 162262, Darıca 235632, Gebze 414910) ---'
SELECT ilce_adi, count(*) AS mahalle, sum(nufus_2025) AS nufus, sum(nufus_18_ustu + nufus_18_alti) AS kirilim_toplami
FROM nufus.mahalle_nufus GROUP BY ilce_adi ORDER BY ilce_adi;
\echo '--- Nüfusu bulunamayan OSM mahalleleri (boş olmalı) ---'
SELECT ilce_adi, mahalle_adi FROM nufus.v_mahalle_nufus WHERE nufus_2025 IS NULL;
\echo '--- Çalışma alanında olup OSM poligonu bulunamayan TÜİK mahalleleri (boş olmalı) ---'
SELECT ilce_adi, tuik_mahalle_adi FROM nufus.mahalle_nufus
WHERE ilce_adi IN ('Darıca', 'Gebze', 'Çayırova') AND osm_gid IS NULL;
