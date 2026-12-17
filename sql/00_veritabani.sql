-- 00_veritabani.sql — Aşama 0.4
-- Çalıştırma (postgres veritabanına bağlıyken):
--   psql -h localhost -U postgres -d postgres -f sql/00_veritabani.sql

CREATE DATABASE cbs_metro
  ENCODING 'UTF8'
  TEMPLATE template0;

\connect cbs_metro

CREATE EXTENSION IF NOT EXISTS postgis;      -- vektör geometri, mekânsal fonksiyonlar
CREATE EXTENSION IF NOT EXISTS postgis_raster; -- uydu/nüfus ızgarası gibi raster veriler

-- Veriyi konusuna göre şemalara ayırıyoruz (klasör gibi düşün):
CREATE SCHEMA IF NOT EXISTS ham;      -- kaynaktan geldiği haliyle yüklenen tablolar
CREATE SCHEMA IF NOT EXISTS ulasim;   -- metro, otobüs hatları, duraklar, yol ağı
CREATE SCHEMA IF NOT EXISTS nufus;    -- mahalle sınırları, nüfus, bina
CREATE SCHEMA IF NOT EXISTS poi;      -- okul, hastane, iş yeri, kültür
CREATE SCHEMA IF NOT EXISTS analiz;   -- analiz çıktıları
CREATE SCHEMA IF NOT EXISTS meta;     -- veri envanteri (kaynak, tarih, lisans)

-- Hocanın "konumsal veritabanı yönetimi" maddesi: her veri setinin kimliği burada.
CREATE TABLE IF NOT EXISTS meta.veri_envanteri (
  id            serial PRIMARY KEY,
  tablo_adi     text NOT NULL UNIQUE,    -- ör. ulasim.metro_istasyon
  aciklama      text,
  kaynak        text,                    -- ör. OpenStreetMap / Geofabrik
  kaynak_url    text,
  lisans        text,                    -- ör. ODbL
  veri_tarihi   date,                    -- verinin ait olduğu tarih
  yukleme_tarihi timestamptz DEFAULT now(),
  toplama_yontemi text,                  -- indirme / sayısallaştırma / saha / elle
  krs           integer DEFAULT 5254,    -- TUREF / TM30
  guncelleme_sikligi text,               -- ör. "metro açılınca", "yıllık (TÜİK)"
  notlar        text
);

CREATE EXTENSION IF NOT EXISTS pgrouting;   -- yol ağı üzerinde yürüme süresi (erişim alanı) analizleri
