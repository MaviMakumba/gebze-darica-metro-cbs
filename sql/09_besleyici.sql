-- 09_besleyici.sql — Aşama 4.5 (b) Besleyici hat önerisi
-- sql/08 sonrasında çalışır.  psql -h localhost -U postgres -d cbs_metro -f sql/09_besleyici.sql
--
-- Yöntem (kural tabanlı, her adımın gerekçesi belgeler/ADIM_GUNLUGU.md 4.5b):
--  1) Metroya bağlantısı zayıf yapılar: 15 dk yürüme dışında VE (seyrek otobüs / durak var ama metroya
--     gitmiyor / 5 dk içinde durak yok)  → sql/08 sınıf 4, 5, 6.
--  2) Kümeleme: ST_ClusterDBSCAN, eps = 300 m. Gerekçe: bir besleyici durağın hizmet yarıçapı ~5 dk yürüme
--     (≈375 m yol, dolaylılık ~1,2 → ≈300 m kuş uçuşu). Aynı durakla toplanabilecek yapılar aynı kümeye düşer.
--     Duyarlılık: eps 200 / 300 / 400 m küme sayısı ve ilk kümelerin nüfusu kontroller bölümünde.
--  3) Öneri türü kümedeki baskın nedene göre:
--       seyrek otobüs baskın     → mevcut hatların sabah sıklığını artır (hat listesi verilir)
--       metroya gitmiyor baskın  → mevcut hattı en yakın istasyona uzat
--       durak yok baskın         → yeni besleyici güzergâh / yeni durak
--     Ancak kümenin nüfusunun ≥%50'si metroya giden SIK bir hattın (sabah ≥8 sefer) durağına 400 m kuş uçuşu
--     içindeyse (TCQSM klasik otobüs durağı etki alanı) sorun hat değil yürüyüş yoludur: ağda 5 dk'yı aşan
--     dolaşma (engel, kapalı site, OSM'de eksik patika) → "yaya bağlantısı / durak yeri". Bu kural ilk
--     denemeden sonra eklendi: neredeyse her kümenin 300 m yakınından sık bir metro hattı geçiyordu.
--     Kırsal ayrımı: Eurostat/BM "Kentleşme Derecesi" (DEGURBA, 2020) ızgara eşikleri. Dasimetrik nüfus 1 km²
--     hücrelere toplanır; hücre <300 kişi/km² kırsal, 300–1.500 kentsel küme, ≥1.500 yüksek yoğunluk. Nüfusunun
--     çoğu kırsal hücrede olan küme "kırsal: çağrılı / dolmuş hizmet" (sabit hat verimsiz). Sadeleştirme:
--     DEGURBA'nın bitişiklik ve toplam nüfus koşulları uygulanmadı, yalnızca hücre yoğunluğu.
--     (İlk denemede küme dışbükey zarfı üzerinden yoğunluk kullanıldı; zarf aradaki bağlantılı yapıları ve
--     boşlukları içerdiğinden Barış gibi kentsel kümeler kırsal çıktı → bırakıldı.)
--  4) Güzergâh: kümenin nüfus ağırlıklı merkezinden en yakın istasyona, otobüsün geçebileceği yollarda
--     (OSM trunk…residential, service/track/footway hariç) en kısa yol (pgr_dijkstra, yönsüz).
--     Süre aralığı 15–20 km/sa ortalama ticari hızla (durak bekleme dahil kent içi otobüs; varsayım, kalibre
--     edilmedi: e-komobil ara durak saatlerini vermiyor). Tek yön / dönüş yasağı / yol genişliği denetlenmedi.

\timing on

-- 1) Otobüs alt ağı (en büyük bağlı bileşen) ---------------------------------------------------
DROP TABLE IF EXISTS tmp_oag;
CREATE TEMP TABLE tmp_oag AS
SELECT id, source, target, uzunluk_m AS cost, uzunluk_m AS reverse_cost, geom, yol_adi, yol_tipi
FROM ulasim.yaya_kenar
WHERE yol_tipi IN ('trunk','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link',
                   'unclassified','residential','living_street','road');

DROP TABLE IF EXISTS tmp_oag_bilesen;
CREATE TEMP TABLE tmp_oag_bilesen AS
SELECT node, component FROM pgr_connectedComponents('SELECT id, source, target, cost, reverse_cost FROM tmp_oag');
DELETE FROM tmp_oag_bilesen WHERE component <> (SELECT component FROM tmp_oag_bilesen GROUP BY 1 ORDER BY count(*) DESC LIMIT 1);
DELETE FROM tmp_oag o WHERE NOT EXISTS (SELECT 1 FROM tmp_oag_bilesen b WHERE b.node = o.source);

DROP TABLE IF EXISTS tmp_oag_dugum;
CREATE TEMP TABLE tmp_oag_dugum AS
SELECT d.id, d.geom FROM ulasim.yaya_dugum d JOIN tmp_oag_bilesen b ON b.node = d.id;
CREATE INDEX ON tmp_oag_dugum USING gist (geom);

-- 1b) 1 km nüfus ızgarası (DEGURBA eşikleri) -------------------------------------------------------
DROP TABLE IF EXISTS analiz.nufus_hucre CASCADE;
CREATE TABLE analiz.nufus_hucre AS
SELECT row_number() OVER ()::int AS hucre_id, g.geom::geometry(Polygon, 5254) AS geom,
       (SELECT coalesce(round(sum(y.nufus)), 0) FROM nufus.yapi_nokta y WHERE ST_Intersects(y.geom, g.geom)) AS nufus
FROM (SELECT (ST_SquareGrid(1000, ST_SetSRID(ST_Extent(geom)::geometry, 5254))).* FROM nufus.calisma_alani) g;
DELETE FROM analiz.nufus_hucre WHERE nufus = 0;
ALTER TABLE analiz.nufus_hucre ADD PRIMARY KEY (hucre_id);
ALTER TABLE analiz.nufus_hucre ADD COLUMN sinif text
    GENERATED ALWAYS AS (CASE WHEN nufus >= 1500 THEN 'yüksek yoğunluk' WHEN nufus >= 300 THEN 'kentsel küme'
                              ELSE 'kırsal' END) STORED;
CREATE INDEX ON analiz.nufus_hucre USING gist (geom);

-- 2) Kümeler ------------------------------------------------------------------------------------
DROP TABLE IF EXISTS tmp_kb;
CREATE TEMP TABLE tmp_kb AS
SELECT gid, mahalle_gid, nufus, baglanti, geom,
       ST_ClusterDBSCAN(geom, eps := 300, minpoints := 1) OVER () AS k
FROM analiz.yapi_metro_baglanti
WHERE baglanti ~ '^[456]' AND nufus > 0;
ALTER TABLE tmp_kb ADD COLUMN hucre_nufus numeric;
UPDATE tmp_kb b SET hucre_nufus = h.nufus FROM analiz.nufus_hucre h WHERE ST_Intersects(b.geom, h.geom);
DROP TABLE IF EXISTS tmp_sik_durak;
CREATE TEMP TABLE tmp_sik_durak AS        -- metroya giden sık hatların aktarma öncesi durakları
SELECT DISTINCT d.durak_id, d.geom
FROM ulasim.otobus_durak d
JOIN ulasim.otobus_hat_durak hd USING (durak_id)
JOIN analiz.hat_metro hm ON hm.hat_kodu = hd.hat_kodu AND hm.yon = hd.yon
                        AND hd.sira < hm.son_aktarma_sira AND hm.sabah_sefer >= 8;
CREATE INDEX ON tmp_sik_durak USING gist (geom);
ALTER TABLE tmp_kb ADD COLUMN sik_400m boolean;
UPDATE tmp_kb b SET sik_400m = EXISTS (SELECT 1 FROM tmp_sik_durak s WHERE ST_DWithin(s.geom, b.geom, 400));

DROP TABLE IF EXISTS analiz.besleme_kume CASCADE;
CREATE TABLE analiz.besleme_kume AS
WITH k AS (
    SELECT k, count(*) AS yapi, sum(nufus) AS nufus,
           coalesce(sum(nufus) FILTER (WHERE baglanti LIKE '4%'), 0) AS seyrek,
           coalesce(sum(nufus) FILTER (WHERE baglanti LIKE '5%'), 0) AS gitmiyor,
           coalesce(sum(nufus) FILTER (WHERE baglanti LIKE '6%'), 0) AS durak_yok,
           ST_SetSRID(ST_MakePoint(sum(ST_X(geom) * nufus) / sum(nufus),
                                   sum(ST_Y(geom) * nufus) / sum(nufus)), 5254) AS merkez,
           ST_Buffer(ST_ConvexHull(ST_Collect(geom)), 50) AS alan,
           coalesce(sum(nufus) FILTER (WHERE hucre_nufus < 300), 0) AS kirsal_hucrede,
           coalesce(sum(nufus) FILTER (WHERE sik_400m), 0) AS sik_400m
    FROM tmp_kb GROUP BY k
    HAVING sum(nufus) >= 1000                -- küçük kümeler: öneri yok, haritada yapı noktası olarak görünür
), mah AS (              -- kümedeki nüfusun en büyük kısmının bulunduğu mahalleler (ilk 3)
    SELECT k, string_agg(ilce_adi || ' ' || replace(mahalle_adi, ' Mahallesi', ''), ', ' ORDER BY n DESC) AS mahalleler
    FROM (SELECT b.k, m.ilce_adi, m.mahalle_adi, sum(b.nufus) AS n,
                 row_number() OVER (PARTITION BY b.k ORDER BY sum(b.nufus) DESC) AS r
          FROM tmp_kb b JOIN nufus.mahalle m ON m.osm_gid = b.mahalle_gid
          GROUP BY b.k, m.ilce_adi, m.mahalle_adi) x
    WHERE r <= 3 GROUP BY k
)
SELECT row_number() OVER (ORDER BY k.nufus DESC)::int AS kume_no,
       mah.mahalleler, k.yapi, round(k.nufus) AS nufus,
       round(k.seyrek) AS seyrek, round(k.gitmiyor) AS gitmiyor, round(k.durak_yok) AS durak_yok,
       round((100 * k.kirsal_hucrede / k.nufus)::numeric) AS kirsal_hucre_pct,
       round((100 * k.sik_400m / k.nufus)::numeric) AS sik_hat_400m_pct,
       CASE WHEN k.kirsal_hucrede > 0.5 * k.nufus THEN 'kırsal: çağrılı / dolmuş hizmet'
            WHEN k.sik_400m >= 0.5 * k.nufus THEN 'yaya bağlantısı / durak yeri'
            WHEN k.seyrek >= greatest(k.gitmiyor, k.durak_yok) THEN 'mevcut hatların sıklığını artır'
            WHEN k.gitmiyor >= k.durak_yok THEN 'mevcut hattı istasyona uzat'
            ELSE 'yeni besleyici güzergâh / durak'
       END AS oneri,
       k.merkez, ST_Multi(k.alan)::geometry(MultiPolygon, 5254) AS geom
FROM k JOIN mah USING (k);
ALTER TABLE analiz.besleme_kume ADD PRIMARY KEY (kume_no);

-- Kümeye 300 m içinde durağı olup metroya giden hatlar ve sabah sefer sayısı (sıklık önerisi için).
-- Yaklaşık: yapı-durak ağ yürümesi sql/08'de geçici tabloda kaldı; burada kuş uçuşu 300 m kullanılıyor.
ALTER TABLE analiz.besleme_kume ADD COLUMN metro_hatlari text;
UPDATE analiz.besleme_kume bk SET metro_hatlari = x.hatlar
FROM (
    SELECT kume_no, string_agg(hat_kodu || ' (' || sabah || ')', ', ' ORDER BY sabah DESC, hat_kodu) AS hatlar
    FROM (SELECT bk2.kume_no, hm.hat_kodu, max(coalesce(hm.sabah_sefer, 0)) AS sabah
          FROM analiz.besleme_kume bk2
          JOIN ulasim.otobus_durak d ON ST_DWithin(d.geom, bk2.geom, 300)
          JOIN ulasim.otobus_hat_durak hd ON hd.durak_id = d.durak_id
          JOIN analiz.hat_metro hm ON hm.hat_kodu = hd.hat_kodu AND hm.yon = hd.yon AND hd.sira < hm.son_aktarma_sira
          GROUP BY bk2.kume_no, hm.hat_kodu) y
    GROUP BY kume_no) x
WHERE x.kume_no = bk.kume_no;

-- 3) Güzergâh: küme merkezi → en yakın istasyon (otobüs alt ağı) ----------------------------------
DROP TABLE IF EXISTS tmp_ist_oag;
CREATE TEMP TABLE tmp_ist_oag AS
SELECT s.sira, s.istasyon_adi, n.id AS dugum
FROM ulasim.metro_istasyon s
CROSS JOIN LATERAL (SELECT id FROM tmp_oag_dugum ORDER BY geom <-> s.geom LIMIT 1) n;

DROP TABLE IF EXISTS tmp_kume_oag;
CREATE TEMP TABLE tmp_kume_oag AS
SELECT bk.kume_no, n.id AS dugum
FROM analiz.besleme_kume bk
CROSS JOIN LATERAL (SELECT id FROM tmp_oag_dugum ORDER BY geom <-> bk.merkez LIMIT 1) n;

DROP TABLE IF EXISTS tmp_maliyet;
CREATE TEMP TABLE tmp_maliyet AS
SELECT start_vid, end_vid, agg_cost
FROM pgr_dijkstraCost('SELECT id, source, target, cost, reverse_cost FROM tmp_oag',
                      (SELECT array_agg(DISTINCT dugum) FROM tmp_kume_oag),
                      (SELECT array_agg(DISTINCT dugum) FROM tmp_ist_oag), false);

DROP TABLE IF EXISTS tmp_eslesme;
CREATE TEMP TABLE tmp_eslesme AS
SELECT DISTINCT ON (k.kume_no) k.kume_no, k.dugum AS kaynak, i.dugum AS hedef, i.sira, i.istasyon_adi, m.agg_cost
FROM tmp_kume_oag k
JOIN tmp_maliyet m ON m.start_vid = k.dugum
JOIN tmp_ist_oag i ON i.dugum = m.end_vid
ORDER BY k.kume_no, m.agg_cost;

DROP TABLE IF EXISTS analiz.besleyici_oneri CASCADE;
CREATE TABLE analiz.besleyici_oneri AS
WITH yol AS (
    SELECT e.kume_no, r.edge
    FROM tmp_eslesme e
    CROSS JOIN LATERAL pgr_dijkstra('SELECT id, source, target, cost, reverse_cost FROM tmp_oag',
                                    e.kaynak, e.hedef, false) r
    WHERE r.edge > 0
)
SELECT bk.kume_no, bk.mahalleler, bk.nufus, bk.oneri, e.sira AS istasyon_sira, e.istasyon_adi,
       round((e.agg_cost / 1000)::numeric, 1) AS uzunluk_km,
       round((e.agg_cost / 1000 / 20 * 60)::numeric) AS sure_dk_20kmsa,
       round((e.agg_cost / 1000 / 15 * 60)::numeric) AS sure_dk_15kmsa,
       bk.metro_hatlari,
       ST_Multi(ST_LineMerge(ST_Union(o.geom)))::geometry(MultiLineString, 5254) AS geom
FROM tmp_eslesme e
JOIN analiz.besleme_kume bk USING (kume_no)
JOIN yol y USING (kume_no)
JOIN tmp_oag o ON o.id = y.edge
GROUP BY bk.kume_no, bk.mahalleler, bk.nufus, bk.oneri, e.sira, e.istasyon_adi, e.agg_cost, bk.metro_hatlari;
ALTER TABLE analiz.besleyici_oneri ADD PRIMARY KEY (kume_no);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('analiz.nufus_hucre', '1 km kare ızgarada dasimetrik nüfus ve DEGURBA hücre sınıfı',
  'türetilmiş: nufus.yapi_nokta', NULL, 'türetilmiş', '2026-12-15', 'sql/09_besleyici.sql', 'nüfus güncellendikçe',
  'ızgara EPSG:5254 koordinat başlangıcına hizalı; DEGURBA bitişiklik koşulu uygulanmadı'),
 ('analiz.besleme_kume', 'Metroya bağlantısı zayıf yapıların kümeleri (DBSCAN 300 m, ≥1.000 kişi) ve öneri türü',
  'türetilmiş: analiz.yapi_metro_baglanti', NULL, 'türetilmiş', '2026-12-15', 'sql/09_besleyici.sql',
  'otobüs verisi değiştikçe', 'kırsal: nüfusun çoğu DEGURBA kırsal hücresinde (<300 kişi/km², 1 km ızgara)'),
 ('analiz.besleyici_oneri', 'Küme merkezinden en yakın istasyona otobüs yolu üzerinde en kısa güzergâh önerisi',
  'türetilmiş: analiz.besleme_kume + ulasim.yaya_kenar (otobüs alt ağı)', NULL, 'türetilmiş', '2026-12-15',
  'sql/09_besleyici.sql', 'otobüs verisi değiştikçe',
  'tek yön, dönüş yasağı, yol genişliği denetlenmedi; süre 15–20 km/sa varsayımı (kalibre değil)')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- 4) Kontroller ---------------------------------------------------------------------------------
-- nüfus kapsamı: kümelere giren / tüm zayıf bağlantılı nüfus
SELECT (SELECT round(sum(nufus)) FROM analiz.besleme_kume) AS kumelerde,
       (SELECT round(sum(nufus)) FROM tmp_kb) AS zayif_baglanti_toplam;
-- eps duyarlılığı: küme sayısı (≥1.000 kişi) ve en büyük kümenin nüfusu
SELECT eps, count(*) FILTER (WHERE n >= 1000) AS kume_1000, round(max(n)) AS en_buyuk,
       round(sum(n) FILTER (WHERE n >= 1000)) AS kumelerdeki_nufus
FROM (SELECT e AS eps, k, sum(nufus) AS n
      FROM (SELECT e, nufus, ST_ClusterDBSCAN(geom, eps := e, minpoints := 1) OVER (PARTITION BY e) AS k
            FROM tmp_kb CROSS JOIN (VALUES (200), (300), (400)) v(e)) z
      GROUP BY e, k) x
GROUP BY eps ORDER BY eps;
SELECT sinif, count(*) AS hucre, sum(nufus) AS nufus FROM analiz.nufus_hucre GROUP BY 1 ORDER BY 1;
SELECT oneri, count(*) AS kume, round(sum(nufus)) AS nufus FROM analiz.besleme_kume GROUP BY 1 ORDER BY 3 DESC;
SELECT kume_no, mahalleler, nufus, oneri, istasyon_adi, uzunluk_km, sure_dk_20kmsa, sure_dk_15kmsa
FROM analiz.besleyici_oneri ORDER BY kume_no;
