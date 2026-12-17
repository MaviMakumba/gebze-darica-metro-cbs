-- 02_ekomobil.sql — Aşama 1.4 / 2.2
-- scripts/04_ekomobil_ayikla.py çıktısı olan CSV'leri PostGIS'e yükler ve otobüs tablolarını kurar.
-- Yeni hat eklendikçe: önce python betiği, sonra bu dosya (proje kök klasöründen):
--   python -I scripts/04_ekomobil_ayikla.py
--   psql -h localhost -U postgres -d cbs_metro -f sql/02_ekomobil.sql

-- 1) Ham CSV'ler (değiştirilmeden)
DROP TABLE IF EXISTS ham.ekomobil_durak;
CREATE TABLE ham.ekomobil_durak (hat_kodu text, yon int, sira int, durak_adi text, durak_id text,
                                 enlem double precision, boylam double precision, hat_adi text, kaynak_dosya text);
\copy ham.ekomobil_durak FROM 'veri/ham/ekomobil/hat_duraklari.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

DROP TABLE IF EXISTS ham.ekomobil_sefer;
CREATE TABLE ham.ekomobil_sefer (hat_kodu text, yon int, gun_tipi text, sefer_no int, kalkis_saati text,
                                 not_renk text, not_aciklama text, kaynak_dosya text);
\copy ham.ekomobil_sefer FROM 'veri/ham/ekomobil/hat_seferleri.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

-- 2) Durak (tekil): aynı durak birden çok hatta geçer
DROP TABLE IF EXISTS ulasim.otobus_durak CASCADE;
CREATE TABLE ulasim.otobus_durak AS
SELECT durak_id,
       min(durak_adi) AS durak_adi,
       count(DISTINCT hat_kodu) AS hat_sayisi,
       string_agg(DISTINCT upper(hat_kodu), ', ' ORDER BY upper(hat_kodu)) AS hatlar,
       ST_Transform(ST_SetSRID(ST_MakePoint(avg(boylam), avg(enlem)), 4326), 5254)::geometry(Point, 5254) AS geom
FROM ham.ekomobil_durak
GROUP BY durak_id;
ALTER TABLE ulasim.otobus_durak ADD PRIMARY KEY (durak_id);

-- 2b) Konum düzeltmeleri: veri kalitesi kontrolünde bulunan kaynak hataları.
--     Ham veri değiştirilmez; düzeltmeler gerekçesiyle ayrı bir dosyada tutulur.
DROP TABLE IF EXISTS meta.durak_konum_duzeltme;
CREATE TABLE meta.durak_konum_duzeltme (durak_id text PRIMARY KEY, yeni_enlem double precision,
                                        yeni_boylam double precision, gerekce text);
\copy meta.durak_konum_duzeltme FROM 'veri/duzeltme/durak_konum_duzeltme.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')
ALTER TABLE ulasim.otobus_durak ADD COLUMN konum_duzeltildi boolean DEFAULT false;
UPDATE ulasim.otobus_durak d
SET geom = ST_Transform(ST_SetSRID(ST_MakePoint(k.yeni_boylam, k.yeni_enlem), 4326), 5254),
    konum_duzeltildi = true
FROM meta.durak_konum_duzeltme k WHERE k.durak_id = d.durak_id;
CREATE INDEX ON ulasim.otobus_durak USING gist (geom);

-- 2c) Hat dizisi düzeltmeleri: bazı hatların durak listesinde başka yerdeki bir durağın kimliği geçiyor
--     (komşuları birkaç yüz metre arayla dururken tek durak kilometrelerce uzağa sıçrıyor). Durağın konumu
--     doğru olduğundan (başka hatlarda tutarlı) konum değil, yalnızca o hattın o sıradaki kaydı dışlanır.
DROP TABLE IF EXISTS meta.hat_durak_dislama;
CREATE TABLE meta.hat_durak_dislama (hat_kodu text, yon int, sira int, durak_id text, gerekce text,
                                     PRIMARY KEY (hat_kodu, yon, sira));
\copy meta.hat_durak_dislama FROM 'veri/duzeltme/hat_durak_dislama.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

-- 3) Hat–durak ilişkisi (hangi hat hangi duraktan kaçıncı sırada geçiyor)
DROP TABLE IF EXISTS ulasim.otobus_hat_durak CASCADE;
CREATE TABLE ulasim.otobus_hat_durak AS
SELECT DISTINCT ON (e.hat_kodu, e.yon, e.sira) upper(e.hat_kodu) AS hat_kodu, e.yon, e.sira, e.durak_id
FROM ham.ekomobil_durak e
WHERE NOT EXISTS (SELECT 1 FROM meta.hat_durak_dislama x
                  WHERE upper(x.hat_kodu) = upper(e.hat_kodu) AND x.yon = e.yon AND x.sira = e.sira AND x.durak_id = e.durak_id)
ORDER BY e.hat_kodu, e.yon, e.sira;
ALTER TABLE ulasim.otobus_hat_durak ADD PRIMARY KEY (hat_kodu, yon, sira);
ALTER TABLE ulasim.otobus_hat_durak ADD FOREIGN KEY (durak_id) REFERENCES ulasim.otobus_durak (durak_id);

-- 4) Hat (yön bazında). Geometri şimdilik durakları sırayla birleştiren çizgi ("durak dizisi");
--    Aşama 3'te yol ağı üzerinden gerçek güzergaha oturtulacak.
DROP TABLE IF EXISTS ulasim.otobus_hat CASCADE;
CREATE TABLE ulasim.otobus_hat AS
SELECT hd.hat_kodu, hd.yon,
       (SELECT min(hat_adi) FROM ham.ekomobil_durak e WHERE upper(e.hat_kodu) = hd.hat_kodu AND e.yon = hd.yon) AS hat_adi,
       count(*) AS durak_sayisi,
       ST_MakeLine(d.geom ORDER BY hd.sira)::geometry(LineString, 5254) AS geom
FROM ulasim.otobus_hat_durak hd JOIN ulasim.otobus_durak d USING (durak_id)
GROUP BY hd.hat_kodu, hd.yon;
ALTER TABLE ulasim.otobus_hat ADD PRIMARY KEY (hat_kodu, yon);
ALTER TABLE ulasim.otobus_hat ADD COLUMN uzunluk_km numeric GENERATED ALWAYS AS (round((ST_Length(geom) / 1000)::numeric, 2)) STORED;

-- 5) Seferler
DROP TABLE IF EXISTS ulasim.otobus_sefer CASCADE;
CREATE TABLE ulasim.otobus_sefer AS
SELECT upper(hat_kodu) AS hat_kodu, yon, gun_tipi, sefer_no, kalkis_saati::time AS kalkis_saati,
       NULLIF(not_aciklama, '') AS sefer_notu
FROM ham.ekomobil_sefer;
ALTER TABLE ulasim.otobus_sefer ADD PRIMARY KEY (hat_kodu, yon, gun_tipi, sefer_no);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('ulasim.otobus_durak', '67 hattın durakları (ID, ad, koordinat); Darıca, Gebze, Çayırova ve bağlantılı hatlar', 'Kocaeli BB e-komobil (yolcu bilgilendirme sayfaları)', 'https://e-komobil.com', 'kamuya açık bilgi; akademik kullanım', '2026-12-15', 'elle: sayfalar tarayıcıda kaydedildi, betikle ayıklandı', 'hat değişikliğinde (UKOME kararları)', 'otomatik veri çekme yapılmadı (robots.txt)'),
 ('ulasim.otobus_hat', 'Hat güzergahları (yön bazında)', 'e-komobil durak dizisi', 'https://e-komobil.com', 'kamuya açık bilgi; akademik kullanım', '2026-12-15', 'durak sırasından türetildi', 'hat değişikliğinde', 'geometri şimdilik duraklar arası düz çizgi'),
 ('ulasim.otobus_sefer', 'Hafta içi / Cumartesi / Pazar kalkış saatleri', 'e-komobil hareket saatleri', 'https://e-komobil.com', 'kamuya açık bilgi; akademik kullanım', '2026-12-15', 'elle: sayfalar tarayıcıda kaydedildi, betikle ayıklandı', 'tarife değişikliğinde', 'sayfadaki güncelleme tarihleri hatta göre değişir; dizi düzeltmeleri meta.hat_durak_dislama')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, veri_tarihi = EXCLUDED.veri_tarihi,
                                      notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- Kontrol: dizide kalan sıçramalar (iki komşusuna da 2 km'den uzak, komşuları birbirine 3 kat daha yakın).
-- Boş dönmeli; dönen satır yeni bir dizi hatasıdır, veri/duzeltme/hat_durak_dislama.csv'ye eklenmeli.
WITH s AS (SELECT hd.hat_kodu, hd.yon, hd.sira, hd.durak_id, d.durak_adi, d.geom,
                  lag(d.geom) OVER w AS onceki, lead(d.geom) OVER w AS sonraki
           FROM ulasim.otobus_hat_durak hd JOIN ulasim.otobus_durak d USING (durak_id)
           WINDOW w AS (PARTITION BY hd.hat_kodu, hd.yon ORDER BY hd.sira))
SELECT hat_kodu, yon, sira, durak_id, durak_adi,
       round(ST_Distance(geom, onceki)::numeric) AS onceki_m, round(ST_Distance(geom, sonraki)::numeric) AS sonraki_m
FROM s
WHERE ST_Distance(geom, onceki) > 2000 AND ST_Distance(geom, sonraki) > 2000
  AND ST_Distance(onceki, sonraki) * 3 < least(ST_Distance(geom, onceki), ST_Distance(geom, sonraki));
