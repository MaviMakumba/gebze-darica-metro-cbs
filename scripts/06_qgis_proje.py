"""06_qgis_proje.py — izleme ve harita projesi

cbs_metro veritabanındaki katmanları gruplu ve stilli olarak qgis/cbs_metro.qgz dosyasına koyar.
Katmanlar doğrudan PostGIS'ten okunur. Veri değişince QGIS'te F5 (yenile) yeterli.
Tablo yeniden kurulduysa projeyi kapatıp açın ya da bu betiği yeniden çalıştırın.
Henüz oluşmamış analiz tabloları atlanır. Betik her yeni adımdan sonra yeniden çalıştırılabilir.

Şifre projeye yazılmaz: bağlantı %APPDATA%\\postgresql\\pgpass.conf üzerinden kurulur.

Çalıştırma (proje kök klasöründen, QGIS açıkken de olur):
  "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" scripts/06_qgis_proje.py
"""
import sys
from pathlib import Path

from qgis.core import (
    QgsApplication, QgsCoordinateReferenceSystem, QgsDataSourceUri, QgsGraduatedSymbolRenderer,
    QgsCategorizedSymbolRenderer, QgsRendererCategory, QgsPalLayerSettings, QgsProject,
    QgsRasterLayer, QgsRendererRange, QgsSymbol, QgsVectorLayer, QgsVectorLayerSimpleLabeling,
    QgsTextFormat, QgsTextBufferSettings, QgsLineSymbol, QgsMarkerSymbol, QgsFillSymbol,
    QgsReferencedRectangle, QgsFeatureRequest,
)
from qgis.PyQt.QtGui import QColor, QFont

KOK = Path(__file__).resolve().parent.parent
CIKTI = KOK / "qgis" / "cbs_metro.qgz"


def pg(tablo, geom="geom", anahtar=None, filtre=""):
    sema, ad = tablo.split(".")
    uri = QgsDataSourceUri()
    uri.setConnection("localhost", "5432", "cbs_metro", "postgres", "")
    uri.setDataSource(sema, ad, geom, filtre, anahtar or "")
    uri.setSrid("5254")
    return uri.uri(False)


def katman(tablo, ad, anahtar=None, filtre=""):
    k = QgsVectorLayer(pg(tablo, anahtar=anahtar, filtre=filtre), ad, "postgres")
    if not k.isValid():
        print(f"  atlandı (yok ya da açılamadı): {tablo}")
        return None
    print(f"  + {ad}  ({tablo}, {k.featureCount()} kayıt)")
    return k


def tek_stil(k, sembol):
    k.renderer().setSymbol(sembol)


def etiket(k, alan, boyut=9, renk="#222222"):
    ay = QgsPalLayerSettings()
    ay.fieldName = alan
    ay.enabled = True
    bic = QgsTextFormat()
    bic.setFont(QFont("Segoe UI"))
    bic.setSize(boyut)
    bic.setColor(QColor(renk))
    tampon = QgsTextBufferSettings()
    tampon.setEnabled(True)
    tampon.setSize(1)
    tampon.setColor(QColor("white"))
    bic.setBuffer(tampon)
    ay.setFormat(bic)
    k.setLabeling(QgsVectorLayerSimpleLabeling(ay))
    k.setLabelsEnabled(True)


def kademeli(k, alan, sinirlar, renkler, birim=""):
    araliklar = []
    for (alt, ust), renk in zip(zip(sinirlar[:-1], sinirlar[1:]), renkler):
        s = QgsFillSymbol.createSimple({"color": renk, "outline_color": "#ffffff", "outline_width": "0.2"})
        araliklar.append(QgsRendererRange(alt, ust, s, f"{alt:,.0f} – {ust:,.0f}{birim}".replace(",", ".")))
    k.setRenderer(QgsGraduatedSymbolRenderer(alan, araliklar))


def kategorili(k, alan, sozluk, sembol_yap):
    kat = [QgsRendererCategory(deger, sembol_yap(renk), etiket_) for deger, (renk, etiket_) in sozluk.items()]
    k.setRenderer(QgsCategorizedSymbolRenderer(alan, kat))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    uyg = QgsApplication([], False)
    uyg.initQgis()

    proje = QgsProject.instance()
    proje.setTitle("Gebze–Darıca M1 metro: erişilebilirlik ve otobüs entegrasyonu")
    proje.setCrs(QgsCoordinateReferenceSystem("EPSG:5254"))
    kok = proje.layerTreeRoot()

    def grup(ad):
        return kok.addGroup(ad)

    def ekle(g, k, gorunur=True):
        if k is None:
            return
        proje.addMapLayer(k, False)
        dugum = g.addLayer(k)
        dugum.setItemVisibilityChecked(gorunur)

    # Sıra: üstteki grup haritada en üstte çizilir
    g_metro = grup("Metro")
    g_otobus = grup("Otobüs")
    g_tesis = grup("Tesisler")
    g_senaryo = grup("Senaryolar ve etki endeksi")
    g_entegre = grup("Otobüs–metro bütünleşmesi")
    g_analiz = grup("Analiz")
    g_ag = grup("Yaya ağı")
    g_nufus = grup("Nüfus ve sınırlar")
    g_altlik = grup("Altlık")

    print("Katmanlar:")
    # --- Analiz (oluşmuşsa) ---
    # Koridor bütünü: opak tek ton ölçeği, büyükten küçüğe çizilir (5 dk en üstte); katman saydamlığı tek seferde
    k = katman("analiz.erisim_koridor", "Yürüme erişim alanı – koridor (5/10/15 dk)", anahtar="dakika")
    if k:
        kategorili(k, "dakika", {5: ("#08519c", "5 dk"), 10: ("#4292c6", "10 dk"), 15: ("#9ecae1", "15 dk")},
                   lambda r: QgsFillSymbol.createSimple({"color": r, "outline_color": "#ffffff", "outline_width": "0.3"}))
        k.renderer().setOrderBy(QgsFeatureRequest.OrderBy([QgsFeatureRequest.OrderByClause("dakika", False)]))
        k.renderer().setOrderByEnabled(True)
        k.setOpacity(0.6)
    ekle(g_analiz, k)
    # İstasyon başına: yalnızca sınır çizgisi (örtüşmeler okunabilsin)
    k = katman("analiz.erisim_alani", "Yürüme erişim alanı – istasyon başına", anahtar="id")
    if k:
        kategorili(k, "dakika", {5: ("#08519c", "5 dk"), 10: ("#4292c6", "10 dk"), 15: ("#6baed6", "15 dk")},
                   lambda r: QgsFillSymbol.createSimple({"style": "no", "outline_color": r, "outline_width": "0.4"}))
    ekle(g_analiz, k, gorunur=False)
    k = katman("analiz.erisim_tampon", "Kuş uçuşu tampon (400/800/1200 m)", anahtar="id")
    if k:
        kategorili(k, "mesafe_m", {400: ("#2166ac", "400 m"), 800: ("#4393c3", "800 m"), 1200: ("#92c5de", "1200 m")},
                   lambda r: QgsFillSymbol.createSimple({"style": "no", "outline_color": r, "outline_width": "0.5",
                                                         "outline_style": "dash"}))
    ekle(g_analiz, k, gorunur=False)
    k = katman("analiz.mahalle_etki", "Mahalle nüfusunun istasyona ≤15 dk yürüme payı (%)", anahtar="osm_gid")
    if k:
        kademeli(k, "pay_15dk", [0, 0.001, 25, 50, 75, 100.001],
                 ["#f0f0f0", "#c7e9c0", "#74c476", "#31a354", "#006d2c"], birim=" %")
        k.renderer().updateRangeLabel(0, "erişim yok")
        k.setOpacity(0.8)
    ekle(g_analiz, k, gorunur=False)

    # --- Senaryolar ve endeks (4.6–4.7, sql/11–12) ---
    k = katman("analiz.mahalle_endeks", "Mahalle metro etki endeksi (eşit ağırlık)", anahtar="osm_gid")
    if k:
        kademeli(k, "endeks", [0, 20, 40, 60, 80, 100.001],
                 ["#f7fcf5", "#c7e9c0", "#74c476", "#31a354", "#006d2c"])
        k.setOpacity(0.85)
    ekle(g_senaryo, k)
    senaryolar = [(1, "OSB işe giriş"), (2, "OSB iş çıkışı"), (3, "Gebze Gar"), (4, "Darıca Sahil (pazar)"),
                  (5, "Stadyum (maç akşamı)"), (6, "Fatih DH"), (7, "Farabi DH"), (8, "Gebze merkez (sabah)")]
    for sid, ad in senaryolar:
        k = katman("analiz.senaryo_mahalle", f"Süre kazancı – {ad} (dk, temkinli)",
                   anahtar="senaryo_id,bekleme,osm_gid", filtre=f"\"senaryo_id\" = {sid} AND \"bekleme\" = 'tarifeli'")
        if k:
            kademeli(k, "kazanc_kotu_dk", [-0.001, 2, 5, 10, 20, 40, 200],
                     ["#f7fbff", "#c6dbef", "#9ecae1", "#6baed6", "#2171b5", "#08306b"], birim=" dk")
            k.setOpacity(0.85)
        ekle(g_senaryo, k, gorunur=False)

    # --- Otobüs–metro bütünleşmesi (4.5, sql/08–09) ---
    k = katman("analiz.besleyici_oneri", "Besleyici güzergâh önerisi (küme → istasyon)", anahtar="kume_no")
    if k:
        kategorili(k, "oneri", {
            "yeni besleyici güzergâh / durak": ("#d7301f", "yeni besleyici güzergâh"),
            "mevcut hatların sıklığını artır": ("#fc8d59", "mevcut hatların sıklığını artır"),
            "yaya bağlantısı / durak yeri": ("#7570b3", "yaya bağlantısı / durak yeri"),
            "kırsal: çağrılı / dolmuş hizmet": ("#1b9e77", "kırsal: çağrılı / dolmuş")},
            lambda r: QgsLineSymbol.createSimple({"color": r, "width": "1.0", "line_style": "dash"}))
    ekle(g_entegre, k)
    k = katman("analiz.besleme_kume", "Metroya bağlantısı zayıf yapı kümeleri (≥1.000 kişi)", anahtar="kume_no")
    if k:
        kategorili(k, "oneri", {
            "yeni besleyici güzergâh / durak": ("#d7301f", "yeni besleyici güzergâh"),
            "mevcut hatların sıklığını artır": ("#fc8d59", "mevcut hatların sıklığını artır"),
            "yaya bağlantısı / durak yeri": ("#7570b3", "yaya bağlantısı / durak yeri"),
            "kırsal: çağrılı / dolmuş hizmet": ("#1b9e77", "kırsal: çağrılı / dolmuş")},
            lambda r: QgsFillSymbol.createSimple({"color": r + "55", "outline_color": r, "outline_width": "0.5"}))
        etiket(k, "kume_no", 9, "#000000")
    ekle(g_entegre, k)
    k = katman("analiz.yapi_metro_baglanti", "Yapı başına metroya bağlantı türü", anahtar="gid")
    if k:
        kategorili(k, "baglanti", {
            "1 yürüme (≤15 dk)": ("#1a9850", "yürüme ≤15 dk"),
            "2 otobüs: sık (≤15 dk)": ("#91cf60", "otobüs, sık (≤15 dk aralık)"),
            "3 otobüs: orta (16–30 dk)": ("#fee08b", "otobüs, orta (16–30 dk)"),
            "4 otobüs: seyrek (>30 dk)": ("#fc8d59", "otobüs, seyrek (>30 dk)"),
            "5 durak var, metroya gitmiyor": ("#d73027", "durak var, metroya gitmiyor"),
            "6 durak yok (5 dk)": ("#67001f", "5 dk içinde durak yok")},
            lambda r: QgsMarkerSymbol.createSimple({"name": "circle", "color": r, "outline_style": "no",
                                                    "size": "1.0"}))
    ekle(g_entegre, k, gorunur=False)
    k = katman("analiz.mahalle_besleme", "Mahallede besleme ihtiyacı olan nüfus payı (%)", anahtar="osm_gid")
    if k:
        kademeli(k, "besleme_ihtiyaci_pct", [0, 5, 10, 25, 50, 100.001],
                 ["#fef0d9", "#fdcc8a", "#fc8d59", "#e34a33", "#b30000"], birim=" %")
        k.setOpacity(0.8)
    ekle(g_entegre, k, gorunur=False)
    k = katman("analiz.hat_metro", "Otobüs hat-yön sınıfı (metroya göre)", anahtar="hat_kodu,yon")
    if k:
        kategorili(k, "sinif", {
            "1 paralel: yeniden düzenleme adayı": ("#e41a1c", "paralel: yeniden düzenleme adayı"),
            "2 uzun ortak kesim: kısaltma adayı": ("#ff7f00", "uzun ortak kesim: kısaltma adayı"),
            "3 kısmen paralel": ("#fdbf6f", "kısmen paralel"),
            "4 besleyici": ("#33a02c", "besleyici"),
            "5 metroya dokunmuyor": ("#b2b2b2", "metroya dokunmuyor")},
            lambda r: QgsLineSymbol.createSimple({"color": r, "width": "0.6"}))
    ekle(g_entegre, k, gorunur=False)
    k = katman("analiz.istasyon_aktarma", "İstasyon aktarma özeti (hat sayısı)", anahtar="istasyon_sira")
    if k:
        tek_stil(k, QgsMarkerSymbol.createSimple({"name": "circle", "color": "#ffffff00", "outline_style": "no",
                                                  "size": "1"}))
        etiket(k, "hat_sayisi", 8, "#1f78b4")
    ekle(g_entegre, k, gorunur=False)
    k = katman("analiz.metro_koridor", "Metro koridoru (300 m)", anahtar="genislik_m")
    if k:
        tek_stil(k, QgsFillSymbol.createSimple({"style": "no", "outline_color": "#c8102e", "outline_width": "0.4",
                                                "outline_style": "dot"}))
    ekle(g_entegre, k, gorunur=False)
    k = katman("analiz.nufus_hucre", "1 km nüfus ızgarası (DEGURBA sınıfı)", anahtar="hucre_id")
    if k:
        kategorili(k, "sinif", {"yüksek yoğunluk": ("#08306b", "≥1.500 kişi/km²"),
                                "kentsel küme": ("#6baed6", "300–1.500"), "kırsal": ("#deebf7", "<300 (kırsal)")},
                   lambda r: QgsFillSymbol.createSimple({"color": r, "outline_color": "#ffffff", "outline_width": "0.1"}))
        k.setOpacity(0.6)
    ekle(g_entegre, k, gorunur=False)

    # --- Metro ---
    k = katman("ulasim.metro_istasyon", "Metro istasyonları", anahtar="osm_gid")
    if k:
        tek_stil(k, QgsMarkerSymbol.createSimple({"name": "circle", "color": "#ffffff", "outline_color": "#c8102e",
                                                  "outline_width": "0.8", "size": "3.2"}))
        etiket(k, "istasyon_adi", 9, "#c8102e")
    ekle(g_metro, k)
    k = katman("ulasim.metro_hat", "M1 metro hattı", anahtar="hat_kodu")
    if k:
        # renk alanında "#rrggbb|cizgi_tipi": planlanan kısım kesikli
        kategorili(k, "durum", {"insaat": ("#c8102e|solid", "M1 (inşaat)"),
                                "planlanan": ("#c8102e|dash", "M1B (planlanan)")},
                   lambda r: QgsLineSymbol.createSimple({"color": r.split("|")[0], "width": "1.2",
                                                         "line_style": r.split("|")[1]}))
    ekle(g_metro, k)

    # --- Otobüs ---
    k = katman("ulasim.otobus_durak", "Otobüs durakları", anahtar="durak_id")
    if k:
        tek_stil(k, QgsMarkerSymbol.createSimple({"name": "square", "color": "#1f78b4", "outline_style": "no",
                                                  "size": "1.4"}))
    ekle(g_otobus, k)
    k = katman("ulasim.otobus_hat", "Otobüs hatları (durak dizisi)", anahtar="hat_kodu,yon", filtre='"yon" = 1')
    if k:
        tek_stil(k, QgsLineSymbol.createSimple({"color": "#1f78b499", "width": "0.5"}))
    ekle(g_otobus, k, gorunur=False)

    # --- Tesisler ---
    k = katman("poi.tesis", "Eğitim / sağlık / kültür (OSM)", anahtar="osm_kimlik")
    if k:
        kategorili(k, "kategori", {"egitim": ("#6a3d9a", "Eğitim"), "saglik": ("#e31a1c", "Sağlık"),
                                   "kultur": ("#ff7f00", "Kültür")},
                   lambda r: QgsMarkerSymbol.createSimple({"name": "triangle", "color": r, "outline_color": "white",
                                                           "outline_width": "0.2", "size": "2.6"}))
    ekle(g_tesis, k, gorunur=False)

    # --- Yaya ağı ---
    k = katman("ulasim.yaya_kenar", "Yaya ağı (ana ağ)", anahtar="id", filtre='"ana_ag"')
    if k:
        tek_stil(k, QgsLineSymbol.createSimple({"color": "#7f7f7f", "width": "0.15"}))
    ekle(g_ag, k)
    k = katman("ulasim.yaya_kenar", "Ana ağa bağlı olmayan yollar", anahtar="id", filtre='NOT "ana_ag"')
    if k:
        tek_stil(k, QgsLineSymbol.createSimple({"color": "#ff00ff", "width": "0.5"}))
    ekle(g_ag, k, gorunur=False)

    # --- Nüfus ve sınırlar ---
    k = katman("nufus.ilce", "İlçe sınırı", anahtar="osm_gid")
    if k:
        tek_stil(k, QgsFillSymbol.createSimple({"style": "no", "outline_color": "#333333", "outline_width": "0.7"}))
        etiket(k, "ilce_adi" if k.fields().indexOf("ilce_adi") >= 0 else k.fields()[1].name(), 12)
    ekle(g_nufus, k)
    k = katman("nufus.bina", "Binalar (OSM)", anahtar="osm_gid")
    if k:
        tek_stil(k, QgsFillSymbol.createSimple({"color": "#bdbdbd", "outline_style": "no"}))
        k.setMinimumScale(25000)
        k.setScaleBasedVisibility(True)
    ekle(g_nufus, k, gorunur=False)
    # Overture yapıları: konut adayı (nüfus dağıtılan) / dışlanan
    k = katman("nufus.yapi", "Yapılar (Overture) – konut adayı / dışlanan", anahtar="gid")
    if k:
        kategorili(k, "konut_adayi", {True: ("#8c6d31", "konut adayı (nüfus dağıtıldı)"),
                                      False: ("#bdbdbd", "dışlandı (sanayi, okul, çok büyük…)")},
                   lambda r: QgsFillSymbol.createSimple({"color": r, "outline_style": "no"}))
        k.setMinimumScale(25000)
        k.setScaleBasedVisibility(True)
    ekle(g_nufus, k)
    k = katman("nufus.v_mahalle_nufus", "Mahalle nüfus yoğunluğu 2025 (kişi/km²)", anahtar="osm_gid")
    if k:
        kademeli(k, "yogunluk_kisi_km2", [0, 1000, 5000, 10000, 15000, 20000, 30000],
                 ["#fff5eb", "#fdd0a2", "#fdae6b", "#fd8d3c", "#e6550d", "#a63603"])
        k.setOpacity(0.75)
    ekle(g_nufus, k)

    # --- Altlık (yalnızca görüntüleme) ---
    osm = QgsRasterLayer("type=xyz&url=https://tile.openstreetmap.org/{z}/{x}/{y}.png&zmax=19&zmin=0",
                         "OpenStreetMap", "wms")
    ekle(g_altlik, osm if osm.isValid() else None)
    uydu = QgsRasterLayer("type=xyz&url=https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/"
                          "MapServer/tile/{z}/{y}/{x}&zmax=19&zmin=0", "Esri uydu görüntüsü", "wms")
    ekle(g_altlik, uydu if uydu.isValid() else None, gorunur=False)

    # Açılış görünümü: metro koridoru (istasyonlar + 2 km)
    ist = proje.mapLayersByName("Metro istasyonları")
    if ist:
        kapsam = ist[0].extent().buffered(2000)
        proje.viewSettings().setDefaultViewExtent(QgsReferencedRectangle(kapsam, proje.crs()))

    CIKTI.parent.mkdir(exist_ok=True)
    print("Kaydedildi:" if proje.write(str(CIKTI)) else "KAYDEDİLEMEDİ:", CIKTI)
    uyg.exitQgis()


if __name__ == "__main__":
    main()
