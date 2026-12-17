-- 05b_giris_duyarlilik_kaydet.sql — scripts/08_giris_duyarlilik.bat tarafından her yarıçap için çağrılır.
-- O anki sql/05 + sql/07 sonucunu analiz.giris_duyarlilik tablosuna ekler.
CREATE TABLE IF NOT EXISTS analiz.giris_duyarlilik (
    giris_yaricap int, istasyon_sira int, dakika int, alan_km2 numeric, nufus numeric,
    PRIMARY KEY (giris_yaricap, istasyon_sira, dakika));
DELETE FROM analiz.giris_duyarlilik WHERE giris_yaricap = :giris_yaricap;
INSERT INTO analiz.giris_duyarlilik
SELECT :giris_yaricap, e.istasyon_sira, e.dakika, a.alan_km2, e.nufus
FROM analiz.istasyon_etki e JOIN analiz.erisim_alani a USING (istasyon_sira, dakika)
UNION ALL                                   -- istasyon_sira = 0: koridor (örtüşmesiz toplam)
SELECT :giris_yaricap, 0, dakika, alan_km2, nufus FROM analiz.koridor_etki;
