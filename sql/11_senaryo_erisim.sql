-- 11_senaryo_erisim.sql — Aşama 4.6 Senaryo bazlı varış süresi: bugün (otobüs) ve metroyla
-- sql/08 sonrasında çalışır (analiz.yapi_durak, yapi_istasyon, yapi_uc, aktarma_duragi).
--   psql -h localhost -U postgres -d cbs_metro -f sql/11_senaryo_erisim.sql          (~10 dk)
--
-- Soru: Önemli varış noktalarına (OSB, Gebze Gar, Darıca Sahil, Stadyum, hastaneler, Gebze merkezi) ilgili gün ve
-- saat diliminde her yapıdan kapıdan kapıya kaç dakikada gidiliyor; metro bunu nasıl değiştiriyor?
-- Ölçü: kümülatif fırsat erişilebilirliği (30 / 45 dk içinde ulaşabilen nüfus) ve mahalle ortalama süresi.
-- Gerçek yolcu akışı (kaç kişi gidiyor) ÖLÇÜLMEZ: mobil hat / Kocaeli Kart verisi açık değil.
--
-- BUGÜN = en kısası: (a) varışa ağ üzerinden yürüme (≤45 dk)
--                    (b) yürüme (≤5 dk) + AKTARMASIZ tek otobüs + yürüme (≤5 dk)
--   Otobüs–otobüs aktarmalı yolculuklar hesaplanmadı (kapsam kararı: ağ genelinde aktarma modellemesi ağır bir
--   hesap). Bu kişiler "bugün aktarmasız ulaşamayan" olarak ayrı raporlanır; süre kazancı yalnızca bugün
--   aktarmasız ulaşabilenler için hesaplanır (bilinmeyen bugünkü süreyle karşılaştırma yapılmaz).
-- METROYLA = min(BUGÜN, başka bir istasyona yürüme (≤15 dk) ya da otobüs + metro + 1 dk perondan çıkış)
--   Otobüs + metro bir aktarmadır ama projenin konusu tam olarak bu bütünleşme; kişi metroyu ancak daha
--   kısaysa seçer (min).
--
-- Parametreler ve dayanakları:
--   • Otobüste geçen süre = durak dizisi boyunca mesafe / 16 km/sa. Moovit süresi ve durak sayısı bizim veriyle
--     tutan 14 hat-yönden kalibre (15,3–16,9 km/sa; toplam oran 16,0): veri/elle/moovit_kalibrasyon.csv
--   • Sefer aralığı = senaryo saat dilimindeki ilk durak kalkış sayısından (ara durakta aynı aralık varsayıldı).
--   • Bekleme, iki uç varyant (tek değer seçmek yerine aralık):
--       'rastgele'  : her binişte aralık/2 (yolcu durağa rastgele gelir; seyrek hatta üst sınır)
--       'tarifeli'  : ilk binişte bekleme yok (yolcu tarifeye / e-komobil canlı bilgisine bakıp çıkar),
--                     aktarmada aralık/2. Alt sınır.
--     Metro beklemesi iki varyantta da aralık/2 (sık hizmette yolcu tarifeye bakmaz).
--   • Metro: uçtan uca 19 dk (basında en sık) ya da 22 dk; sefer aralığı açıklanmadı → 5 / 10 dk.
--       iyimser = 19 dk + 5 dk aralık ; kötümser = 22 dk + 10 dk aralık. Yolculuk mesafe payıyla orantılı.
-- Varış noktası = istasyon noktası (OSB büyük bir alan: istasyondan fabrikaya iç ulaşım ve personel servisleri
-- hesaba katılmadı).

\timing on

-- 0) Senaryolar -----------------------------------------------------------------------------------
DROP TABLE IF EXISTS analiz.senaryo CASCADE;
CREATE TABLE analiz.senaryo (
    senaryo_id int PRIMARY KEY, ad text, istasyon_sira int, gun_tipi text,
    bas time, bit time, yon text CHECK (yon IN ('gidis', 'donus')), gerekce text);
INSERT INTO analiz.senaryo VALUES
 (1, 'OSB işe giriş',                            11, 'hafta_ici', '06:00', '09:00', 'gidis', 'vardiya girişleri 07–08'),
 (2, 'OSB iş çıkışı',                            11, 'hafta_ici', '16:00', '19:00', 'donus', 'vardiya çıkışları 17–18'),
 (3, 'Gebze Gar: Marmaray / YHT / Ada Ekspresi',  4, 'hafta_ici', '07:00', '20:00', 'gidis', 'gün boyu tren bağlantısı'),
 (4, 'Darıca Sahil: hafta sonu (yaz)',            1, 'pazar',     '12:00', '18:00', 'gidis', 'yazın sahile akış; tarife aralık ayı tarifesi'),
 (5, 'Stadyum: maç akşamı',                       7, 'cumartesi', '17:00', '20:00', 'gidis', 'akşam maçına geliş'),
 (6, 'Fatih Devlet Hastanesi: mesai',             5, 'hafta_ici', '08:00', '12:00', 'gidis', 'poliklinik saatleri'),
 (7, 'Farabi Devlet Hastanesi: mesai',            3, 'hafta_ici', '08:00', '12:00', 'gidis', 'poliklinik saatleri'),
 (8, 'Gebze merkez: işe / okula',                 6, 'hafta_ici', '07:00', '09:00', 'gidis', 'Darıca–Gebze aksı sabah zirvesi');

DROP TABLE IF EXISTS tmp_varyant;
CREATE TEMP TABLE tmp_varyant (bekleme text PRIMARY KEY, ilk numeric);   -- ilk binişte bekleme katsayısı
INSERT INTO tmp_varyant VALUES ('rastgele', 1), ('tarifeli', 0);

-- 1) Durak dizisi boyunca birikimli mesafe (km) ---------------------------------------------------
DROP TABLE IF EXISTS tmp_cum;
CREATE TEMP TABLE tmp_cum AS
SELECT hat_kodu, yon, sira, durak_id,
       sum(coalesce(ST_Distance(geom, onceki), 0)) OVER (PARTITION BY hat_kodu, yon ORDER BY sira) / 1000.0 AS km
FROM (SELECT hd.hat_kodu, hd.yon, hd.sira, hd.durak_id, o.geom,
             lag(o.geom) OVER (PARTITION BY hd.hat_kodu, hd.yon ORDER BY hd.sira) AS onceki
      FROM ulasim.otobus_hat_durak hd JOIN ulasim.otobus_durak o USING (durak_id)) x;
CREATE INDEX ON tmp_cum (durak_id);
CREATE INDEX ON tmp_cum (hat_kodu, yon, sira);

-- 2) Hat-yön ↔ istasyon: otobüste geçen süre + aktarma durağı–istasyon yürümesi (dk, bekleme hariç) ----
DROP TABLE IF EXISTS tmp_hat_ist;            -- gidiş: bin (i) → istasyonun aktarma durağında in (j>i)
CREATE TEMP TABLE tmp_hat_ist AS
SELECT c1.hat_kodu, c1.yon, c1.durak_id AS bin_durak, a.istasyon_sira,
       min((c2.km - c1.km) / 16.0 * 60 + a.yurume_sn / 60.0) AS dk
FROM tmp_cum c1
JOIN tmp_cum c2 ON c2.hat_kodu = c1.hat_kodu AND c2.yon = c1.yon AND c2.sira > c1.sira
JOIN analiz.aktarma_duragi a ON a.durak_id = c2.durak_id
GROUP BY 1, 2, 3, 4;
CREATE INDEX ON tmp_hat_ist (bin_durak);

DROP TABLE IF EXISTS tmp_ist_hat;            -- dönüş: istasyonun aktarma durağında bin (i) → in (j>i)
CREATE TEMP TABLE tmp_ist_hat AS
SELECT c2.hat_kodu, c2.yon, c2.durak_id AS in_durak, a.istasyon_sira,
       min(a.yurume_sn / 60.0 + (c2.km - c1.km) / 16.0 * 60) AS dk
FROM tmp_cum c1
JOIN analiz.aktarma_duragi a ON a.durak_id = c1.durak_id
JOIN tmp_cum c2 ON c2.hat_kodu = c1.hat_kodu AND c2.yon = c1.yon AND c2.sira > c1.sira
GROUP BY 1, 2, 3, 4;
CREATE INDEX ON tmp_ist_hat (in_durak);

-- 3) Senaryo başına hat-yön sefer aralığının yarısı (dk) -------------------------------------------
DROP TABLE IF EXISTS tmp_bekle;
CREATE TEMP TABLE tmp_bekle AS
WITH n AS (
    SELECT s.senaryo_id, h.hat_kodu, h.yon,
           (SELECT count(*) FROM ulasim.otobus_sefer o WHERE o.hat_kodu = h.hat_kodu AND o.yon = h.yon
               AND o.gun_tipi = s.gun_tipi AND o.kalkis_saati >= s.bas AND o.kalkis_saati < s.bit) AS kendi,
           (SELECT count(*) FROM ulasim.otobus_sefer o WHERE o.hat_kodu = h.hat_kodu AND o.yon = 1 - h.yon
               AND o.gun_tipi = s.gun_tipi AND o.kalkis_saati >= s.bas AND o.kalkis_saati < s.bit) AS karsi,
           (SELECT count(*) FROM ulasim.otobus_sefer o WHERE o.hat_kodu = h.hat_kodu AND o.yon = h.yon) AS kendi_toplam,
           extract(epoch FROM s.bit - s.bas) / 60 AS dilim_dk
    FROM analiz.senaryo s CROSS JOIN ulasim.otobus_hat h
)
SELECT senaryo_id, hat_kodu, yon,
       CASE WHEN kendi_toplam = 0 THEN karsi ELSE kendi END AS sefer,       -- saat tablosu boş yön: karşı yön (520)
       dilim_dk / nullif(CASE WHEN kendi_toplam = 0 THEN karsi ELSE kendi END, 0) / 2 AS yari_aralik
FROM n;
DELETE FROM tmp_bekle WHERE yari_aralik IS NULL;                                -- o dilimde sefer yok
CREATE INDEX ON tmp_bekle (senaryo_id, hat_kodu, yon);

-- 4) Yapı ↔ istasyon tek otobüsle: ilk biniş olarak (ilk) ve aktarma olarak (akt) iki süre --------------
--    gidiş: yapı → durak → otobüs → istasyon ; dönüş: istasyon → otobüs → durak → yapı
DROP TABLE IF EXISTS tmp_otobus_ist;
CREATE TEMP TABLE tmp_otobus_ist AS
WITH tek AS (
    SELECT s.senaryo_id, yd.gid, h.istasyon_sira, min(yd.sure_sn / 60.0 + h.dk) AS hareket,
           min(yd.sure_sn / 60.0 + h.dk + b.yari_aralik) AS hareket_bekle
    FROM analiz.senaryo s
    JOIN analiz.yapi_durak yd ON s.yon = 'gidis'
    JOIN tmp_hat_ist h ON h.bin_durak = yd.durak_id
    JOIN tmp_bekle b ON b.senaryo_id = s.senaryo_id AND b.hat_kodu = h.hat_kodu AND b.yon = h.yon
    GROUP BY 1, 2, 3
    UNION ALL
    SELECT s.senaryo_id, yd.gid, h.istasyon_sira, min(yd.sure_sn / 60.0 + h.dk),
           min(yd.sure_sn / 60.0 + h.dk + b.yari_aralik)
    FROM analiz.senaryo s
    JOIN analiz.yapi_durak yd ON s.yon = 'donus'
    JOIN tmp_ist_hat h ON h.in_durak = yd.durak_id
    JOIN tmp_bekle b ON b.senaryo_id = s.senaryo_id AND b.hat_kodu = h.hat_kodu AND b.yon = h.yon
    GROUP BY 1, 2, 3
)
SELECT t.senaryo_id, v.bekleme, t.gid, t.istasyon_sira,
       CASE WHEN v.ilk = 0 THEN t.hareket ELSE t.hareket_bekle END AS ilk_dk,   -- yolculuğun ilk aracıysa
       t.hareket_bekle AS akt_dk                                                 -- aktarma olarak binilirse
FROM tek t CROSS JOIN tmp_varyant v;
CREATE INDEX ON tmp_otobus_ist (senaryo_id, bekleme, gid);

-- 4c) Varış istasyonuna ağ üzerinden yürüme, 45 dk'ya kadar ------------------------------------------
DROP TABLE IF EXISTS tmp_yurume45;
CREATE TEMP TABLE tmp_yurume45 AS
WITH dd AS (
    SELECT b.istasyon_sira, r.node, min(r.agg_cost + b.ofset_sn) AS sn
    FROM analiz.istasyon_baslangic b
    CROSS JOIN LATERAL pgr_drivingDistance(
        'SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar WHERE ana_ag',
        b.dugum_id, 2700 - b.ofset_sn, false) r
    WHERE b.istasyon_sira IN (SELECT DISTINCT istasyon_sira FROM analiz.senaryo)
    GROUP BY 1, 2
)
SELECT dd.istasyon_sira, u.gid, min(u.ofset + dd.sn) / 60.0 AS dk
FROM dd JOIN analiz.yapi_uc u ON u.dugum = dd.node
GROUP BY 1, 2 HAVING min(u.ofset + dd.sn) <= 2700;
CREATE INDEX ON tmp_yurume45 (istasyon_sira, gid);

-- 5) Metro: istasyonlar arası mesafe payı --------------------------------------------------------------
DROP TABLE IF EXISTS tmp_metro;
CREATE TEMP TABLE tmp_metro AS
WITH c AS (SELECT sira, sum(coalesce(ST_Distance(geom, onceki), 0)) OVER (ORDER BY sira) AS m
           FROM (SELECT sira, geom, lag(geom) OVER (ORDER BY sira) AS onceki FROM ulasim.metro_istasyon) x)
SELECT a.sira AS o, b.sira AS d, abs(a.m - b.m) / (SELECT max(m) FROM c) AS pay
FROM c a CROSS JOIN c b WHERE a.sira <> b.sira;

-- 6) Yapı başına süreler -----------------------------------------------------------------------------
DROP TABLE IF EXISTS analiz.senaryo_yapi CASCADE;
CREATE TABLE analiz.senaryo_yapi AS
WITH metro_erisim AS (   -- yapı ↔ başka istasyon: yürüme (≤15 dk) ya da otobüs (gidişte ilk araç, dönüşte aktarma)
    SELECT senaryo_id, bekleme, gid, istasyon_sira, min(dk) AS dk FROM (
        SELECT s.senaryo_id, v.bekleme, y.gid, y.istasyon_sira, y.sure_sn / 60.0 AS dk
        FROM analiz.senaryo s CROSS JOIN tmp_varyant v CROSS JOIN analiz.yapi_istasyon y
        UNION ALL
        SELECT o.senaryo_id, o.bekleme, o.gid, o.istasyon_sira,
               CASE WHEN s.yon = 'gidis' THEN o.ilk_dk ELSE o.akt_dk END
        FROM tmp_otobus_ist o JOIN analiz.senaryo s USING (senaryo_id)) u
    GROUP BY 1, 2, 3, 4
), dogrudan AS (         -- varış istasyonuna yürüme (≤45 dk) ya da aktarmasız otobüs (ilk araç)
    SELECT senaryo_id, bekleme, gid, min(dk) AS dk FROM (
        SELECT s.senaryo_id, v.bekleme, w.gid, w.dk
        FROM analiz.senaryo s CROSS JOIN tmp_varyant v
        JOIN tmp_yurume45 w ON w.istasyon_sira = s.istasyon_sira
        UNION ALL
        SELECT o.senaryo_id, o.bekleme, o.gid, o.ilk_dk
        FROM tmp_otobus_ist o JOIN analiz.senaryo s ON s.senaryo_id = o.senaryo_id AND o.istasyon_sira = s.istasyon_sira) u
    GROUP BY 1, 2, 3
), metro AS (            -- metro beklemesi: yarım aralık (5 / 10 dk aralık)
    SELECT e.senaryo_id, e.bekleme, e.gid,
           min(e.dk + 2.5 + 19 * m.pay + 1) AS iyimser,
           min(e.dk + 5.0 + 22 * m.pay + 1) AS kotumser
    FROM metro_erisim e JOIN analiz.senaryo s USING (senaryo_id)
    JOIN tmp_metro m ON m.o = e.istasyon_sira AND m.d = s.istasyon_sira
    GROUP BY 1, 2, 3
)
SELECT s.senaryo_id, v.bekleme, y.gid, y.mahalle_gid, y.nufus,
       round(d.dk::numeric, 1) AS bugun_dk,                         -- yürüme ya da aktarmasız otobüs
       round(least(d.dk, m.iyimser)::numeric, 1) AS metro_iyimser_dk,
       round(least(d.dk, m.kotumser)::numeric, 1) AS metro_kotumser_dk
FROM analiz.senaryo s
CROSS JOIN tmp_varyant v
CROSS JOIN nufus.yapi_nokta y
LEFT JOIN dogrudan d ON d.senaryo_id = s.senaryo_id AND d.bekleme = v.bekleme AND d.gid = y.gid
LEFT JOIN metro m    ON m.senaryo_id = s.senaryo_id AND m.bekleme = v.bekleme AND m.gid = y.gid
WHERE y.nufus > 0;
ALTER TABLE analiz.senaryo_yapi ADD PRIMARY KEY (senaryo_id, bekleme, gid);

-- 7) Özetler ------------------------------------------------------------------------------------------
DROP TABLE IF EXISTS analiz.senaryo_ozet CASCADE;
CREATE TABLE analiz.senaryo_ozet AS
SELECT s.senaryo_id, s.ad, y.bekleme, round(sum(y.nufus)) AS nufus,
       round(sum(y.nufus) FILTER (WHERE bugun_dk <= 30)) AS bugun_30,
       round(sum(y.nufus) FILTER (WHERE metro_iyimser_dk <= 30)) AS metro_iyi_30,
       round(sum(y.nufus) FILTER (WHERE metro_kotumser_dk <= 30)) AS metro_kotu_30,
       round(sum(y.nufus) FILTER (WHERE bugun_dk <= 45)) AS bugun_45,
       round(sum(y.nufus) FILTER (WHERE metro_iyimser_dk <= 45)) AS metro_iyi_45,
       round(sum(y.nufus) FILTER (WHERE metro_kotumser_dk <= 45)) AS metro_kotu_45,
       round((sum(y.nufus * bugun_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL))::numeric, 1) AS bugun_ort,
       round((sum(y.nufus * metro_kotumser_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL))::numeric, 1) AS metro_kotu_ort,
       round((sum(y.nufus * metro_iyimser_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL))::numeric, 1) AS metro_iyi_ort,
       round(sum(y.nufus) FILTER (WHERE bugun_dk IS NULL)) AS bugun_aktarmasiz_ulasamayan,
       round(sum(y.nufus) FILTER (WHERE metro_kotumser_dk IS NULL)) AS metroyla_da_ulasamayan
FROM analiz.senaryo s JOIN analiz.senaryo_yapi y USING (senaryo_id)
GROUP BY s.senaryo_id, s.ad, y.bekleme;
ALTER TABLE analiz.senaryo_ozet ADD PRIMARY KEY (senaryo_id, bekleme);

DROP TABLE IF EXISTS analiz.senaryo_mahalle CASCADE;
CREATE TABLE analiz.senaryo_mahalle AS
SELECT y.senaryo_id, y.bekleme, m.osm_gid, m.ilce_adi, m.mahalle_adi, round(sum(y.nufus)) AS nufus,
       -- ortalamalar bugün ulaşabilen nüfus üzerinden (metro ile aynı kişiler); kapsama ayrı sütunda
       round((sum(y.nufus * bugun_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / nullif(sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL), 0))::numeric, 1) AS bugun_ort_dk,
       round((sum(y.nufus * metro_kotumser_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / nullif(sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL), 0))::numeric, 1) AS metro_kotu_ort_dk,
       round((sum(y.nufus * metro_iyimser_dk) FILTER (WHERE bugun_dk IS NOT NULL)
              / nullif(sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL), 0))::numeric, 1) AS metro_iyi_ort_dk,
       round((100 * sum(y.nufus) FILTER (WHERE bugun_dk IS NOT NULL) / sum(y.nufus))::numeric) AS bugun_kapsam_pct,
       round((100 * sum(y.nufus) FILTER (WHERE metro_kotumser_dk IS NOT NULL) / sum(y.nufus))::numeric) AS metro_kapsam_pct,
       m.geom
FROM analiz.senaryo_yapi y JOIN nufus.mahalle m ON m.osm_gid = y.mahalle_gid
GROUP BY y.senaryo_id, y.bekleme, m.osm_gid, m.ilce_adi, m.mahalle_adi, m.geom;
ALTER TABLE analiz.senaryo_mahalle ADD COLUMN kazanc_kotu_dk numeric GENERATED ALWAYS AS (bugun_ort_dk - metro_kotu_ort_dk) STORED;
ALTER TABLE analiz.senaryo_mahalle ADD COLUMN kazanc_iyi_dk numeric GENERATED ALWAYS AS (bugun_ort_dk - metro_iyi_ort_dk) STORED;
ALTER TABLE analiz.senaryo_mahalle ADD PRIMARY KEY (senaryo_id, bekleme, osm_gid);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('analiz.senaryo_yapi', 'Senaryo (varış + gün + saat dilimi) ve bekleme varyantı başına yapıdan kapıdan kapıya süre',
  'türetilmiş: otobüs tarifesi + yaya ağı + Moovit hız kalibrasyonu + metro resmî süre', NULL, 'türetilmiş',
  '2026-12-15', 'sql/11_senaryo_erisim.sql', 'veri değiştikçe',
  'bugün: yürüme ya da aktarmasız otobüs; metro: yürüme/otobüs + metro; 16 km/sa; metro 19/22 dk, 5/10 dk aralık; bekleme rastgele / tarifeli'),
 ('analiz.senaryo_mahalle', 'Senaryo başına mahalle ortalama süresi, kapsama ve kazanç', 'türetilmiş: analiz.senaryo_yapi',
  NULL, 'türetilmiş', '2026-12-15', 'sql/11_senaryo_erisim.sql', 'veri değiştikçe', 'ortalama nüfus ağırlıklı')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- 8) Kontroller ---------------------------------------------------------------------------------------
-- nüfus toplamı her senaryo/varyantta aynı olmalı (812.804)
SELECT senaryo_id, bekleme, nufus, bugun_30, metro_kotu_30, metro_iyi_30, bugun_45, metro_kotu_45,
       bugun_ort, metro_kotu_ort, metro_iyi_ort, bugun_aktarmasiz_ulasamayan, metroyla_da_ulasamayan
FROM analiz.senaryo_ozet ORDER BY senaryo_id, bekleme;
