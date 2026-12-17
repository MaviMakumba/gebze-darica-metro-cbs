-- 01_osm_tablolari.sql — Aşama 2.1 / 3.1
-- ham.osm_* tablolarından (WGS84, OSM etiket yapısında) analiz tablolarını üretir:
-- hepsi TUREF/TM30 (EPSG:5254), Türkçe ve anlamlı sütun adlarıyla.
-- Tekrar çalıştırılabilir (DROP ... IF EXISTS).
-- psql -h localhost -U postgres -d cbs_metro -f sql/01_osm_tablolari.sql

CREATE EXTENSION IF NOT EXISTS hstore;

---------------------------------------------------------------------------
-- NÜFUS ŞEMASI: ilçe ve mahalle sınırları
---------------------------------------------------------------------------
DROP TABLE IF EXISTS nufus.ilce CASCADE;
CREATE TABLE nufus.ilce AS
SELECT gid AS osm_gid, name AS ilce_adi,
       ST_Multi(ST_CollectionExtract(ST_Transform(ST_MakeValid(geom), 5254), 3))::geometry(MultiPolygon, 5254) AS geom
FROM ham.osm_idari_sinir
-- Çayırova 15.12.2026'da eklendi: Akse Sapağı, Adliye ve Yenikent istasyonlarının yürüme erişim
-- alanları Çayırova'ya taşıyor (Yenikent'in 15 dk alanının %61'i). Metro Darıca ve Gebze'de;
-- Çayırova "etki alanı" olarak analize katılıyor.
WHERE admin_level = '6' AND name IN ('Darıca', 'Gebze', 'Çayırova');
ALTER TABLE nufus.ilce ADD PRIMARY KEY (osm_gid);

-- Çalışma alanı: üç ilçenin birleşimi + 500 m tampon. Bir kez hesaplanır; ham tablolardaki
-- (WGS84) mekânsal indeksten yararlanmak için WGS84 kopyası da tutulur.
DROP TABLE IF EXISTS nufus.calisma_alani CASCADE;
CREATE TABLE nufus.calisma_alani AS
SELECT ST_Multi(ST_Union(geom))::geometry(MultiPolygon, 5254) AS geom,
       ST_Transform(ST_Buffer(ST_Union(geom), 500), 4326) AS geom_tampon_wgs
FROM nufus.ilce;

DROP TABLE IF EXISTS nufus.mahalle CASCADE;
CREATE TABLE nufus.mahalle AS
SELECT m.gid AS osm_gid,
       i.ilce_adi,
       m.name AS mahalle_adi,
       -- TÜİK tablosuyla eşleştirme anahtarı: "Mahallesi" eki atılmış, büyük harf
       upper(trim(regexp_replace(m.name, '\s+Mahallesi$', '')) COLLATE "tr-TR-x-icu") AS esles_adi,
       ST_Multi(ST_CollectionExtract(ST_Transform(ST_MakeValid(m.geom), 5254), 3))::geometry(MultiPolygon, 5254) AS geom
FROM ham.osm_idari_sinir m
JOIN nufus.ilce i ON ST_Within(ST_PointOnSurface(ST_Transform(m.geom, 5254)), i.geom)
WHERE m.admin_level = '8';
ALTER TABLE nufus.mahalle ADD PRIMARY KEY (osm_gid);
ALTER TABLE nufus.mahalle ADD COLUMN alan_km2 numeric GENERATED ALWAYS AS (round((ST_Area(geom) / 1e6)::numeric, 3)) STORED;
CREATE INDEX ON nufus.mahalle USING gist (geom);

-- Binalar: yalnızca çalışma alanı (Darıca + Gebze + Çayırova) içinde
DROP TABLE IF EXISTS nufus.bina CASCADE;
CREATE TABLE nufus.bina AS
SELECT b.gid AS osm_gid,
       b.building AS bina_tipi,
       NULLIF(regexp_replace(b.building_levels, '[^0-9].*$', ''), '')::int AS kat_sayisi,
       ST_Multi(ST_CollectionExtract(ST_Transform(ST_MakeValid(b.geom), 5254), 3))::geometry(MultiPolygon, 5254) AS geom
FROM ham.osm_multipolygons b
WHERE b.building IS NOT NULL
  AND EXISTS (SELECT 1 FROM nufus.calisma_alani c
              WHERE b.geom && c.geom_tampon_wgs
                -- geçersiz halkalarda hata vermemesi için zarfın merkezi kullanılır
                AND ST_Intersects(ST_Transform(ST_Centroid(ST_Envelope(b.geom)), 5254), c.geom));
ALTER TABLE nufus.bina ADD PRIMARY KEY (osm_gid);
ALTER TABLE nufus.bina ADD COLUMN taban_alani_m2 numeric GENERATED ALWAYS AS (round(ST_Area(geom)::numeric, 1)) STORED;
CREATE INDEX ON nufus.bina USING gist (geom);

---------------------------------------------------------------------------
-- ULAŞIM ŞEMASI: metro
---------------------------------------------------------------------------
DROP TABLE IF EXISTS ulasim.metro_hat CASCADE;
CREATE TABLE ulasim.metro_hat AS
SELECT ref AS hat_kodu, name AS hat_adi,
       CASE WHEN ref = 'M1' THEN 'insaat' ELSE 'planlanan' END AS durum,
       ST_Multi(ST_Transform(geom, 5254))::geometry(MultiLineString, 5254) AS geom
FROM ham.osm_multilinestrings
WHERE (ref = 'M1' AND name ILIKE '%Darıca%') OR name ILIKE 'M1B%';

-- İstasyon sırası Darıca Sahil (1) -> OSB (11). OSM ilişki üyelik sırası GeoPackage'a
-- taşınmadığı için sıra, OSM'deki hat güzergahı ve haberlerdeki liste kontrol edilerek elle verildi.
DROP TABLE IF EXISTS ulasim.metro_istasyon CASCADE;
CREATE TABLE ulasim.metro_istasyon AS
SELECT array_position(ARRAY['Darıca Sahil', 'Darıca Cumhuriyet Meydanı', 'Farabi Devlet Hastanesi',
         'Gebze Gar', 'Fatih Devlet Hastanesi', 'Gebze Kent Meydanı', 'Stadyum', 'Akse Sapağı',
         'Adliye', 'Yenikent', 'Organize Sanayi Bölgesi'], p.name) AS sira,
       p.gid AS osm_gid, p.name AS istasyon_adi,
       (p.other_tags::hstore) -> 'wikidata' AS wikidata,
       ST_Transform(p.geom, 5254)::geometry(Point, 5254) AS geom
FROM ham.osm_points p
WHERE (p.other_tags::hstore) -> 'construction:station' = 'subway';
ALTER TABLE ulasim.metro_istasyon ADD PRIMARY KEY (osm_gid);
-- Aktarma ve önemli bağlantı bilgisi (kaynak: Wikipedia/haberler, bkz. ADIM_GUNLUGU)
ALTER TABLE ulasim.metro_istasyon ADD COLUMN aktarma text;
UPDATE ulasim.metro_istasyon SET aktarma = 'Marmaray (Gebze istasyonu)' WHERE istasyon_adi = 'Gebze Gar';
UPDATE ulasim.metro_istasyon SET aktarma = 'Planlanan M1B Adliye–Sabiha Gökçen' WHERE istasyon_adi = 'Adliye';
CREATE INDEX ON ulasim.metro_istasyon USING gist (geom);

---------------------------------------------------------------------------
-- ULAŞIM: yaya yol ağı (pgRouting için Aşama 3.2'de topolojisi kurulacak)
---------------------------------------------------------------------------
DROP TABLE IF EXISTS ulasim.yol CASCADE;
CREATE TABLE ulasim.yol AS
SELECT l.gid AS osm_gid, l.name AS yol_adi, l.highway AS yol_tipi,
       ST_Transform(l.geom, 5254)::geometry(LineString, 5254) AS geom
FROM ham.osm_lines l
WHERE l.highway IS NOT NULL
  -- yayaların kullanamadığı yollar dışarıda
  AND l.highway NOT IN ('motorway', 'motorway_link', 'trunk_link', 'construction', 'proposed',
                        'raceway', 'bus_guideway', 'abandoned', 'platform')
  AND coalesce(l.foot, '') <> 'no'
  AND coalesce(l.access, '') NOT IN ('private', 'no')
  AND EXISTS (SELECT 1 FROM nufus.calisma_alani c
              WHERE l.geom && c.geom_tampon_wgs AND ST_Intersects(l.geom, c.geom_tampon_wgs));
ALTER TABLE ulasim.yol ADD PRIMARY KEY (osm_gid);
CREATE INDEX ON ulasim.yol USING gist (geom);

---------------------------------------------------------------------------
-- POI ŞEMASI: eğitim ve sağlık (OSM'de hem nokta hem alan olarak bulunabiliyor)
---------------------------------------------------------------------------
DROP TABLE IF EXISTS poi.tesis CASCADE;
CREATE TABLE poi.tesis AS
WITH aday AS (
  SELECT 'n' || gid AS osm_kimlik, name, amenity,
         (other_tags::hstore) -> 'isced:level' AS isced, ST_Transform(geom, 5254) AS g
  FROM ham.osm_points
  WHERE amenity IN ('school', 'kindergarten', 'college', 'university', 'hospital', 'clinic',
                    'doctors', 'community_centre', 'arts_centre', 'library', 'theatre')
  UNION ALL
  SELECT 'a' || gid, name, amenity, (other_tags::hstore) -> 'isced:level',
         ST_Transform(ST_PointOnSurface(ST_MakeValid(geom)), 5254)
  FROM ham.osm_multipolygons
  WHERE amenity IN ('school', 'kindergarten', 'college', 'university', 'hospital', 'clinic',
                    'doctors', 'community_centre', 'arts_centre', 'library', 'theatre')
)
SELECT osm_kimlik, name AS tesis_adi, amenity AS osm_tipi,
       CASE WHEN amenity IN ('school', 'kindergarten', 'college', 'university') THEN 'egitim'
            WHEN amenity IN ('hospital', 'clinic', 'doctors') THEN 'saglik'
            ELSE 'kultur' END AS kategori,
       CASE amenity WHEN 'kindergarten' THEN 'anaokulu' WHEN 'school' THEN 'okul'
            WHEN 'college' THEN 'yuksekokul' WHEN 'university' THEN 'universite'
            WHEN 'hospital' THEN 'hastane' WHEN 'clinic' THEN 'klinik/ASM'
            WHEN 'doctors' THEN 'muayenehane' ELSE amenity END AS alt_tip,
       g::geometry(Point, 5254) AS geom
FROM aday a
WHERE EXISTS (SELECT 1 FROM nufus.calisma_alani c WHERE ST_Intersects(a.g, c.geom));
ALTER TABLE poi.tesis ADD PRIMARY KEY (osm_kimlik);
CREATE INDEX ON poi.tesis USING gist (geom);

---------------------------------------------------------------------------
-- META: veri envanteri kayıtları
---------------------------------------------------------------------------
INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('nufus.ilce', 'Darıca, Gebze ve Çayırova (etki alanı) ilçe sınırları', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + kesim', 'nadiren', 'admin_level=6'),
 ('nufus.mahalle', 'Mahalle sınırları', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + kesim', 'yıllık kontrol', 'admin_level=8; TÜİK nüfusu esles_adi ile bağlanır'),
 ('nufus.bina', 'Bina tabanları', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + kesim', 'yıllık', 'dasimetrik nüfus dağıtımında kullanılır'),
 ('ulasim.metro_hat', 'M1 Darıca–Gebze OSB (inşaat) ve M1B (planlanan) hatları', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + kesim', 'metro açılınca', 'durum sütunu açılışta güncellenecek'),
 ('ulasim.metro_istasyon', 'M1 metro istasyonları (11)', 'OpenStreetMap + Wikidata', 'https://www.wikidata.org', 'ODbL / CC0', '2026-12-13', 'indirme + uydu ile kontrol', 'metro açılınca', 'construction:station=subway'),
 ('ulasim.yol', 'Yayaların kullanabildiği yol ağı', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + filtre', 'yıllık', 'otoyol, özel ve yaya yasak yollar hariç'),
 ('poi.tesis', 'Eğitim, sağlık ve kültür tesisleri', 'OpenStreetMap (Geofabrik)', 'https://download.geofabrik.de/europe/turkey.html', 'ODbL', '2026-12-13', 'indirme + filtre', 'yıllık', 'MEB listesi ile karşılaştırılacak')
ON CONFLICT (tablo_adi) DO UPDATE SET yukleme_tarihi = now(), notlar = EXCLUDED.notlar;
