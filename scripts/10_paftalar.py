"""10_paftalar.py — Aşama 5 harita paftaları (A4 yatay, ortak şablon) → harita/*.png (200 dpi) + harita/*.pdf

Katmanlar doğrudan PostGIS'ten (cbs_metro) okunur; pafta stilleri izleme projesinden (06) bağımsızdır.
Çalıştırma (proje kökünden):
  "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" scripts/10_paftalar.py            (tümü)
  "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" scripts/10_paftalar.py 01 05     (seçilenler)
  ... scripts/10_paftalar.py --slayt [01 ...]   → sunum/gorsel/slayt/*.png: sunum için slayt boyutunda sayfa
     (başlık/not yok, harita daha yakın, yazı 1,15×); A4 paftalar değişmez.

Okunabilirlik kuralları (belgeler/ADIM_GUNLUGU.md, Aşama 5):
  • Yazı: Segoe UI. Başlık 18 pt kalın, alt başlık 10,5 pt, lejant başlığı 9,5 pt kalın, lejant 9 pt,
    harita etiketi 8–8,5 pt beyaz haleli, not 9 pt, kaynak 7 pt. Metin rengi koyu gri (#222 / #555), asla seri rengi.
  • Renk işe göre: büyüklük → tek tonlu sıralı; iyi–kötü sırası → iki kollu ıraksak (gri orta);
    kategori → en çok 3 ton (+ koyu gri "bağlam"). Tüm paletler dataviz validate_palette.js ile denetlendi.
  • Metro nötr koyu gri çizgi + beyaz istasyon: tematik renklerle çakışmaz.
  • Altlık sade: kara açık bej, ana yollar silik gri, ilçe sınırı koyu gri. Tile altlık yok (baskıda bulanık).
"""
import sys
from pathlib import Path

from qgis.core import (
    Qgis, QgsApplication, QgsCategorizedSymbolRenderer, QgsCoordinateReferenceSystem, QgsDataSourceUri,
    QgsFeature, QgsFillSymbol, QgsGeometry, QgsGraduatedSymbolRenderer, QgsLayoutExporter, QgsLayoutItemLabel,
    QgsLayoutItemLegend, QgsLayoutItemMap, QgsLayoutItemPage, QgsLayoutItemPicture, QgsLayoutItemScaleBar,
    QgsLayoutItemShape, QgsLayoutPoint, QgsLayoutSize, QgsLegendStyle, QgsLineSymbol, QgsMarkerSymbol,
    QgsPalLayerSettings, QgsPointXY, QgsPrintLayout, QgsProject, QgsRectangle, QgsRendererCategory,
    QgsRendererRange, QgsTextBufferSettings, QgsTextFormat, QgsVectorLayer, QgsVectorLayerSimpleLabeling,
    QgsFeatureRequest, QgsLayerTreeLayer,
)
from qgis.PyQt.QtCore import Qt
from qgis.PyQt.QtGui import QColor, QFont

KOK = Path(__file__).resolve().parent.parent
CIKTI = KOK / "harita"
MM = Qgis.LayoutUnit.Millimeters
YAZI = "Segoe UI"
MURE = "#222222"      # ana metin
IKINCIL = "#555555"   # alt başlık, kaynak
KARA = "#f4f2ee"      # kara altlık
KAYNAK_ORTAK = ("Kaynak: OSM (© OpenStreetMap katkıcıları, ODbL), Overture Maps 2026-11, TÜİK ADNKS 2025, "
                "e-komobil tarifeleri (Aralık 2026); analiz: yazar, PostGIS/pgRouting. EPSG:5254 TUREF/TM30.")

# ---------------------------------------------------------------------------------------------------
# Katman yardımcıları
# ---------------------------------------------------------------------------------------------------
proje = None
SLAYT = "--slayt" in sys.argv          # sunum modu: slayt boyutunda sayfa, başlıksız
YAZI_OLCEK = 1.15 if SLAYT else 1.0
SAYFA = (243, 148)                      # slayt modu sayfası (mm): harita 165 + panel


def pg(tablo, anahtar="", filtre="", geom="geom"):
    sema, ad = tablo.split(".")
    uri = QgsDataSourceUri()
    uri.setConnection("localhost", "5432", "cbs_metro", "postgres", "")
    uri.setDataSource(sema, ad, geom, filtre, anahtar)
    uri.setSrid("5254")
    k = QgsVectorLayer(uri.uri(False), tablo, "postgres")
    if not k.isValid():
        raise RuntimeError(f"katman açılamadı: {tablo} {filtre}")
    proje.addMapLayer(k, False)
    return k


def bicim(boyut, renk=MURE, kalin=False, italik=False, hale=0.0):
    f = QgsTextFormat()
    font = QFont(YAZI)
    font.setBold(kalin)
    font.setItalic(italik)
    f.setFont(font)
    f.setSize(boyut * YAZI_OLCEK)
    f.setSizeUnit(Qgis.RenderUnit.Points)
    f.setColor(QColor(renk))
    if hale:
        b = QgsTextBufferSettings()
        b.setEnabled(True)
        b.setSize(hale)
        b.setColor(QColor("white"))
        f.setBuffer(b)
    return f


def etiketle(k, ifade, boyut=8.5, renk=MURE, kalin=True, italik=False, yerlesim=None, oncelik=5, ifade_mi=False):
    a = QgsPalLayerSettings()
    a.fieldName = ifade
    a.isExpression = ifade_mi
    a.enabled = True
    a.setFormat(bicim(boyut, renk, kalin, italik, hale=1.0))
    if yerlesim is not None:
        a.placement = yerlesim
    a.priority = oncelik
    k.setLabeling(QgsVectorLayerSimpleLabeling(a))
    k.setLabelsEnabled(True)


def saydam(hexrenk, alfa):
    """QGIS '#rrggbbaa' yazımını '#aarrggbb' okur; saydamlık için 'r,g,b,a' kullanılır."""
    h = hexrenk.lstrip("#")
    return f"{int(h[0:2], 16)},{int(h[2:4], 16)},{int(h[4:6], 16)},{alfa}"


def dolgu(renk, kenar="#ffffff", kalinlik="0.15", stil="solid"):
    return QgsFillSymbol.createSimple({"color": renk, "outline_color": kenar, "outline_width": kalinlik,
                                       "style": stil})


def kategorili(k, alan, liste, sembol):
    """liste: [(değer, renk, etiket)] — lejant sırası listedeki sıradır."""
    kat = [QgsRendererCategory(d, sembol(r), e) for d, r, e in liste]
    k.setRenderer(QgsCategorizedSymbolRenderer(alan, kat))


def kademeli(k, alan, sinirlar, renkler, etiketler, sembol=None):
    sembol = sembol or (lambda r: dolgu(r))
    ar = [QgsRendererRange(a, b, sembol(r), e)
          for (a, b), r, e in zip(zip(sinirlar[:-1], sinirlar[1:]), renkler, etiketler)]
    k.setRenderer(QgsGraduatedSymbolRenderer(alan, ar))


# Ortak altlık ve metro katmanları ---------------------------------------------------------------------
def altlik():
    kara = pg("nufus.ilce", "osm_gid")
    kara.renderer().setSymbol(dolgu(KARA, kenar=KARA, kalinlik="0"))
    yol = pg("ulasim.yaya_kenar", "id",
             "\"yol_tipi\" IN ('trunk','primary','secondary') AND \"ana_ag\"")
    yol.renderer().setSymbol(QgsLineSymbol.createSimple({"color": "#d2cfc8", "width": "0.35"}))
    ilce = pg("nufus.ilce", "osm_gid")
    ilce.renderer().setSymbol(dolgu("#00000000", kenar="#6e6e6e", kalinlik="0.45"))
    ilce_ad = pg("nufus.ilce", "osm_gid")
    ilce_ad.renderer().setSymbol(dolgu("#00000000", kenar="#00000000", kalinlik="0"))
    etiketle(ilce_ad, "upper(\"ilce_adi\")", 10, "#8a8a8a", kalin=True, ifade_mi=True, oncelik=1)
    deniz = QgsVectorLayer("Point?crs=EPSG:5254&field=ad:string", "deniz", "memory")
    f = QgsFeature(deniz.fields())
    # Darıca Sahil istasyonunun ~1,8 km güneyi (İzmit Körfezi)
    ist = pg("ulasim.metro_istasyon", "osm_gid", "\"sira\" = 1")
    p = next(ist.getFeatures()).geometry().asPoint()
    f.setGeometry(QgsGeometry.fromPointXY(QgsPointXY(p.x() + 3200, p.y() - 700)))
    f.setAttribute("ad", "İzmit Körfezi")
    deniz.dataProvider().addFeatures([f])
    deniz.renderer().setSymbol(QgsMarkerSymbol.createSimple({"size": "0", "color": "#00000000",
                                                             "outline_style": "no"}))
    etiketle(deniz, "ad", 10, "#7d97ad", kalin=False, italik=True)
    proje.addMapLayer(deniz, False)
    return {"kara": kara, "yol": yol, "ilce": ilce, "ilce_ad": ilce_ad, "deniz": deniz}


def metro(etiket=True, boyut=2.6):
    hat = pg("ulasim.metro_hat", "hat_kodu")
    kategorili(hat, "durum", [("insaat", "#2b2b2b|solid", "M1 metro (inşaat)"),
                              ("planlanan", "#2b2b2b|dash", "M1B (planlanan)")],
               lambda r: QgsLineSymbol.createSimple({"color": r.split("|")[0], "width": "1.1",
                                                     "line_style": r.split("|")[1]}))
    ist = pg("ulasim.metro_istasyon", "osm_gid")
    ist.renderer().setSymbol(QgsMarkerSymbol.createSimple({"name": "circle", "color": "#ffffff",
                                                           "outline_color": "#2b2b2b", "outline_width": "0.6",
                                                           "size": str(boyut)}))
    ist.setName("Metro istasyonu")
    if etiket:
        etiketle(ist, "istasyon_adi", 8, MURE, kalin=True, oncelik=10)
    return hat, ist


def lejant_vekili(k, boyut=3.2):
    """Haritada küçük nokta (0,75 mm) lejantta okunmaz: aynı sınıflarla büyük sembollü, haritaya eklenmeyen kopya."""
    v = QgsVectorLayer(f"Point?crs=EPSG:5254", k.name(), "memory")
    r = k.renderer().clone()
    for i, c in enumerate(r.categories()):
        sym = c.symbol().clone()
        sym.setSize(boyut)
        r.updateCategorySymbol(i, sym)
    v.setRenderer(r)
    proje.addMapLayer(v, False)
    return v


def kapsam_koridor(pay_m=2600):
    if SLAYT:                     # slaytta koridora daha yakın bak
        pay_m *= 0.7
    ist = pg("ulasim.metro_istasyon", "osm_gid")
    e = ist.extent()
    # güneyde Darıca Sahil'in altı deniz: alt pay dar tutulur
    return QgsRectangle(e.xMinimum() - pay_m, e.yMinimum() - min(pay_m, 1200), e.xMaximum() + pay_m, e.yMaximum() + pay_m)


# ---------------------------------------------------------------------------------------------------
# Pafta şablonu
# ---------------------------------------------------------------------------------------------------
def etiket_ogesi(lay, metin, x, y, w, h, fmt, hiza=Qt.AlignmentFlag.AlignLeft):
    e = QgsLayoutItemLabel(lay)
    e.setText(metin)
    e.setTextFormat(fmt)
    e.setHAlign(hiza)
    e.setVAlign(Qt.AlignmentFlag.AlignTop)
    e.attemptMove(QgsLayoutPoint(x, y, MM))
    e.attemptResize(QgsLayoutSize(w, h, MM))
    lay.addLayoutItem(e)
    return e


def harita_ogesi(lay, katmanlar, kapsam, x, y, w, h, cerceve=True):
    m = QgsLayoutItemMap(lay)
    m.attemptMove(QgsLayoutPoint(x, y, MM))
    m.attemptResize(QgsLayoutSize(w, h, MM))
    m.setCrs(QgsCoordinateReferenceSystem("EPSG:5254"))
    m.setLayers(katmanlar)          # ilk eleman en üstte çizilir
    m.zoomToExtent(kapsam)
    m.setBackgroundColor(QColor("#ffffff"))
    m.setFrameEnabled(cerceve)
    m.setFrameStrokeColor(QColor("#9a9a9a"))
    m.setFrameStrokeWidth(QgsLayoutMeasurementMm(0.25))
    lay.addLayoutItem(m)
    return m


def QgsLayoutMeasurementMm(v):
    from qgis.core import QgsLayoutMeasurement
    return QgsLayoutMeasurement(v, MM)


def olcek_kuzey(lay, m, x, y, km=2):
    if SLAYT:
        y = SAYFA[1] - 12
        km = min(km, 2) if lay.pageCollection().page(0).pageSize().width() < 250 else km
    s = QgsLayoutItemScaleBar(lay)
    s.setStyle("Single Box")
    s.setLinkedMap(m)
    s.setUnits(Qgis.DistanceUnit.Kilometers)
    s.setUnitLabel("km")
    s.setNumberOfSegments(2)
    s.setNumberOfSegmentsLeft(0)
    s.setUnitsPerSegment(km / 2)
    s.setHeight(1.6)
    s.setTextFormat(bicim(8, IKINCIL))
    s.setFillColor(QColor("#4a4a4a"))
    s.setFillColor2(QColor("#ffffff"))
    s.setLineColor(QColor("#4a4a4a"))
    s.setLineWidth(0.25)
    s.setBackgroundEnabled(False)
    s.attemptMove(QgsLayoutPoint(x, y, MM))
    lay.addLayoutItem(s)
    s.update()
    ok = QgsLayoutItemPicture(lay)
    ok.setPicturePath(str(Path(QgsApplication.prefixPath()) / "svg" / "arrows" / "NorthArrow_02.svg"))
    ok.attemptMove(QgsLayoutPoint(x + 56, y - 4, MM))
    ok.attemptResize(QgsLayoutSize(7, 10, MM))
    ok.setSvgFillColor(QColor("#4a4a4a"))
    ok.setSvgStrokeColor(QColor("#4a4a4a"))
    lay.addLayoutItem(ok)


def konum_haritasi(lay, ana, a, hat, x, y, w, h):
    """Sağ panelde küçük konum haritası: 3 ilçe + metro; kırmızı kutu = ana haritanın kapsamı."""
    if SLAYT:
        y, h = y - 32, h - 8
    k = harita_ogesi(lay, [hat, a["ilce"], a["kara"]], a["kara"].extent().buffered(300), x, y, w, h)
    ov = k.overview()
    ov.setLinkedMap(ana)
    ov.setFrameSymbol(dolgu("#00000000", kenar="#c0392b", kalinlik="0.6", stil="no"))
    etiket_ogesi(lay, "Konum: Darıca, Çayırova ve Gebze ilçeleri", x, y + h + 0.8, w, 5, bicim(7.5, IKINCIL))
    return k


def lejant(lay, m, katmanlar, x, y, w, baslik="", grup_basliklari=None):
    """katmanlar: [(katman, lejanttaki ad)] ; ad None ise katman adı gizlenir (yalnız sınıflar)."""
    if SLAYT:
        y -= 27
    lg = QgsLayoutItemLegend(lay)
    lg.setLinkedMap(m)
    lg.setAutoUpdateModel(False)
    kok = lg.model().rootGroup()
    kok.removeAllChildren()
    for k, ad in katmanlar:
        d = kok.addLayer(k)
        if ad:
            d.setName(ad)
            d.setCustomProperty("legend/title-style", "group")
        else:
            QgsLegendRenderer_hide(d)
    lg.setTitle(baslik)
    lg.rstyle(QgsLegendStyle.Style.Title).setTextFormat(bicim(10, MURE, kalin=True))
    lg.rstyle(QgsLegendStyle.Style.Group).setTextFormat(bicim(9.5, MURE, kalin=True))
    lg.rstyle(QgsLegendStyle.Style.Subgroup).setTextFormat(bicim(9.5, MURE, kalin=True))
    lg.rstyle(QgsLegendStyle.Style.SymbolLabel).setTextFormat(bicim(9, MURE))
    lg.rstyle(QgsLegendStyle.Style.Subgroup).setMargin(QgsLegendStyle.Side.Top, 3.5)
    lg.rstyle(QgsLegendStyle.Style.Symbol).setMargin(QgsLegendStyle.Side.Top, 1.6)
    lg.setSymbolWidth(6)
    lg.setSymbolHeight(3.6)
    lg.setWrapString("|")
    lg.setBackgroundEnabled(False)
    lg.setFrameEnabled(False)
    lg.attemptMove(QgsLayoutPoint(x, y, MM))
    lg.setResizeToContents(True)
    lay.addLayoutItem(lg)
    lg.updateLegend()
    lg.adjustBoxSize()
    return lg


def QgsLegendRenderer_hide(dugum):
    from qgis.core import QgsLegendRenderer
    QgsLegendRenderer.setNodeLegendStyle(dugum, QgsLegendStyle.Style.Hidden)


def sablon(ad, baslik, alt_baslik, not_metni, kaynak_ek="", not_y=128):
    lay = QgsPrintLayout(proje)
    lay.initializeDefaults()
    lay.setName(ad)
    if SLAYT:
        # başlık, alt başlık ve not slaytta; burada yalnız harita, lejant, kaynak, ölçek
        lay.pageCollection().page(0).setPageSize(QgsLayoutSize(SAYFA[0], SAYFA[1], MM))
        global KAYNAK_OGE
        KAYNAK_OGE = etiket_ogesi(lay, KAYNAK_ORTAK + (" " + kaynak_ek if kaynak_ek else ""), PANEL_X,
                                  SAYFA[1] - 36, SAYFA[0] - PANEL_X, 20, bicim(6.5, IKINCIL))
        return lay
    lay.pageCollection().page(0).setPageSize("A4", QgsLayoutItemPage.Orientation.Landscape)
    etiket_ogesi(lay, baslik, 10, 7, 277, 10, bicim(18, MURE, kalin=True))
    etiket_ogesi(lay, alt_baslik, 10, 16.5, 277, 7, bicim(10.5, IKINCIL))
    if not_metni:
        etiket_ogesi(lay, not_metni, 222, not_y, 66, 178 - not_y, bicim(9, MURE))
    etiket_ogesi(lay, KAYNAK_ORTAK + (" " + kaynak_ek if kaynak_ek else ""), 10, 201.5, 277, 6, bicim(7, IKINCIL))
    # sağ panel ayırıcı çizgi
    cizgi = QgsLayoutItemShape(lay)
    cizgi.setShapeType(QgsLayoutItemShape.Shape.Rectangle)
    cizgi.attemptMove(QgsLayoutPoint(216, 27, MM))
    cizgi.attemptResize(QgsLayoutSize(0.3, 171, MM))
    cizgi.setSymbol(dolgu("#d9d9d9", kenar="#d9d9d9", kalinlik="0"))
    lay.addLayoutItem(cizgi)
    return lay


def disa_aktar(lay, ad):
    ex = QgsLayoutExporter(lay)
    ia = QgsLayoutExporter.ImageExportSettings()
    if SLAYT:
        hedef = KOK / "sunum" / "gorsel" / "slayt"
        hedef.mkdir(parents=True, exist_ok=True)
        ia.dpi = 220
        r1 = ex.exportToImage(str(hedef / f"{ad}.png"), ia)
        print(f"  {ad} (slayt): png={r1 == QgsLayoutExporter.ExportResult.Success}")
        return
    CIKTI.mkdir(exist_ok=True)
    ia.dpi = 200
    r1 = ex.exportToImage(str(CIKTI / f"{ad}.png"), ia)
    pa = QgsLayoutExporter.PdfExportSettings()
    pa.dpi = 300
    pa.rasterizeWholeImage = False
    r2 = ex.exportToPdf(str(CIKTI / f"{ad}.pdf"), pa)
    print(f"  {ad}: png={r1 == QgsLayoutExporter.ExportResult.Success} pdf={r2 == QgsLayoutExporter.ExportResult.Success}")


HARITA = (10, 27, 203, 171)   # x, y, w, h (mm) — ana harita çerçevesi
PANEL_X = 222
if SLAYT:
    HARITA = (0, 0, 165, SAYFA[1])
    PANEL_X = 171


# ---------------------------------------------------------------------------------------------------
# Paftalar
# ---------------------------------------------------------------------------------------------------
def p01_calisma_alani():
    a = altlik()
    hat, ist = metro()
    mah = pg("nufus.v_mahalle_nufus", "osm_gid")
    kademeli(mah, "yogunluk_kisi_km2", [0, 1000, 5000, 10000, 20000, 100000],
             ["#e3effc", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"],
             ["1.000'den az", "1.000 – 5.000", "5.000 – 10.000", "10.000 – 20.000", "20.000 ve üzeri"],
             sembol=lambda r: dolgu(r, kenar="#ffffff", kalinlik="0.2"))
    lay = sablon("01_calisma_alani", "Çalışma alanı: Darıca, Gebze ve Çayırova",
                 "Mahalle nüfus yoğunluğu (2025) ve inşaatı süren Gebze OSB – Darıca Sahil metrosu (M1)",
                 "M1: 15,4 km, 11 istasyon. Darıca Sahil'den OSB'ye uçtan uca yaklaşık 19–22 dk (basın).||"
                 "Çalışma alanı: 3 ilçe, 63 mahalle, 812.804 kişi (TÜİK 2025).".replace("||", "\n\n"), not_y=150)
    m = harita_ogesi(lay, [ist, hat, a["deniz"], a["ilce_ad"], a["ilce"], a["yol"], mah, a["kara"]],
                     kapsam_koridor(3500), *HARITA)
    konum_haritasi(lay, m, a, hat, PANEL_X, 100, 64, 42)
    lejant(lay, m, [(mah, "Nüfus yoğunluğu|(kişi / km²)"), (hat, "Metro"), (ist, None)], PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186, km=4)
    return lay


def p02_erisim():
    a = altlik()
    hat, ist = metro()
    kor = pg("analiz.erisim_koridor", "dakika")
    kor.setName("Yürüme süresi")
    kategorili(kor, "dakika", [(5, "#1757ac", "5 dk"), (10, "#519ced", "10 dk"), (15, "#b6d5f8", "15 dk")],
               lambda r: dolgu(r, kenar=r, kalinlik="0"))
    kor.renderer().setOrderBy(QgsFeatureRequest.OrderBy([QgsFeatureRequest.OrderByClause("dakika", False)]))
    kor.renderer().setOrderByEnabled(True)
    tam = pg("analiz.erisim_tampon", "id", "\"mesafe_m\" = 800")
    tam.setName("800 m kuş uçuşu tampon")
    tam.renderer().setSymbol(dolgu("#00000000", kenar="#c0392b", kalinlik="0.45", stil="no"))
    tam.renderer().symbol().symbolLayer(0).setStrokeStyle(Qt.PenStyle.DashLine)
    lay = sablon("02_yurume_erisim", "İstasyonlara yürüyerek erişim: ağ üzerinden 5 / 10 / 15 dakika",
                 "Yalnızca yürüme, otobüs hariç: gerçek yol ağında 1,25 m/sn; karşılaştırma için 800 m kuş uçuşu tampon",
                 "Kuş uçuşu tampon, yürünebilir alanı abartır: yol ağı dolambaçlı, otoyol ve demiryolu "
                 "engel.\n\n15 dk yürüme alanında 313.194 kişi yaşıyor (çalışma alanının %38,5'i; "
                 "istasyon girişi 100 m senaryosu).")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], tam, a["ilce"], a["yol"], kor, a["kara"]],
                     kapsam_koridor(), *HARITA)
    lejant(lay, m, [(kor, "Ağ üzerinden yürüme"), (tam, None), (hat, "Metro"), (ist, None)],
           PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


def p03_mahalle_etki():
    a = altlik()
    hat, ist = metro()
    mah = pg("analiz.mahalle_etki", "osm_gid")
    kademeli(mah, "pay_15dk", [-0.001, 0.001, 25, 50, 75, 100.001],
             ["#ebebeb", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"],
             ["erişim yok", "%25'ten az", "%25 – 50", "%50 – 75", "%75 ve üzeri"],
             sembol=lambda r: dolgu(r, kenar="#ffffff", kalinlik="0.25"))
    ad = pg("analiz.mahalle_etki", "osm_gid", "\"nufus_15dk\" >= 15000")
    ad.renderer().setSymbol(dolgu("#00000000", kenar="#00000000", kalinlik="0"))
    etiketle(ad, "replace(\"mahalle_adi\", ' Mahallesi', '')", 7.5, "#333333", kalin=False, ifade_mi=True,
             oncelik=3)
    lay = sablon("03_mahalle_etki", "Mahalle nüfusunun ne kadarı metroya yürüyebilecek?",
                 "Yalnızca yürüme, otobüs hariç: istasyona ağ üzerinden en çok 15 dk yürüme mesafesinde yaşayan nüfusun payı",
                 "Gebze merkezi (Osman Yılmaz, Hacıhalil, Mustafapaşa) neredeyse tamamen kapsamda.\n\n"
                 "Darıca'nın batısı ve kuzeyi (Bayramoğlu, Piri Reis, Emek, Nenehatun, Osmangazi) yürüme "
                 "alanının tamamen dışında: metroya ancak otobüsle bağlanabilir.\n\nEtiket: 15 dk alanında 15.000+ kişisi olan mahalleler.")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], ad, a["ilce"], a["yol"], mah, a["kara"]],
                     kapsam_koridor(3200), *HARITA)
    lejant(lay, m, [(mah, "15 dk yürüme payı"), (hat, "Metro"), (ist, None)], PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


def p04_hat_sinif():
    a = altlik()
    hat, ist = metro()
    h = pg("analiz.hat_metro", "hat_kodu,yon")
    # odak + bağlam: karar gerektiren 2 sınıf renkli (doğrulanmış mavi/turuncu çifti), geri kalan ince gri
    kategorili(h, "left(\"sinif\", 1)", [
        ("1", "#1757ac|1.0", "Paralel: metroyu tekrarlıyor (6 hat)"),
        ("2", "#f47230|0.8", "Uzun ortak kesim:|kısaltma adayı (23 hat)" if SLAYT else "Uzun ortak kesim: kısaltma adayı (23 hat)"),
        ("3", "#c9c6bf|0.35", "Diğer hatlar (kısmen paralel, besleyici)"),
        ("4", "#c9c6bf|0.35", ""),
        ("5", "#c9c6bf|0.35", "")],
        lambda r: QgsLineSymbol.createSimple({"color": r.split("|")[0], "width": r.split("|")[1]}))
    h.renderer().setOrderBy(QgsFeatureRequest.OrderBy([QgsFeatureRequest.OrderByClause("sinif", False)]))
    h.renderer().setOrderByEnabled(True)
    h.setName("Hat-yön")
    lv = QgsVectorLayer("LineString?crs=EPSG:5254", "Hat", "memory")
    rr = h.renderer().clone()
    rr.deleteCategory(4); rr.deleteCategory(3)
    lv.setRenderer(rr)
    proje.addMapLayer(lv, False)
    lay = sablon("04_hat_sinif", "Otobüs hatlarının metroyla ilişkisi",
                 "67 hat, 134 hat-yön: metro koridoru (300 m) içindeki uzunluk ve aktarma durağı olan istasyon sayısına göre",
                 "Mavi, paralel hatlar: 416, 417, 418, 419, 422, 507 (en az bir yönde).\n\n"
                 "Turuncu, uzun ortak kesim: 23 hat (501 ailesi, 502, 510, 515, 425, 430, 440…). "
                 "Bu hatlar istasyonda bitirilip ağın geri kalanına kaydırılabilir.\n\n"
                 "Gri: metroyla ilişkisi zayıf; olduğu gibi kalabilecek hatlar.")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], h, a["ilce"], a["kara"]], kapsam_koridor(3500), *HARITA)
    lejant(lay, m, [(lv, "Hatların metroyla ilişkisi"), (hat, "Metro"), (ist, None)], PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


def p05_baglanti():
    a = altlik()
    hat, ist = metro(etiket=True)
    y = pg("analiz.yapi_metro_baglanti", "gid", "\"nufus\" > 0")
    ifade = ("CASE WHEN \"baglanti\" LIKE '1%' THEN 1 WHEN \"baglanti\" LIKE '2%' THEN 2 "
             "WHEN \"baglanti\" LIKE '3%' THEN 3 WHEN \"baglanti\" ~ '^[45]' THEN 4 ELSE 5 END")
    ifade = ifade.replace("\"baglanti\" ~ '^[45]'", "(\"baglanti\" LIKE '4%' OR \"baglanti\" LIKE '5%')")
    kategorili(y, ifade, [
        (1, "#1757ac", "Yürüyerek (≤15 dk)  %38,5"),
        (2, "#6aabf1", "Sık otobüs (≤15 dk aralık)  %48,9"),
        (3, "#9a9a9a", "Orta sıklıkta otobüs (16–30 dk)  %2,8"),
        (4, "#e8735f", "Seyrek otobüs ya da hat|metroya gitmiyor  %2,4"),
        (5, "#9e1b2b", "5 dk içinde durak yok  %7,4")],
        lambda r: QgsMarkerSymbol.createSimple({"name": "circle", "color": r, "outline_style": "no",
                                                "size": "0.75"}))
    y.renderer().setOrderBy(QgsFeatureRequest.OrderBy([QgsFeatureRequest.OrderByClause("baglanti", True)]))
    y.renderer().setOrderByEnabled(True)
    y.setName("Yapı")
    lay = sablon("05_metroya_baglanti", "Her binadan metroya: yürüyerek mi, otobüsle mi, hiç mi?",
                 "Otobüs → metro, tek aktarma: yapı başına en iyi bağlantı (sabah 07–09 sefer sıklığı; nokta = yapı, % = nüfus payı)",
                 "Nüfusun %87'si metroya yürüyerek ya da sık otobüsle bağlanıyor.\n\n"
                 "Kırmızı kümeler besleyici ihtiyacını gösterir: Darıca batısı (Piri Reis, Bayramoğlu, "
                 "Emek), Gebze Barış ve Hürriyet. Kuzeydeki dağınık noktalar kırsal yerleşim.\n\nOtobüs bağlantısı: binadan 5 dk içindeki duraktan, metro istasyonuna "
                 "aktarma durağına giden hat.")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], a["ilce"], y, a["yol"], a["kara"]], kapsam_koridor(3200), *HARITA)
    lejant(lay, m, [(lejant_vekili(y), "Metroya bağlantı|(nüfus payı)"), (hat, "Metro"), (ist, None)], PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


def p06_besleyici():
    a = altlik()
    hat, ist = metro()
    renk = {"yeni besleyici güzergâh / durak": ("#f47230", "Yeni besleyici güzergâh"),
            "mevcut hatların sıklığını artır": ("#257de0", "Mevcut hatların sıklığını artır"),
            "yaya bağlantısı / durak yeri": ("#00b894", "Yaya bağlantısı / durak yeri"),
            "kırsal: çağrılı / dolmuş hizmet": ("#5a5a5a", "Kırsal: çağrılı hizmet (DDRT)")}
    kume = pg("analiz.besleme_kume", "kume_no")
    kategorili(kume, "oneri", [(k, r, e) for k, (r, e) in renk.items()],
               lambda r: dolgu(saydam(r, 90), kenar=r, kalinlik="0.6"))
    kume.setName("Küme")
    etiketle(kume, "\"kume_no\"", 8.5, MURE, kalin=True, ifade_mi=True, oncelik=9)
    rota = pg("analiz.besleyici_oneri", "kume_no")
    kategorili(rota, "oneri", [(k, r, e) for k, (r, e) in renk.items()],
               lambda r: QgsLineSymbol.createSimple({"color": r, "width": "0.8", "line_style": "dash"}))
    rota.setName("Güzergâh")
    lay = sablon("06_besleyici_oneri", "Metroya bağlantısı zayıf bölgeler ve öneriler",
                 "Otobüs → metro, tek aktarma: 15 dk yürüme dışında, sık/orta otobüsü olmayan yapı kümeleri (≥1.000 kişi) ve önerilen güzergâh",
                 "Öncelikli yeni besleyiciler:\n1 Gebze Barış → Stadyum (6.827 kişi)\n"
                 "3 Darıca Piri Reis–Cami → Darıca Sahil (5.375)\n5 Gebze Hürriyet → Fatih DH (4.401)\n"
                 "7 Darıca Bayramoğlu–Emek → Darıca Sahil (3.692)\n\n"
                 "Yeşil kümelerde sık hat 400 m yakında; sorun yürüyüş yolu ya da durak yeri.\n\nKüme numarası büyüklük sırasıdır (1 = en kalabalık).")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], kume, rota, a["ilce"], a["yol"], a["kara"]],
                     kapsam_koridor(4500), *HARITA)
    rv = QgsVectorLayer("LineString?crs=EPSG:5254", "Önerilen güzergâh (renk = öneri)", "memory")
    rv.renderer().setSymbol(QgsLineSymbol.createSimple({"color": "#555555", "width": "0.8", "line_style": "dash"}))
    proje.addMapLayer(rv, False)
    lejant(lay, m, [(kume, "Öneri türü"), (rv, None), (hat, "Metro"), (ist, None)],
           PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


def p07_senaryo():
    """Küçük çoklu harita: 4 senaryo, aynı sınıflar."""
    lay = sablon("07_senaryo_kazanc", "Metro yolculuk süresini nerede, ne kadar kısaltıyor?",
                 "Otobüs → metro, tek aktarma (otobüs + otobüs yok): mahalle ortalama süre kazancı (dk); temkinli: "
                 "tarifeye bakan yolcu, metro 22 dk ve 10 dk aralık",
                 "")
    # OSB paneli çıkarıldı (15.12): OSB'ye gidenlerin çoğu servis/otomobil kullanıyor (SKUP); süre kazancı manşet olmaz
    sen = [(4, "Darıca Sahil (pazar 12–18)", 1), (7, ("Farabi DH (hafta içi mesai)" if SLAYT else "Farabi Devlet Hastanesi (hafta içi mesai)"), 3),
           (3, "Gebze Gar: Marmaray / YHT (hafta içi)", 4), (8, "Gebze merkez (hafta içi 07–09)", 6)]
    konum = [(10, 27), (112, 27), (10, 113), (112, 113)]
    w, h = 100, 84
    ozet = {4: "45 → 30 dk", 7: "33 → 24 dk", 3: "27 → 22 dk", 8: "27 → 23 dk"}   # yan nottaki ortalamalar
    if SLAYT:
        lay.pageCollection().page(0).setPageSize(QgsLayoutSize(300, SAYFA[1], MM))
        konum = [(0, 0), (76, 0), (152, 0), (228, 0)]
        w, h = 72, 118
    ilk = None
    for (sid, ad, hedef_sira), (x, y) in zip(sen, konum):
        a = altlik()
        hat, ist = metro(etiket=False, boyut=1.8)
        k = pg("analiz.senaryo_mahalle", "senaryo_id,bekleme,osm_gid",
               f"\"senaryo_id\" = {sid} AND \"bekleme\" = 'tarifeli'")
        kademeli(k, "kazanc_kotu_dk", [-1000, 2, 5, 10, 20, 1000],
                 ["#ebebeb", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"],
                 ["2 dk'dan az", "2 – 5 dk", "5 – 10 dk", "10 – 20 dk", "20 dk ve üzeri"],
                 sembol=lambda r: dolgu(r, kenar="#ffffff", kalinlik="0.2"))
        k.setName("Süre kazancı")
        hd = pg("ulasim.metro_istasyon", "osm_gid", f"\"sira\" = {hedef_sira}")
        hd.renderer().setSymbol(QgsMarkerSymbol.createSimple({"name": "star", "color": "#f47230", "size": "5",
                                                              "outline_color": "#ffffff", "outline_width": "0.4"}))
        hd.setName("Hedef istasyon")
        if SLAYT:
            m = harita_ogesi(lay, [hd, ist, hat, a["ilce"], k, a["kara"]], kapsam_koridor(3000), x, y + 13, w, h - 13)
            etiket_ogesi(lay, ad + "\n" + ozet[sid], x, y, w, 13, bicim(9.5, MURE, kalin=True))
        else:
            m = harita_ogesi(lay, [hd, ist, hat, a["ilce"], k, a["kara"]], kapsam_koridor(3000), x, y + 6, w, h - 6)
            etiket_ogesi(lay, ad, x, y, w, 6, bicim(10, MURE, kalin=True))
        if ilk is None:
            ilk = (m, k, hat, ist, hd)
    m, k, hat, ist, hd = ilk
    if SLAYT:
        lg = lejant(lay, m, [(k, "Mahalle ortalama süre kazancı"), (hat, "Metro"), (ist, None), (hd, None)], 0, 27 + 121, 220)
        lg.setColumnCount(4)
        lg.setSplitLayer(True)
        lg.adjustBoxSize()
        olcek_kuzey(lay, m, 228, 0, km=4)
        KAYNAK_OGE.attemptMove(QgsLayoutPoint(168, 121, MM))
        KAYNAK_OGE.attemptResize(QgsLayoutSize(56, 26, MM))
        return lay
    lejant(lay, m, [(k, "Mahalle ortalama|süre kazancı"), (hat, "Metro"), (ist, None), (hd, None)], PANEL_X, 29, 64)
    etiket_ogesi(lay, "Nüfus ağırlıklı ortalama süre\n(bugün → metroyla, temkinli):\n\nDarıca Sahil (pazar): 45 → 30 dk\nFarabi DH: 33 → 24 dk\n"
                 "Gebze Gar: 27 → 22 dk\nGebze merkez: 27 → 23 dk\n\nBugün: yürüme ya da aktarmasız otobüs; "
                 "otobüs hızı Moovit ile kalibre (16 km/sa). OSB senaryoları haritada yok: çalışanların çoğu "
                 "servisle gidiyor; bkz. rapor.",
                 PANEL_X, 112, 64, 70, bicim(8.5, MURE))
    olcek_kuzey(lay, m, PANEL_X, 186, km=4)
    return lay


def p08_endeks():
    a = altlik()
    hat, ist = metro(etiket=False)
    mah = pg("analiz.mahalle_endeks", "osm_gid")
    kademeli(mah, "endeks", [-0.001, 20, 40, 60, 80, 100.001],
             ["#e3effc", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"],
             ["0 – 20 (en az)", "20 – 40", "40 – 60", "60 – 80", "80 – 100 (en çok)"],
             sembol=lambda r: dolgu(r, kenar="#ffffff", kalinlik="0.25"))
    ust = pg("analiz.mahalle_endeks", "osm_gid",
             "\"osm_gid\" IN (SELECT osm_gid FROM analiz.mahalle_endeks_duyarlilik WHERE ilk10_senaryo >= 40)")
    ust.renderer().setSymbol(dolgu("#00000000", kenar="#111111", kalinlik="0.7"))
    ust.setName("66 ağırlığın 40+'ında ilk 10")
    etiketle(ust, "replace(\"mahalle_adi\", ' Mahallesi', '')", 7.5, MURE, kalin=True, ifade_mi=True)
    lay = sablon("08_etki_endeksi", "Metrodan en çok hangi mahalleler yararlanıyor?",
                 "Yürüme payı (yalnızca yürüme) + süre kazancı ve zayıf bağlantı payı (otobüs → metro, tek aktarma); eşit ağırlık, 0–100",
                 "Tek bir \"1 numara\" yok: sıralama ağırlığa duyarlı (66 ağırlık kombinasyonu denendi).\n\n"
                 "Siyah çerçeveli 8 mahalle ağırlıkların çoğunda ilk 10'da: Gebze merkez–Yenikent ve Darıca'nın "
                 "sahil mahalleleri.\n\nKırsal mahalleler her ağırlıkta en altta.")
    m = harita_ogesi(lay, [ist, hat, a["deniz"], ust, a["ilce"], mah, a["kara"]], kapsam_koridor(3800), *HARITA)
    lejant(lay, m, [(mah, "Etki endeksi"), (ust, None), (hat, "Metro"), (ist, None)],
           PANEL_X, 29, 64)
    olcek_kuzey(lay, m, PANEL_X, 186)
    return lay


PAFTALAR = {"01": p01_calisma_alani, "02": p02_erisim, "03": p03_mahalle_etki, "04": p04_hat_sinif,
            "05": p05_baglanti, "06": p06_besleyici, "07": p07_senaryo, "08": p08_endeks}


def main():
    global proje
    sys.stdout.reconfigure(encoding="utf-8")
    uyg = QgsApplication([], False)
    uyg.initQgis()
    proje = QgsProject.instance()
    proje.setCrs(QgsCoordinateReferenceSystem("EPSG:5254"))
    secim = [a for a in sys.argv[1:] if a != "--slayt"] or list(PAFTALAR)
    for no in secim:
        lay = PAFTALAR[no]()
        disa_aktar(lay, lay.name())
    uyg.exitQgis()


if __name__ == "__main__":
    main()
