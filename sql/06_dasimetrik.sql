-- 06_dasimetrik.sql — Aşama 4.2
-- Dasimetrik nüfus: TÜİK mahalle nüfusunu (2025) mahalle içindeki konut adayı binalara,
-- taban alanlarıyla orantılı olarak dağıtır. Proje kök klasöründen (önce scripts/07_overture_bina.bat):
--   psql -h localhost -U postgres -d cbs_metro -f sql/06_dasimetrik.sql
--
-- Neden Overture? OSM'de yoğun mahallelerin binaları büyük ölçüde çizilmemiş
-- (ör. Gebze Hürriyet: 11.390 kişi, 19 OSM binası). Overture bina katmanı OSM binalarını
-- Microsoft'un uydu görüntüsünden makine öğrenmesiyle çıkardığı binalarla tamamlıyor.
--
-- Konut adayı kuralı (konut dışı yapılar nüfus "çekmesin"):
--   * yeraltı değil; taban alanı 30–3000 m² (kulübe/büfe ve fabrika/depo/AVM dışarıda)
--   * Overture alt tipi boş ya da 'residential' (OSM'de sanayi/eğitim/ibadet vb. etiketliler dışarıda)
--   * OSM arazi kullanımı sanayi, ticaret, askeri, maden, çöplük, mezarlık, inşaat, sera, demiryolu olan
--     alanların içinde değil
--   * OSM'de okul, üniversite, hastane, ibadet yeri, cezaevi, stadyum/spor tesisi alanının içinde değil
-- Kat sayısı Overture'da binaların %2'sinde var; bu yüzden ağırlık yalnızca taban alanı.

\timing on

-- 1) Dışlama alanları (OSM) ----------------------------------------------------------------------
DROP TABLE IF EXISTS tmp_dislama;
CREATE TEMP TABLE tmp_dislama AS
SELECT coalesce('arazi:' || landuse, 'tesis:' || coalesce(amenity, leisure)) AS neden,
       ST_Transform(ST_MakeValid(geom), 5254) AS geom
FROM ham.osm_multipolygons
WHERE landuse IN ('industrial', 'commercial', 'retail', 'military', 'quarry', 'landfill', 'cemetery',
                  'construction', 'greenhouse_horticulture', 'railway', 'brownfield')
   OR amenity IN ('school', 'university', 'college', 'hospital', 'place_of_worship', 'prison')
   OR leisure IN ('stadium', 'sports_centre');
CREATE INDEX ON tmp_dislama USING gist (geom);

-- 2) Yapılar: Overture binaları, çalışma alanında, mahalle atanmış ------------------------------
DROP TABLE IF EXISTS nufus.yapi CASCADE;
CREATE TABLE nufus.yapi AS
WITH b AS (
    SELECT o.gid, o.id AS overture_id,
           CASE WHEN o.sources::text LIKE '%OpenStreetMap%' THEN 'OSM' ELSE 'Microsoft ML' END AS kaynak,
           o.subtype AS alt_tip, o.class AS sinif, o.is_underground,
           ST_Multi(ST_CollectionExtract(ST_Transform(ST_MakeValid(o.geom), 5254), 3)) AS geom
    FROM ham.overture_bina o
)
SELECT b.gid, b.overture_id, b.kaynak, b.alt_tip, b.sinif, m.osm_gid AS mahalle_gid,
       round(ST_Area(b.geom)::numeric, 1) AS taban_m2,
       b.is_underground,
       b.geom::geometry(MultiPolygon, 5254) AS geom
FROM b
JOIN nufus.mahalle m ON ST_Intersects(m.geom, ST_PointOnSurface(b.geom));
ALTER TABLE nufus.yapi ADD PRIMARY KEY (gid);
CREATE INDEX ON nufus.yapi USING gist (geom);

ALTER TABLE nufus.yapi ADD COLUMN dislama_nedeni text;
UPDATE nufus.yapi SET dislama_nedeni = 'yeraltı' WHERE is_underground;
UPDATE nufus.yapi SET dislama_nedeni = 'çok küçük (<30 m²)' WHERE dislama_nedeni IS NULL AND taban_m2 < 30;
UPDATE nufus.yapi SET dislama_nedeni = 'çok büyük (>3000 m²)' WHERE dislama_nedeni IS NULL AND taban_m2 > 3000;
UPDATE nufus.yapi SET dislama_nedeni = 'alt tip: ' || alt_tip
WHERE dislama_nedeni IS NULL AND alt_tip IS NOT NULL AND alt_tip <> 'residential';
UPDATE nufus.yapi y SET dislama_nedeni = d.neden
FROM tmp_dislama d
WHERE y.dislama_nedeni IS NULL AND d.geom && y.geom AND ST_Intersects(d.geom, ST_PointOnSurface(y.geom));
ALTER TABLE nufus.yapi ADD COLUMN konut_adayi boolean;
UPDATE nufus.yapi SET konut_adayi = (dislama_nedeni IS NULL);

-- 3) Dağıtım: kişi = mahalle nüfusu × (yapı taban alanı / mahalledeki konut adayı taban alanı) ----
ALTER TABLE nufus.yapi ADD COLUMN nufus double precision, ADD COLUMN nufus_18_alti double precision;
WITH toplam AS (
    SELECT mahalle_gid, sum(taban_m2) AS taban FROM nufus.yapi WHERE konut_adayi GROUP BY 1
)
UPDATE nufus.yapi y
SET nufus         = n.nufus_2025    * y.taban_m2 / t.taban,
    nufus_18_alti = n.nufus_18_alti * y.taban_m2 / t.taban
FROM toplam t, nufus.mahalle_nufus n
WHERE y.konut_adayi AND t.mahalle_gid = y.mahalle_gid AND n.osm_gid = y.mahalle_gid;
UPDATE nufus.yapi SET nufus = 0, nufus_18_alti = 0 WHERE nufus IS NULL;

-- Nokta katmanı (erişim alanıyla kesiştirme ve haritalama için; indeksli tablo, hızlı sorgu)
DROP TABLE IF EXISTS nufus.yapi_nokta;
CREATE TABLE nufus.yapi_nokta AS
SELECT gid, mahalle_gid, kaynak, taban_m2, nufus, nufus_18_alti,
       ST_PointOnSurface(geom)::geometry(Point, 5254) AS geom
FROM nufus.yapi WHERE konut_adayi;
ALTER TABLE nufus.yapi_nokta ADD PRIMARY KEY (gid);
CREATE INDEX ON nufus.yapi_nokta USING gist (geom);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('nufus.yapi', 'Bina tabanları + dasimetrik nüfus (konut adayı binalara dağıtılmış TÜİK 2025)',
  'Overture Maps Foundation, buildings teması (OSM + Microsoft ML Buildings), sürüm 2026-11-18.0',
  'https://docs.overturemaps.org/guides/buildings/', 'ODbL (OSM kaynaklı) / CDLA Permissive 2.0 (Microsoft)',
  '2026-11-18', 'overturemaps CLI ile kutu indirme (scripts/07) + sql/06', 'aylık sürüm',
  'konut adayı kuralı sql/06 başında; ağırlık = taban alanı')
ON CONFLICT (tablo_adi) DO UPDATE SET yukleme_tarihi = now(), notlar = EXCLUDED.notlar;

-- 4) Kontroller ---------------------------------------------------------------------------------
\echo '--- Yapı sayıları ve dışlama nedenleri ---'
SELECT coalesce(dislama_nedeni, '(konut adayı)') AS durum, count(*) AS yapi,
       round(sum(taban_m2) / 1e4) AS taban_ha
FROM nufus.yapi GROUP BY 1 ORDER BY 2 DESC;
\echo '--- Kaynak ---'
SELECT kaynak, count(*), count(*) FILTER (WHERE konut_adayi) AS konut_adayi FROM nufus.yapi GROUP BY 1;
\echo '--- Dağıtılan nüfus = mahalle nüfusu mu? (fark 0 olmalı) ---'
SELECT m.ilce_adi, sum(n.nufus_2025) AS tuik,
       round(sum(y.dagitilan)) AS dagitilan,
       count(*) FILTER (WHERE y.dagitilan IS NULL OR y.dagitilan = 0) AS konut_adayi_olmayan_mahalle
FROM nufus.mahalle m
JOIN nufus.mahalle_nufus n ON n.osm_gid = m.osm_gid
LEFT JOIN (SELECT mahalle_gid, sum(nufus) AS dagitilan FROM nufus.yapi GROUP BY 1) y ON y.mahalle_gid = m.osm_gid
GROUP BY 1 ORDER BY 1;
