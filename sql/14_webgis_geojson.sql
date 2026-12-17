-- 14_webgis_geojson.sql — WebGIS (webgis/) için GeoJSON dışa aktarımı, "VERI.x = {...};" biçiminde .js
-- (sayfa sunucusuz, dosyaya çift tıklayarak da açılsın diye; fetch() file:// altında çalışmaz). EPSG:4326, 5 ondalık (~1 m).
-- Çalıştırma (proje kökünden):  PGCLIENTENCODING=UTF8 psql -h localhost -U postgres -w -d cbs_metro -f sql/14_webgis_geojson.sql
\encoding UTF8
\pset format unaligned
\pset tuples_only on
\pset pager off

-- Sadeleştirme 5254'te (metre) yapılır, sonra 4326'ya dönüştürülür.
CREATE OR REPLACE FUNCTION pg_temp.fc(sorgu text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE s text;
BEGIN
  EXECUTE format($q$SELECT json_build_object('type','FeatureCollection','features',
      coalesce(json_agg(json_build_object('type','Feature',
        'geometry', ST_AsGeoJSON(ST_Transform(t.g,4326),5)::json,
        'properties', to_jsonb(t) - 'g')), '[]'))::text FROM (%s) t$q$, sorgu) INTO s;
  RETURN s;
END $$;

\o webgis/veri/ilce.js
SELECT 'VERI.ilce = ' || pg_temp.fc($$SELECT ilce_adi AS ad, ST_SimplifyPreserveTopology(geom, 15) g FROM nufus.ilce$$) || ';';

\o webgis/veri/metro_hat.js
SELECT 'VERI.metro_hat = ' || pg_temp.fc($$SELECT hat_kodu, durum, ST_SimplifyPreserveTopology(geom, 3) g FROM ulasim.metro_hat$$) || ';';

\o webgis/veri/istasyon.js
SELECT 'VERI.istasyon = ' || pg_temp.fc($$
  SELECT i.sira, i.istasyon_adi AS ad, i.aktarma,
         round(v10.nufus) AS nufus_10dk, round(v15.nufus) AS nufus_15dk, v15.varis_tumu AS isyeri_15dk,
         a.hat_sayisi, round(a.sabah_sefer_saat,0) AS sabah_sefer_saat, a.hatlar, i.geom g
  FROM ulasim.metro_istasyon i
  LEFT JOIN analiz.istasyon_varis v10 ON v10.istasyon_sira = i.sira AND v10.dakika = 10
  LEFT JOIN analiz.istasyon_varis v15 ON v15.istasyon_sira = i.sira AND v15.dakika = 15
  LEFT JOIN analiz.istasyon_aktarma a ON a.istasyon_sira = i.sira$$) || ';';

\o webgis/veri/yurume.js
SELECT 'VERI.yurume = ' || pg_temp.fc($$SELECT dakika, alan_km2, ST_SimplifyPreserveTopology(geom, 8) g FROM analiz.erisim_koridor$$) || ';';

\o webgis/veri/mahalle.js
SELECT 'VERI.mahalle = ' || pg_temp.fc($$
  SELECT e.osm_gid AS id, e.ilce_adi AS ilce, replace(e.mahalle_adi, ' Mahallesi', '') AS ad, e.nufus_2025 AS nufus,
         round(t.pay_15dk,1) AS yurume_pct, round(b.besleme_ihtiyaci_pct,1) AS zayif_pct,
         round(e.endeks,1) AS endeks, e.sira, d.en_iyi_sira, d.en_kotu_sira, d.ilk10_senaryo,
         (SELECT json_object_agg(s.senaryo_id, round(s.kazanc_kotu_dk,1)) FROM analiz.senaryo_mahalle s
           WHERE s.osm_gid = e.osm_gid AND s.bekleme = 'tarifeli') AS kazanc,
         (SELECT json_object_agg(s.senaryo_id, round(s.bugun_ort_dk,0)) FROM analiz.senaryo_mahalle s
           WHERE s.osm_gid = e.osm_gid AND s.bekleme = 'tarifeli') AS bugun,
         -- "Metroyla" haritası: mahallenin TÜM nüfusunun ortalaması (bugün aktarmasız gidemeyenler dahil)
         (SELECT json_object_agg(q.senaryo_id, q.dk) FROM (
             SELECT y.senaryo_id, round(sum(y.nufus * y.metro_kotumser_dk) / nullif(sum(y.nufus), 0)) AS dk
             FROM analiz.senaryo_yapi y
             WHERE y.mahalle_gid = e.osm_gid AND y.bekleme = 'tarifeli' AND y.metro_kotumser_dk IS NOT NULL
             GROUP BY y.senaryo_id) q) AS metro,
         ST_SimplifyPreserveTopology(e.geom, 6) g
  FROM analiz.mahalle_endeks e
  JOIN analiz.mahalle_etki t USING (osm_gid)
  JOIN analiz.mahalle_besleme b USING (osm_gid)
  JOIN analiz.mahalle_endeks_duyarlilik d USING (osm_gid)$$) || ';';

\o webgis/veri/otobus_hat.js
SELECT 'VERI.otobus_hat = ' || pg_temp.fc($$SELECT hat_kodu, yon, hat_adi, left(sinif,1)::int AS sinif, sinif AS sinif_ad,
         round(paralel_oran*100) AS paralel_pct, istasyon_sayisi, sabah_sefer, ST_SimplifyPreserveTopology(geom, 10) g
  FROM analiz.hat_metro ORDER BY sinif DESC$$) || ';';

\o webgis/veri/besleme_kume.js
SELECT 'VERI.besleme_kume = ' || pg_temp.fc($$SELECT kume_no, mahalleler, round(nufus) AS nufus, oneri, geom g FROM analiz.besleme_kume$$) || ';';

\o webgis/veri/besleyici_rota.js
SELECT 'VERI.besleyici_rota = ' || pg_temp.fc($$SELECT kume_no, oneri, istasyon_adi, uzunluk_km, ST_SimplifyPreserveTopology(geom, 5) g FROM analiz.besleyici_oneri$$) || ';';

\o webgis/veri/senaryo.js
SELECT 'VERI.senaryo = ' || json_agg(json_build_object('id', s.senaryo_id, 'ad', s.ad, 'hedef', s.istasyon_sira,
         'gun', s.gun_tipi, 'bas', s.bas, 'bit', s.bit, 'bugun', o.bugun_ort, 'metro', o.metro_kotu_ort,
         'aktarmasiz_gidemeyen', round(o.bugun_aktarmasiz_ulasamayan)) ORDER BY s.senaryo_id) || ';'
FROM analiz.senaryo s JOIN analiz.senaryo_ozet o ON o.senaryo_id = s.senaryo_id AND o.bekleme = 'tarifeli';
\o
