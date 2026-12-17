-- 12_etki_endeksi.sql — Aşama 4.7 Mahalle etki endeksi (metrodan yararlanma) ve ağırlık duyarlılığı
-- sql/07 (mahalle_etki), sql/08 (mahalle_besleme), sql/11 (senaryo_mahalle) sonrasında çalışır.
--   psql -h localhost -U postgres -d cbs_metro -f sql/12_etki_endeksi.sql
--
-- Göstergeler (mahalle başına):
--   G1 yürüme   : nüfusun istasyona ≤15 dk yürüyebilen payı (%)                               → yüksek = iyi
--   G2 kazanç   : 8 senaryonun ortalama süre kazancı (dk), en temkinli varyant: tarifeli bekleme +
--                 kötümser metro (22 dk, 10 dk aralık)                                       → yüksek = iyi
--   G3 zayıf    : 15 dk yürüme dışında ve sık/orta otobüs bağlantısı olmayan nüfus payı (%)   → yüksek = kötü
-- Ölçekleme: min–maks (0–1); G3 ters çevrilir. Endeks = ağırlıklı ortalama, ana senaryo eşit ağırlık.
-- Duyarlılık: ağırlıklar 0,1 adımla tüm (w1, w2, w3) kombinasyonları (toplam 1, her biri ≥0) = 66 senaryo.
--   Her mahalle için sıranın en iyi / en kötü değeri ve kaç senaryoda ilk 10'da olduğu raporlanır.
--   Bir mahalle her ağırlıkta ilk 10'daysa sonuç ağırlık seçiminden bağımsızdır.
-- Sınırlılık: göstergeler birbirinden bağımsız değil (yürüme payı yüksek mahallede zayıf bağlantı düşük);
-- endeks yalnızca sıralama aracıdır, mutlak "fayda" ölçüsü değildir.

\timing on

DROP TABLE IF EXISTS analiz.mahalle_endeks CASCADE;
CREATE TABLE analiz.mahalle_endeks AS
WITH g AS (
    SELECT e.osm_gid, e.ilce_adi, e.mahalle_adi, e.nufus_2025,
           coalesce(e.pay_15dk, 0) AS g1_yurume_pct,
           k.kazanc AS g2_kazanc_dk,
           b.besleme_ihtiyaci_pct AS g3_zayif_pct,
           e.geom
    FROM analiz.mahalle_etki e
    JOIN analiz.mahalle_besleme b USING (osm_gid)
    LEFT JOIN (SELECT osm_gid, round(avg(kazanc_kotu_dk), 1) AS kazanc
               FROM analiz.senaryo_mahalle WHERE bekleme = 'tarifeli' GROUP BY 1) k USING (osm_gid)
), n AS (
    SELECT g.*,
           (g1_yurume_pct - min(g1_yurume_pct) OVER ()) / nullif(max(g1_yurume_pct) OVER () - min(g1_yurume_pct) OVER (), 0) AS n1,
           (coalesce(g2_kazanc_dk, 0) - min(coalesce(g2_kazanc_dk, 0)) OVER ())
               / nullif(max(coalesce(g2_kazanc_dk, 0)) OVER () - min(coalesce(g2_kazanc_dk, 0)) OVER (), 0) AS n2,
           1 - (g3_zayif_pct - min(g3_zayif_pct) OVER ()) / nullif(max(g3_zayif_pct) OVER () - min(g3_zayif_pct) OVER (), 0) AS n3
    FROM g
)
SELECT osm_gid, ilce_adi, mahalle_adi, nufus_2025, g1_yurume_pct, g2_kazanc_dk, g3_zayif_pct,
       round(n1::numeric, 3) AS n1, round(n2::numeric, 3) AS n2, round(n3::numeric, 3) AS n3,
       round(((n1 + n2 + n3) / 3 * 100)::numeric, 1) AS endeks,
       geom
FROM n;
ALTER TABLE analiz.mahalle_endeks ADD PRIMARY KEY (osm_gid);
ALTER TABLE analiz.mahalle_endeks ADD COLUMN sira int;
UPDATE analiz.mahalle_endeks m SET sira = r.sira
FROM (SELECT osm_gid, rank() OVER (ORDER BY endeks DESC) AS sira FROM analiz.mahalle_endeks) r
WHERE r.osm_gid = m.osm_gid;

-- Ağırlık duyarlılığı -----------------------------------------------------------------------------
DROP TABLE IF EXISTS analiz.mahalle_endeks_duyarlilik CASCADE;
CREATE TABLE analiz.mahalle_endeks_duyarlilik AS
WITH w AS (
    SELECT a / 10.0 AS w1, b / 10.0 AS w2, (10 - a - b) / 10.0 AS w3
    FROM generate_series(0, 10) a, generate_series(0, 10) b WHERE a + b <= 10
), s AS (
    SELECT w.w1, w.w2, w.w3, m.osm_gid,
           rank() OVER (PARTITION BY w.w1, w.w2, w.w3 ORDER BY w.w1 * m.n1 + w.w2 * m.n2 + w.w3 * m.n3 DESC) AS sira
    FROM w CROSS JOIN analiz.mahalle_endeks m
)
SELECT osm_gid, min(sira) AS en_iyi_sira, max(sira) AS en_kotu_sira,
       count(*) FILTER (WHERE sira <= 10) AS ilk10_senaryo, count(*) AS senaryo
FROM s GROUP BY osm_gid;
ALTER TABLE analiz.mahalle_endeks_duyarlilik ADD PRIMARY KEY (osm_gid);

INSERT INTO meta.veri_envanteri (tablo_adi, aciklama, kaynak, kaynak_url, lisans, veri_tarihi,
                                 toplama_yontemi, guncelleme_sikligi, notlar)
VALUES
 ('analiz.mahalle_endeks', 'Mahalle metro etki endeksi: yürüme payı, süre kazancı, zayıf bağlantı (eşit ağırlık)',
  'türetilmiş: mahalle_etki + mahalle_besleme + senaryo_mahalle', NULL, 'türetilmiş', '2026-12-15',
  'sql/12_etki_endeksi.sql', 'analiz değiştikçe', 'min–maks ölçek; sıralama aracı'),
 ('analiz.mahalle_endeks_duyarlilik', '66 ağırlık kombinasyonunda mahalle sırası aralığı ve ilk 10 sıklığı',
  'türetilmiş: analiz.mahalle_endeks', NULL, 'türetilmiş', '2026-12-15', 'sql/12_etki_endeksi.sql',
  'analiz değiştikçe', '0,1 adımlı ağırlık ızgarası')
ON CONFLICT (tablo_adi) DO UPDATE SET aciklama = EXCLUDED.aciklama, notlar = EXCLUDED.notlar, yukleme_tarihi = now();

-- Kontroller -------------------------------------------------------------------------------------
SELECT corr(g1_yurume_pct, g2_kazanc_dk) AS r_g1_g2, corr(g1_yurume_pct, g3_zayif_pct) AS r_g1_g3,
       corr(g2_kazanc_dk, g3_zayif_pct) AS r_g2_g3 FROM analiz.mahalle_endeks;
SELECT m.sira, m.ilce_adi, replace(m.mahalle_adi, ' Mahallesi', '') AS mahalle, m.nufus_2025,
       m.g1_yurume_pct, m.g2_kazanc_dk, m.g3_zayif_pct, m.endeks,
       d.en_iyi_sira, d.en_kotu_sira, d.ilk10_senaryo
FROM analiz.mahalle_endeks m JOIN analiz.mahalle_endeks_duyarlilik d USING (osm_gid)
WHERE m.sira <= 15 OR m.sira > (SELECT count(*) - 5 FROM analiz.mahalle_endeks)
ORDER BY m.sira;
