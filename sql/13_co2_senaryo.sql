-- 13_co2_senaryo.sql — Aşama 4.7 CO₂ "eğer" senaryosu (tahmin değil, açık varsayımlı senaryo)
-- sql/08 (analiz.hat_metro) sonrasında çalışır.
--   psql -h localhost -U postgres -d cbs_metro -f sql/13_co2_senaryo.sql
--
-- İki parça:
--  A) VERİYE DAYALI: otobüs ağının yeniden düzenlenmesi. Metro koridoru (300 m) içinde hafta içi günlük
--     otobüs-km = Σ (hat-yön koridor içi uzunluk × günlük sefer) — kendi tarife ve hat verimizden.
--       A1: paralel hatların (sınıf 1) koridor içi kısmı tamamen kalkar
--       A2: A1 + uzun ortak kesimli hatların (sınıf 2) koridor içi kısmının yarısı kalkar (hat istasyonda biter)
--     Otobüs emisyonu: dizel 2,51 kg CO₂e/L (VCA 2024) × 35–45 L/100 km (12 m kent içi dizel otobüs için tipik
--     aralık; VARSAYIM, Kocaeli filosunun yakıt verisi açık değil; filoda CNG/elektrikli araçlar da var).
--  B) "EĞER" SENARYOSU: günde N otomobil yolculuğu (tek yön) metroya geçerse.
--     N = resmî günlük kapasite 330.000 yolcunun (Bakanlık, Şubat 2025) %3'ü / %6'sı ≈ 10.000 / 20.000 → VARSAYIM.
--     Ortalama yolculuk uzunluğu L = 5 / 10 km (hat 15,4 km) → VARSAYIM.
--     Otomobil: 0,17 kg CO₂e/km (DEFRA 2025 ortalama otomobil 0,177; benzinli 0,181, dizel 0,173; Energy Saving Trust).
--  Metronun kendi elektrik emisyonu: metro zaten çalışacağından ek yolcunun ek emisyonu ≈ 0 alındı (marjinal
--  yaklaşım). Referans: Türkiye elektrik üretimi 0,442 tCO₂e/MWh (ETKB 2022). Metro yolcu-km enerjisi için güvenilir
--  tek değer bulunamadı → sistem toplam emisyonu hesaplanmadı.
--  Yıllık = hafta içi × 250 gün (hafta sonu dışarıda: temkinli).

DROP TABLE IF EXISTS analiz.co2_senaryo CASCADE;
CREATE TABLE analiz.co2_senaryo AS
WITH km AS (
    SELECT sum(koridor_ici_m / 1000.0 * gunluk_sefer) FILTER (WHERE sinif LIKE '1%') AS paralel_km,
           sum(koridor_ici_m / 1000.0 * gunluk_sefer) FILTER (WHERE sinif LIKE '2%') AS ortak_km
    FROM analiz.hat_metro
), a AS (
    SELECT 'A1 paralel hatlar koridorda kalkar' AS senaryo, paralel_km AS gunluk_km FROM km
    UNION ALL
    SELECT 'A2 A1 + uzun ortak kesimin yarısı', paralel_km + 0.5 * ortak_km FROM km
)
SELECT 'A otobüs ağı (veriye dayalı)' AS parca, senaryo,
       round(gunluk_km) AS gunluk_arac_km,
       round(gunluk_km * 0.35 * 2.51 * 250 / 1000) AS ton_yil_alt,
       round(gunluk_km * 0.45 * 2.51 * 250 / 1000) AS ton_yil_ust
FROM a
UNION ALL
SELECT 'B otomobilden metroya (eğer)',
       format('N = %s yolculuk/gün, L = %s km', to_char(n, 'FM999G999'), l),
       n * l,
       round(n * l * 0.17 * 250 / 1000), round(n * l * 0.17 * 250 / 1000)
FROM (VALUES (10000, 5), (10000, 10), (20000, 5), (20000, 10)) v(n, l);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES ('analiz.co2_senaryo', 'CO₂ "eğer" senaryosu: otobüs ağı düzenlemesi (veriye dayalı) + otomobilden metroya geçiş (varsayım)',
        'türetilmiş: analiz.hat_metro; DEFRA/EST 2025, VCA 2024, ETKB 2022 faktörleri', NULL, 'türetilmiş', '2026-12-15',
        'sql/13_co2_senaryo.sql', 'analiz değiştikçe',
        'tahmin değil senaryo; otobüs yakıtı 35–45 L/100 km ve N, L varsayım; metro marjinal emisyonu 0')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

SELECT * FROM analiz.co2_senaryo;
