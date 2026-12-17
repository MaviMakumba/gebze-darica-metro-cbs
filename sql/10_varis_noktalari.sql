-- 10_varis_noktalari.sql — Aşama 4.4 ek: istasyon çevresindeki varış noktaları (işyeri / dükkân / hizmet)
-- Önce: python -I scripts/09_overture_yer.py   (veri/islenmis/overture_yer.csv)
--   psql -h localhost -U postgres -d cbs_metro -f sql/10_varis_noktalari.sql   (proje kök klasöründen)
--
-- Soru: "İnsanlar nereye gidiyor?" Konut nüfusu (4.4) istasyonun KAYNAK tarafını, işletme noktaları
-- VARIŞ tarafını gösterir. Bir istasyonun 15 dk alanındaki işletme sayısı / nüfus oranı istasyonun
-- konut mu, merkez mi karakterli olduğunu ayırır.
--
-- Veri: Overture Maps places 2026-11-18.0 (kaynak çoğunlukla Meta işletme sayfaları, ayrıca Foursquare,
-- Microsoft, AllThePlaces; lisans CDLA-Permissive-2.0).
-- Sınırlılık: tüketiciye dönük işletmeler (dükkân, kafe, hizmet) iyi, fabrikalar ve kamu işyerleri zayıf
-- temsil edilir → OSB'nin iş yeri ağırlığı olduğundan düşük görünür. Nokta sayısı ≠ çalışan sayısı.
-- Güven eşiği: Overture her noktaya 0–1 "confidence" verir. Tek bir eşik seçmek yerine tümü ve ≥0,5
-- birlikte raporlanır (duyarlılık).

\timing on
\encoding UTF8

DROP TABLE IF EXISTS ham.overture_yer;
CREATE TABLE ham.overture_yer (id text PRIMARY KEY, ad text, temel_kategori text, ust_kategori text,
                               alt_kategori text, guven numeric, durum text, kaynak text, lon float8, lat float8);
\copy ham.overture_yer FROM 'veri/islenmis/overture_yer.csv' WITH (FORMAT csv, HEADER true, NULL '')

DROP TABLE IF EXISTS poi.varis CASCADE;
CREATE TABLE poi.varis AS
SELECT id, ad, temel_kategori, ust_kategori, guven,
       CASE ust_kategori
            WHEN 'services_and_business'     THEN 'iş ve hizmet'
            WHEN 'lifestyle_services'        THEN 'iş ve hizmet'
            WHEN 'shopping'                  THEN 'alışveriş'
            WHEN 'food_and_drink'            THEN 'yeme-içme'
            WHEN 'education'                 THEN 'eğitim'
            WHEN 'health_care'               THEN 'sağlık'
            WHEN 'community_and_government'  THEN 'kamu ve topluluk'
            WHEN 'sports_and_recreation'     THEN 'kültür-spor-eğlence'
            WHEN 'arts_and_entertainment'    THEN 'kültür-spor-eğlence'
            WHEN 'cultural_and_historic'     THEN 'kültür-spor-eğlence'
            WHEN 'lodging'                   THEN 'konaklama'
       END AS grup,
       ST_Transform(ST_SetSRID(ST_MakePoint(lon, lat), 4326), 5254)::geometry(Point, 5254) AS geom
FROM ham.overture_yer
WHERE coalesce(durum, '') <> 'permanently_closed'
  -- dışarıda: coğrafi varlıklar (plaj, tepe), ulaşım (durak, otopark, kiralama), kategorisi boş olanlar
  AND ust_kategori IN ('services_and_business','lifestyle_services','shopping','food_and_drink','education',
                       'health_care','community_and_government','sports_and_recreation','arts_and_entertainment',
                       'cultural_and_historic','lodging');
ALTER TABLE poi.varis ADD PRIMARY KEY (id);
CREATE INDEX ON poi.varis USING gist (geom);
-- çalışma alanı dışını at
DELETE FROM poi.varis v WHERE NOT EXISTS (SELECT 1 FROM nufus.calisma_alani c WHERE ST_Intersects(c.geom, v.geom));

-- İstasyon başına 10 / 15 dk yürüme alanında varış noktası -------------------------------------------
DROP TABLE IF EXISTS analiz.istasyon_varis CASCADE;
CREATE TABLE analiz.istasyon_varis AS
SELECT e.istasyon_sira, e.istasyon_adi, e.dakika,
       count(v.id) AS varis_tumu,
       count(v.id) FILTER (WHERE v.guven >= 0.5) AS varis_guven05,
       count(v.id) FILTER (WHERE v.grup = 'iş ve hizmet') AS is_hizmet,
       count(v.id) FILTER (WHERE v.grup = 'alışveriş') AS alisveris,
       count(v.id) FILTER (WHERE v.grup = 'yeme-içme') AS yeme_icme,
       count(v.id) FILTER (WHERE v.grup IN ('eğitim', 'sağlık', 'kamu ve topluluk')) AS kamu_egitim_saglik,
       count(v.id) FILTER (WHERE v.grup IN ('kültür-spor-eğlence', 'konaklama')) AS kultur_konaklama,
       ie.nufus,
       round(1000.0 * count(v.id) / nullif(ie.nufus, 0), 1) AS varis_bin_kisi,
       round(1000.0 * count(v.id) FILTER (WHERE v.guven >= 0.5) / nullif(ie.nufus, 0), 1) AS varis_bin_kisi_g05
FROM analiz.erisim_alani e
LEFT JOIN poi.varis v ON ST_Intersects(v.geom, e.geom)
LEFT JOIN analiz.istasyon_etki ie ON ie.istasyon_sira = e.istasyon_sira AND ie.dakika = e.dakika
WHERE e.dakika IN (10, 15)
GROUP BY e.istasyon_sira, e.istasyon_adi, e.dakika, ie.nufus;
ALTER TABLE analiz.istasyon_varis ADD PRIMARY KEY (istasyon_sira, dakika);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('poi.varis', 'İşletme / hizmet noktaları (varış noktası), 9 Türkçe grup',
  'Overture Maps places (Meta, Foursquare, Microsoft, AllThePlaces)', 'https://overturemaps.org',
  'CDLA-Permissive-2.0', '2026-11-18', 'overturemaps CLI + scripts/09_overture_yer.py + sql/10', 'aylık sürüm',
  'tüketiciye dönük işletmeler ağırlıklı; fabrika ve kamu işyeri az; nokta sayısı çalışan sayısı değildir'),
 ('analiz.istasyon_varis', 'İstasyon 10/15 dk yürüme alanında varış noktası sayısı ve 1.000 kişi başına oran',
  'türetilmiş: poi.varis + analiz.erisim_alani + analiz.istasyon_etki', NULL, 'türetilmiş', '2026-11-18',
  'sql/10_varis_noktalari.sql', 'veri değiştikçe', 'güven eşiği duyarlılığı: tümü ve ≥0,5')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- Kontroller ---------------------------------------------------------------------------------------
SELECT grup, count(*) AS tumu, count(*) FILTER (WHERE guven >= 0.5) AS guven05 FROM poi.varis GROUP BY 1 ORDER BY 2 DESC;
-- 15 dk koridorundaki pay (nüfus payı %38,5 ile karşılaştırılır)
SELECT round(100.0 * count(*) FILTER (WHERE ST_Intersects(v.geom, k.geom)) / count(*), 1) AS koridor_pay_tumu,
       round(100.0 * count(*) FILTER (WHERE ST_Intersects(v.geom, k.geom) AND guven >= 0.5)
             / count(*) FILTER (WHERE guven >= 0.5), 1) AS koridor_pay_g05
FROM poi.varis v, analiz.erisim_koridor k WHERE k.dakika = 15;
SELECT istasyon_sira, istasyon_adi, varis_tumu, varis_guven05, nufus, varis_bin_kisi, varis_bin_kisi_g05,
       rank() OVER (ORDER BY varis_bin_kisi DESC) AS sira_tumu, rank() OVER (ORDER BY varis_bin_kisi_g05 DESC) AS sira_g05
FROM analiz.istasyon_varis WHERE dakika = 15 ORDER BY istasyon_sira;
