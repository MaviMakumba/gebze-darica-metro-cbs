-- 08_otobus_metro.sql — Aşama 4.5 Otobüs–metro bütünleşmesi
-- sql/02 (otobüs tabloları), sql/04 (yaya ağı), sql/05 (erişim) ve sql/06 (yapı nüfusu) sonrasında çalışır.
-- sql/02 otobüs tablolarını CASCADE ile sildiğinden yeni hat eklendiğinde bu dosya da yeniden çalıştırılmalı.
--   psql -h localhost -U postgres -d cbs_metro -f sql/08_otobus_metro.sql
--
-- Yöntem:
--  1) Metro koridoru: OSM M1 çizgisinin istasyon dizisine 300 m'den yakın parçaları (ana hat; OSB'nin
--     1,5 km ötesindeki depo parçaları dışarıda) ve bunların 300 m tamponu.
--  2) Aktarma durağı: istasyona ağ üzerinden en çok 5 dk (300 sn) yürüme mesafesindeki otobüs durağı.
--     4.3'teki istasyon süreleri (analiz.erisim_dugum) kullanılır. Duraklar ve yapılar ağa istasyonlarla
--     aynı kuralla bağlanır (sql/04 madde 5: en yakın düğüm ya da en yakın yolun iki ucu, kısa olan).
--  3) Hat sınıfı (hat-yön başına), aktarma durağı olan istasyon sayısı ve koridor içi uzunluğa göre:
--       1 paralel            : ≥3 istasyon ve hattın ≥%50'si koridorda → metroyu tekrarlıyor, yeniden düzenlenmeli
--       2 uzun ortak kesim   : ≥3 istasyon ve koridorda ≥5 km (ama <%50) → ortak kesim kısaltılıp hat istasyonda
--                              bitirilebilir (uzun hattın geri kalanı başka yere hizmet ediyor)
--       3 kısmen paralel     : ≥2 istasyon ve koridorda ≥3 km
--       4 besleyici          : en az bir istasyona aktarma, kısa ortak kesim
--       5 metroya dokunmuyor : hiçbir istasyona 5 dk yürüme içinde durağı yok
--     Oran tek başına yanıltıcı: 30 km'lik bir hat 13 km metroyu tekrarlasa da oranı %43 kalır.
--  4) Sefer sıklığı: hafta içi 07–09 ve 17–19 arasında hattın ilk durağından kalkan sefer sayısı
--     (e-komobil yalnızca ilk durak kalkışını veriyor; ara duraklara geçiş saati yok).
--  5) Yapı bağlantısı: her konut adayı yapıdan 5 dk yürüme içindeki duraklar (ağ üzerinden). Yapı 15 dk
--     yürüme alanında değilse, bu duraklardan geçip DAHA SONRA bir aktarma durağına varan hat-yönlerin
--     sabah sefer toplamı bağlantı kalitesini verir. Eşikler TCQSM (3. baskı) sıklık hizmet düzeyinden:
--     ≤15 dk aralık (2 saatte ≥8 sefer) sık, 16–30 dk (4–7) orta, >30 dk (1–3) seyrek.

\timing on

DROP TABLE IF EXISTS tmp_ana;
CREATE TEMP TABLE tmp_ana AS
SELECT bilesen FROM ulasim.yaya_dugum GROUP BY 1 ORDER BY count(*) DESC LIMIT 1;

-- 1) Metro ekseni ve 300 m koridor ------------------------------------------------------------
DROP TABLE IF EXISTS analiz.metro_koridor CASCADE;
CREATE TABLE analiz.metro_koridor AS
WITH i AS (SELECT ST_MakeLine(geom ORDER BY sira) AS g FROM ulasim.metro_istasyon),
     p AS (SELECT (ST_Dump(geom)).geom AS g FROM ulasim.metro_hat WHERE hat_kodu = 'M1')
SELECT 300 AS genislik_m,
       ST_Multi(ST_Union(p.g))::geometry(MultiLineString, 5254) AS eksen,
       ST_Multi(ST_Buffer(ST_Union(p.g), 300))::geometry(MultiPolygon, 5254) AS geom
FROM p, i
WHERE ST_Distance(p.g, i.g) < 300;

-- 2) Duraklar → ana yaya ağı ve aktarma durakları --------------------------------------------
--    İstasyonlarla aynı kural (sql/04): en yakın düğüm (kuş uçuşu) ya da en yakın yola izdüşüp yolun iki
--    ucu; hangisi kısaysa. Aynı yol parçası üzerindeki iki nokta arasında yol boyunca doğrudan yürünür.
DROP TABLE IF EXISTS analiz.durak_dugum CASCADE;
CREATE TABLE analiz.durak_dugum AS
SELECT d.durak_id, n.id AS dugum_id, n.m AS dugum_m,
       k.id AS kenar_id, k.kesir, k.dik_m AS kenar_m, k.source, k.target, k.uzunluk_m
FROM ulasim.otobus_durak d
CROSS JOIN LATERAL (
    SELECT y.id, ST_Distance(y.geom, d.geom) AS m FROM ulasim.yaya_dugum y
    WHERE y.bilesen = (SELECT bilesen FROM tmp_ana)
    ORDER BY y.geom <-> d.geom LIMIT 1) n
CROSS JOIN LATERAL (
    SELECT e.id, e.source, e.target, e.uzunluk_m,
           ST_Distance(e.geom, d.geom) AS dik_m, ST_LineLocatePoint(e.geom, d.geom) AS kesir
    FROM ulasim.yaya_kenar e WHERE e.ana_ag
    ORDER BY e.geom <-> d.geom LIMIT 1) k;
ALTER TABLE analiz.durak_dugum ADD PRIMARY KEY (durak_id);
-- Yola 150 m'den uzak duraklar (Dilovası, Tuzla, İzmit yönü) yaya ağının dışında: hesaba katılmaz.

DROP TABLE IF EXISTS tmp_durak_uc;
CREATE TEMP TABLE tmp_durak_uc AS       -- durak başına 3 giriş düğümü ve düğüme yürüme süresi (sn)
SELECT durak_id, dugum_id AS dugum, dugum_m / 1.25 AS ofset FROM analiz.durak_dugum WHERE kenar_m <= 150
UNION ALL
SELECT durak_id, source, (kenar_m + kesir * uzunluk_m) / 1.25 FROM analiz.durak_dugum WHERE kenar_m <= 150
UNION ALL
SELECT durak_id, target, (kenar_m + (1 - kesir) * uzunluk_m) / 1.25 FROM analiz.durak_dugum WHERE kenar_m <= 150;
CREATE INDEX ON tmp_durak_uc (dugum);

DROP TABLE IF EXISTS analiz.aktarma_duragi CASCADE;
CREATE TABLE analiz.aktarma_duragi AS
WITH aday AS (
    SELECT e.istasyon_sira, u.durak_id, e.sure_sn + u.ofset AS sn
    FROM tmp_durak_uc u JOIN analiz.erisim_dugum e ON e.dugum_id = u.dugum
    UNION ALL                            -- istasyon ve durak aynı yol parçasında
    SELECT i.sira, d.durak_id,
           (i.kenar_mesafe_m + d.kenar_m + abs(i.kesir - d.kesir) * d.uzunluk_m) / 1.25
    FROM ulasim.istasyon_dugum i JOIN analiz.durak_dugum d ON d.kenar_id = i.kenar_id AND d.kenar_m <= 150
)
SELECT istasyon_sira, durak_id, round(min(sn)::numeric) AS yurume_sn
FROM aday GROUP BY istasyon_sira, durak_id
HAVING min(sn) <= 300;
ALTER TABLE analiz.aktarma_duragi ADD PRIMARY KEY (istasyon_sira, durak_id);

-- 3) Hat-yön sefer sıklığı (hafta içi) ---------------------------------------------------------
DROP TABLE IF EXISTS analiz.hat_sefer_ozet CASCADE;
CREATE TABLE analiz.hat_sefer_ozet AS
SELECT hat_kodu, yon,
       count(*) AS gunluk_sefer,
       count(*) FILTER (WHERE kalkis_saati >= '07:00' AND kalkis_saati < '09:00') AS sabah_sefer,
       count(*) FILTER (WHERE kalkis_saati >= '17:00' AND kalkis_saati < '19:00') AS aksam_sefer,
       min(kalkis_saati) AS ilk_sefer, max(kalkis_saati) AS son_sefer
FROM ulasim.otobus_sefer
WHERE gun_tipi = 'hafta_ici'
GROUP BY hat_kodu, yon;
ALTER TABLE analiz.hat_sefer_ozet ADD COLUMN kaynak text DEFAULT 'kendi yönü';
-- Sitede saat tablosu boş olan yönler (15.12: 520 dönüş, sayfa güncelleme 05.10.2026) için karşı yönün
-- sefer sayıları kullanılır: giden otobüs geri döner. Saatleri olmadığından ilk/son sefer boş bırakılır.
INSERT INTO analiz.hat_sefer_ozet (hat_kodu, yon, gunluk_sefer, sabah_sefer, aksam_sefer, kaynak)
SELECT h.hat_kodu, h.yon, k.gunluk_sefer, k.sabah_sefer, k.aksam_sefer, 'karşı yönden'
FROM ulasim.otobus_hat h
JOIN analiz.hat_sefer_ozet k ON k.hat_kodu = h.hat_kodu AND k.yon = 1 - h.yon
WHERE NOT EXISTS (SELECT 1 FROM analiz.hat_sefer_ozet o WHERE o.hat_kodu = h.hat_kodu AND o.yon = h.yon);
ALTER TABLE analiz.hat_sefer_ozet ADD PRIMARY KEY (hat_kodu, yon);

-- 4) Hat-yön ile metro ilişkisi ---------------------------------------------------------------
DROP TABLE IF EXISTS analiz.hat_metro CASCADE;
CREATE TABLE analiz.hat_metro AS
WITH ist AS (            -- hat-yönün aktarma durağından geçtiği istasyonlar (ilk geçiş sırası)
    SELECT hd.hat_kodu, hd.yon, a.istasyon_sira, min(hd.sira) AS ilk_sira, max(hd.sira) AS son_sira
    FROM ulasim.otobus_hat_durak hd
    JOIN analiz.aktarma_duragi a USING (durak_id)
    GROUP BY hd.hat_kodu, hd.yon, a.istasyon_sira
), ist_ozet AS (
    SELECT ist.hat_kodu, ist.yon, count(*) AS istasyon_sayisi,
           string_agg(s.istasyon_adi, ' → ' ORDER BY ist.ilk_sira) AS istasyonlar,
           max(ist.son_sira) AS son_aktarma_sira
    FROM ist JOIN ulasim.metro_istasyon s ON s.sira = ist.istasyon_sira
    GROUP BY ist.hat_kodu, ist.yon
), olcu AS (
    SELECT h.hat_kodu, h.yon, h.hat_adi, h.durak_sayisi, h.geom,
           ST_Length(h.geom) AS uzunluk_m,
           ST_Length(ST_Intersection(h.geom, k.geom)) AS koridor_ici_m
    FROM ulasim.otobus_hat h CROSS JOIN analiz.metro_koridor k
)
SELECT o.hat_kodu, o.yon, o.hat_adi, o.durak_sayisi,
       round(o.uzunluk_m::numeric) AS uzunluk_m,
       round(o.koridor_ici_m::numeric) AS koridor_ici_m,
       round((o.koridor_ici_m / nullif(o.uzunluk_m, 0))::numeric, 2) AS paralel_oran,
       coalesce(io.istasyon_sayisi, 0) AS istasyon_sayisi,
       io.istasyonlar, io.son_aktarma_sira,
       s.gunluk_sefer, s.sabah_sefer, s.aksam_sefer,
       round(120.0 / nullif(s.sabah_sefer, 0), 1) AS sabah_aralik_dk,
       round(120.0 / nullif(s.aksam_sefer, 0), 1) AS aksam_aralik_dk,
       CASE WHEN coalesce(io.istasyon_sayisi, 0) = 0 THEN '5 metroya dokunmuyor'
            WHEN io.istasyon_sayisi >= 3 AND o.koridor_ici_m / o.uzunluk_m >= 0.5 THEN '1 paralel: yeniden düzenleme adayı'
            WHEN io.istasyon_sayisi >= 3 AND o.koridor_ici_m >= 5000 THEN '2 uzun ortak kesim: kısaltma adayı'
            WHEN io.istasyon_sayisi >= 2 AND o.koridor_ici_m >= 3000 THEN '3 kısmen paralel'
            ELSE '4 besleyici'
       END AS sinif,
       o.geom
FROM olcu o
LEFT JOIN ist_ozet io USING (hat_kodu, yon)
LEFT JOIN analiz.hat_sefer_ozet s USING (hat_kodu, yon);
ALTER TABLE analiz.hat_metro ADD PRIMARY KEY (hat_kodu, yon);

-- 5) İstasyon başına aktarma özeti --------------------------------------------------------------
DROP TABLE IF EXISTS analiz.istasyon_aktarma CASCADE;
CREATE TABLE analiz.istasyon_aktarma AS
WITH hy AS (             -- istasyona aktarma durağı olan hat-yönler (tekil)
    SELECT DISTINCT a.istasyon_sira, hd.hat_kodu, hd.yon
    FROM analiz.aktarma_duragi a JOIN ulasim.otobus_hat_durak hd USING (durak_id)
)
SELECT s.sira AS istasyon_sira, s.istasyon_adi,
       (SELECT count(*) FROM analiz.aktarma_duragi a WHERE a.istasyon_sira = s.sira) AS durak_sayisi,
       (SELECT min(yurume_sn) FROM analiz.aktarma_duragi a WHERE a.istasyon_sira = s.sira) AS en_yakin_durak_sn,
       count(DISTINCT hy.hat_kodu) AS hat_sayisi,
       coalesce(sum(o.sabah_sefer), 0) AS sabah_sefer,      -- 07–09, iki yön toplamı
       round(coalesce(sum(o.sabah_sefer), 0) / 2.0) AS sabah_sefer_saat,
       string_agg(DISTINCT hy.hat_kodu, ' ' ORDER BY hy.hat_kodu) AS hatlar,
       s.geom
FROM ulasim.metro_istasyon s
LEFT JOIN hy ON hy.istasyon_sira = s.sira
LEFT JOIN analiz.hat_sefer_ozet o ON o.hat_kodu = hy.hat_kodu AND o.yon = hy.yon
GROUP BY s.sira, s.istasyon_adi, s.geom;
ALTER TABLE analiz.istasyon_aktarma ADD PRIMARY KEY (istasyon_sira);

-- 6) Yapıdan metroya bağlantı ------------------------------------------------------------------
DROP TABLE IF EXISTS tmp_yapi_ag;
CREATE TEMP TABLE tmp_yapi_ag AS
SELECT y.gid, n.id AS dugum_id, n.m AS dugum_m,
       k.id AS kenar_id, k.kesir, k.dik_m AS kenar_m, k.source, k.target, k.uzunluk_m
FROM nufus.yapi_nokta y
CROSS JOIN LATERAL (
    SELECT d.id, ST_Distance(d.geom, y.geom) AS m FROM ulasim.yaya_dugum d
    WHERE d.bilesen = (SELECT bilesen FROM tmp_ana)
    ORDER BY d.geom <-> y.geom LIMIT 1) n
CROSS JOIN LATERAL (
    SELECT e.id, e.source, e.target, e.uzunluk_m,
           ST_Distance(e.geom, y.geom) AS dik_m, ST_LineLocatePoint(e.geom, y.geom) AS kesir
    FROM ulasim.yaya_kenar e WHERE e.ana_ag
    ORDER BY e.geom <-> y.geom LIMIT 1) k;
CREATE INDEX ON tmp_yapi_ag (kenar_id);

DROP TABLE IF EXISTS tmp_yapi_uc;
CREATE TEMP TABLE tmp_yapi_uc AS
SELECT gid, dugum_id AS dugum, dugum_m / 1.25 AS ofset FROM tmp_yapi_ag
UNION ALL SELECT gid, source, (kenar_m + kesir * uzunluk_m) / 1.25 FROM tmp_yapi_ag
UNION ALL SELECT gid, target, (kenar_m + (1 - kesir) * uzunluk_m) / 1.25 FROM tmp_yapi_ag;
CREATE INDEX ON tmp_yapi_uc (dugum);

-- Duraklardan 5 dk yürüme (ağ üzerinden, yönsüz); her durağın 3 giriş düğümünden
DROP TABLE IF EXISTS tmp_durak_erisim;
CREATE TEMP TABLE tmp_durak_erisim AS
SELECT u.durak_id, r.node AS dugum_id, min(r.agg_cost + u.ofset) AS sure_sn
FROM pgr_drivingDistance(
        'SELECT id, source, target, cost, reverse_cost FROM ulasim.yaya_kenar WHERE ana_ag',
        (SELECT array_agg(DISTINCT dugum) FROM tmp_durak_uc WHERE ofset < 300),
        300, false) r
JOIN tmp_durak_uc u ON u.dugum = r.start_vid
WHERE r.agg_cost + u.ofset <= 300
GROUP BY u.durak_id, r.node;
CREATE INDEX ON tmp_durak_erisim (dugum_id);

DROP TABLE IF EXISTS tmp_yapi_durak;
CREATE TEMP TABLE tmp_yapi_durak AS
WITH aday AS (
    SELECT yu.gid, de.durak_id, de.sure_sn + yu.ofset AS sn
    FROM tmp_yapi_uc yu JOIN tmp_durak_erisim de ON de.dugum_id = yu.dugum
    UNION ALL                            -- yapı ve durak aynı yol parçasında
    SELECT ya.gid, d.durak_id, (ya.kenar_m + d.kenar_m + abs(ya.kesir - d.kesir) * d.uzunluk_m) / 1.25
    FROM tmp_yapi_ag ya JOIN analiz.durak_dugum d ON d.kenar_id = ya.kenar_id AND d.kenar_m <= 150
)
SELECT gid, durak_id, min(sn) AS sure_sn FROM aday GROUP BY gid, durak_id HAVING min(sn) <= 300;
CREATE INDEX ON tmp_yapi_durak (gid);

DROP TABLE IF EXISTS analiz.yapi_metro_baglanti CASCADE;
CREATE TABLE analiz.yapi_metro_baglanti AS
WITH bagli_hat AS (      -- binilen duraktan sonra bir aktarma durağına varan hat-yönler
    SELECT DISTINCT yd.gid, hd.hat_kodu, hd.yon
    FROM tmp_yapi_durak yd
    JOIN ulasim.otobus_hat_durak hd USING (durak_id)
    JOIN analiz.hat_metro hm USING (hat_kodu, yon)
    WHERE hd.sira < hm.son_aktarma_sira
), ozet AS (
    SELECT b.gid, count(DISTINCT b.hat_kodu) AS hat_sayisi, sum(coalesce(s.sabah_sefer, 0)) AS sabah_sefer
    FROM bagli_hat b LEFT JOIN analiz.hat_sefer_ozet s USING (hat_kodu, yon)
    GROUP BY b.gid
), k15 AS (SELECT geom FROM analiz.erisim_koridor WHERE dakika = 15)
SELECT y.gid, y.mahalle_gid, y.nufus, y.nufus_18_alti,
       ST_Intersects(y.geom, k15.geom) AS yurume_15dk,
       EXISTS (SELECT 1 FROM tmp_yapi_durak t WHERE t.gid = y.gid) AS durak_5dk,
       coalesce(o.hat_sayisi, 0) AS hat_sayisi,
       coalesce(o.sabah_sefer, 0) AS sabah_sefer,
       CASE WHEN ST_Intersects(y.geom, k15.geom)        THEN '1 yürüme (≤15 dk)'
            WHEN coalesce(o.sabah_sefer, 0) >= 8          THEN '2 otobüs: sık (≤15 dk)'
            WHEN coalesce(o.sabah_sefer, 0) >= 4          THEN '3 otobüs: orta (16–30 dk)'
            WHEN coalesce(o.sabah_sefer, 0) >= 1          THEN '4 otobüs: seyrek (>30 dk)'
            WHEN EXISTS (SELECT 1 FROM tmp_yapi_durak t WHERE t.gid = y.gid)
                                                          THEN '5 durak var, metroya gitmiyor'
            ELSE '6 durak yok (5 dk)'
       END AS baglanti,
       y.geom
FROM nufus.yapi_nokta y
CROSS JOIN k15
LEFT JOIN ozet o USING (gid);
ALTER TABLE analiz.yapi_metro_baglanti ADD PRIMARY KEY (gid);
CREATE INDEX ON analiz.yapi_metro_baglanti USING gist (geom);

-- 6b) 4.6 (sql/11) için kalıcı kopyalar: yapı → durak (≤5 dk) ve yapı → istasyon (≤15 dk) yürüme süreleri
DROP TABLE IF EXISTS analiz.yapi_durak CASCADE;
CREATE TABLE analiz.yapi_durak AS
SELECT gid, durak_id, round(sure_sn::numeric) AS sure_sn FROM tmp_yapi_durak;
CREATE INDEX ON analiz.yapi_durak (gid);
CREATE INDEX ON analiz.yapi_durak (durak_id);

DROP TABLE IF EXISTS analiz.yapi_uc CASCADE;  -- yapının ağa giriş düğümleri ve düğüme yürüme (sn)
CREATE TABLE analiz.yapi_uc AS SELECT gid, dugum, ofset FROM tmp_yapi_uc;
CREATE INDEX ON analiz.yapi_uc (dugum);

DROP TABLE IF EXISTS analiz.yapi_istasyon CASCADE;
CREATE TABLE analiz.yapi_istasyon AS     -- yapı ile istasyon (giriş alanı dahil) arası ağ yürümesi, ≤15 dk
SELECT yu.gid, e.istasyon_sira, round(min(yu.ofset + e.sure_sn)::numeric) AS sure_sn
FROM tmp_yapi_uc yu JOIN analiz.erisim_dugum e ON e.dugum_id = yu.dugum
GROUP BY yu.gid, e.istasyon_sira
HAVING min(yu.ofset + e.sure_sn) <= 900;
ALTER TABLE analiz.yapi_istasyon ADD PRIMARY KEY (gid, istasyon_sira);

-- 7) Mahalle başına besleme ihtiyacı ------------------------------------------------------------
DROP TABLE IF EXISTS analiz.mahalle_besleme CASCADE;
CREATE TABLE analiz.mahalle_besleme AS
SELECT m.osm_gid, m.ilce_adi, m.mahalle_adi,
       round(sum(b.nufus)) AS nufus,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '1%'), 0)) AS yurume,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '2%'), 0)) AS otobus_sik,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '3%'), 0)) AS otobus_orta,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '4%'), 0)) AS otobus_seyrek,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '5%'), 0)) AS metroya_gitmiyor,
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti LIKE '6%'), 0)) AS durak_yok,
       -- besleme ihtiyacı: yürüme alanı dışında ve sık/orta otobüs bağlantısı olmayanlar
       round(coalesce(sum(b.nufus) FILTER (WHERE b.baglanti ~ '^[456]'), 0)) AS besleme_ihtiyaci,
       round((100 * coalesce(sum(b.nufus) FILTER (WHERE b.baglanti ~ '^[456]'), 0)
              / nullif(sum(b.nufus), 0))::numeric, 1) AS besleme_ihtiyaci_pct,
       m.geom
FROM nufus.mahalle m
JOIN analiz.yapi_metro_baglanti b ON b.mahalle_gid = m.osm_gid
GROUP BY m.osm_gid, m.ilce_adi, m.mahalle_adi, m.geom;
ALTER TABLE analiz.mahalle_besleme ADD PRIMARY KEY (osm_gid);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('analiz.hat_metro', 'Hat-yön başına metro koridoru (300 m) içi uzunluk payı, aktarma istasyonları, 07–09/17–19 sefer sayısı ve sınıf',
  'türetilmiş: ulasim.otobus_* + ulasim.metro_hat + analiz.erisim_dugum', NULL, 'türetilmiş', '2026-12-15',
  'sql/08_otobus_metro.sql', 'otobüs verisi değiştikçe',
  'hat geometrisi duraklar arası düz çizgi; sefer saatleri yalnızca ilk durak kalkışı'),
 ('analiz.yapi_metro_baglanti', 'Konut adayı yapı başına metroya bağlantı türü (yürüme / otobüs sıklığı / yok)',
  'türetilmiş: nufus.yapi_nokta + yaya ağı + otobüs hatları', NULL, 'türetilmiş', '2026-12-15',
  'sql/08_otobus_metro.sql', 'otobüs verisi değiştikçe',
  'durağa 5 dk ağ yürümesi; hat binilen duraktan sonra aktarma durağına varmalı; TCQSM sıklık eşikleri'),
 ('analiz.mahalle_besleme', 'Mahalle başına metroya bağlantı türlerine göre nüfus ve besleme ihtiyacı',
  'türetilmiş: analiz.yapi_metro_baglanti', NULL, 'türetilmiş', '2026-12-15',
  'sql/08_otobus_metro.sql', 'otobüs verisi değiştikçe', 'besleme ihtiyacı = 15 dk dışında ve sabah aralığı >30 dk ya da bağlantı yok')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- 8) Kontroller ---------------------------------------------------------------------------------
SELECT round(ST_Length(eksen)) AS eksen_m, round((ST_Area(geom) / 1e6)::numeric, 2) AS koridor_km2 FROM analiz.metro_koridor;
SELECT count(*) AS durak, count(*) FILTER (WHERE kenar_m <= 150) AS ag_icinde FROM analiz.durak_dugum;
SELECT sinif, count(*) AS hat_yon, count(DISTINCT hat_kodu) AS hat FROM analiz.hat_metro GROUP BY 1 ORDER BY 2 DESC;
-- nüfus toplamı korunmalı (yapi_nokta toplamı ile aynı)
SELECT round(sum(nufus)) AS baglanti_toplam, (SELECT round(sum(nufus)) FROM nufus.yapi_nokta) AS yapi_toplam,
       (SELECT round(sum(nufus)) FROM analiz.mahalle_besleme) AS mahalle_toplam
FROM analiz.yapi_metro_baglanti;
SELECT baglanti, round(sum(nufus)) AS nufus, round((100 * sum(nufus) / sum(sum(nufus)) OVER ())::numeric, 1) AS pct
FROM analiz.yapi_metro_baglanti GROUP BY 1 ORDER BY 1;
