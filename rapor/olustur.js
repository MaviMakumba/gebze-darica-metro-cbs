// Proje raporu üretici (docx) -> rapor/metro_gelirken_rapor.docx
// Çalıştırma: cd rapor && node olustur.js   (PDF ve içindekiler güncellemesi: pdf.ps1)
// Sayılar veritabanından (cbs_metro) ve belgeler/ADIM_GUNLUGU.md'den alındı; her tablonun kaynağı altında yazıyor.
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, Footer,
  AlignmentType, HeadingLevel, LevelFormat, PageNumber, PageOrientation, PageBreak,
  TableOfContents, WidthType, ShadingType, BorderStyle, VerticalAlign, TableLayoutType,
} = require("docx");

const KOK = path.resolve(__dirname, "..");
const CIKTI = process.env.RAPOR_CIKTI || path.join(__dirname, "metro_gelirken_rapor.docx");
const RENK = { metin: "1B2430", ikincil: "4A5568", mavi: "1F5FBF", cizgi: "C9D2DC", baslikZemin: "E8EDF3", vurgu: "FFF2CC" };
const GOVDE = "Calibri", BASLIK = "Segoe UI Semibold";
const CM = 567;                 // DXA / cm
const METIN_G = 9072;           // A4 dikey, 2,5 cm kenar
const px = (cm) => Math.round(cm / 2.54 * 96);

// ---------- satır içi biçim: **kalın**, *italik*, [[sarı vurgu]] ----------
function runs(metin, ek = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[\[[^\]]+\]\])/g;
  let son = 0, m;
  while ((m = re.exec(metin))) {
    if (m.index > son) out.push(new TextRun({ text: metin.slice(son, m.index), ...ek }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...ek }));
    else if (t.startsWith("[[")) out.push(new TextRun({ text: t.slice(2, -2), highlight: "yellow", ...ek }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, ...ek }));
    son = m.index + t.length;
  }
  if (son < metin.length) out.push(new TextRun({ text: metin.slice(son), ...ek }));
  return out;
}
const P = (metin, o = {}) => new Paragraph({ alignment: AlignmentType.JUSTIFIED, ...o, children: runs(metin, o.run || {}) });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const H3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const madde = (liste, ref = "madde") => liste.map((t) => new Paragraph({ numbering: { reference: ref, level: 0 }, alignment: AlignmentType.LEFT, spacing: { after: 60 }, children: runs(t) }));
const sira = (liste, ad) => liste.map((t) => new Paragraph({ numbering: { reference: ad, level: 0 }, alignment: AlignmentType.LEFT, spacing: { after: 80 }, children: runs(t) }));
const sayfaSonu = () => new Paragraph({ children: [new PageBreak()] });

// ---------- başlıklı şekil / tablo / harita ----------
const sayac = { Şekil: 0, Tablo: 0, Harita: 0 };
function altyazi(tur, metin, kaynak) {
  sayac[tur] += 1;
  const ch = [new TextRun({ text: `${tur} ${sayac[tur]}. `, bold: true }), ...runs(metin)];
  if (kaynak) ch.push(new TextRun({ text: ` Kaynak: ${kaynak}`, color: RENK.ikincil }));
  return new Paragraph({ style: "Altyazi", keepNext: tur === "Tablo", children: ch });
}
function sekil(dosya, genCm, metin, kaynak, tur = "Şekil") {
  const { w, h } = boyut(dosya);
  const yukCm = genCm * h / w;
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 }, children: [
      new ImageRun({ type: "png", data: fs.readFileSync(dosya), transformation: { width: px(genCm), height: px(yukCm) },
        altText: { title: metin.replace(/\*/g, ""), description: metin.replace(/\*/g, ""), name: path.basename(dosya) } })] }),
    altyazi(tur, metin, kaynak),
  ];
}
function boyut(dosya) {
  const b = fs.readFileSync(dosya);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

function hucre(metin, gen, o = {}) {
  return new TableCell({
    width: { size: gen, type: WidthType.DXA },
    shading: o.zemin ? { fill: o.zemin, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 50, bottom: 50, left: 90, right: 90 },
    verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({ alignment: o.sag ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { after: 0, line: 240 },
      children: runs(String(metin), { size: o.boyut || 18, bold: !!o.kalin }) })],
  });
}
function tablo(basliklar, satirlar, oranlar, o = {}) {
  const top = oranlar.reduce((a, b) => a + b, 0);
  const genislik = o.genislik || METIN_G;
  const g = oranlar.map((x) => Math.floor(genislik * x / top));
  g[g.length - 1] += genislik - g.reduce((a, b) => a + b, 0);
  const sag = new Set(o.sag || []);
  const kenar = { style: BorderStyle.SINGLE, size: 4, color: RENK.cizgi };
  const yok = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return new Table({
    width: { size: genislik, type: WidthType.DXA }, columnWidths: g, layout: TableLayoutType.FIXED,
    borders: { top: kenar, bottom: kenar, left: yok, right: yok, insideHorizontal: kenar, insideVertical: yok },
    rows: [
      new TableRow({ tableHeader: true, children: basliklar.map((b, i) => hucre(b, g[i], { zemin: RENK.baslikZemin, kalin: true, sag: sag.has(i), boyut: o.boyut })) }),
      ...satirlar.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => hucre(c, g[i], { sag: sag.has(i), boyut: o.boyut, kalin: o.kalinSatir && o.kalinSatir(r) })) })),
    ],
  });
}
const tabloBlok = (baslik, kaynak, ...arg) => [altyazi("Tablo", baslik), tablo(...arg), new Paragraph({ style: "TabloNot", children: kaynak ? runs("Kaynak: " + kaynak) : [] })];

// ---------- bölümler ----------
const altbilgi = () => ({ default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: RENK.ikincil })] })] }) });
const DIKEY = { page: { size: { width: 11906, height: 16838 }, margin: { top: 1417, bottom: 1417, left: 1417, right: 1417 } } };
const YATAY = { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } };
const bolumler = [];
let govde = [];
const yeniDikey = () => { if (govde.length) bolumler.push({ properties: DIKEY, footers: altbilgi(), children: govde }); govde = []; };
const ekle = (...x) => govde.push(...x.flat());
function harita(ad, metin) {
  yeniDikey();
  const yuk = 16.2, gen = yuk * 2338 / 1653;
  bolumler.push({ properties: YATAY, footers: altbilgi(), children: sekil(path.join(KOK, "harita", ad + ".png"), gen, metin, null, "Harita") });
}

// =====================================================================================
// KAPAK
// =====================================================================================
const kapak = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 60 }, children: [new TextRun({ text: "SAKARYA ÜNİVERSİTESİ", font: BASLIK, size: 26, color: RENK.metin })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 500 }, children: [new TextRun({ text: "Coğrafi Bilgi Sistemleri Dönem Projesi Raporu", size: 24, color: RENK.ikincil })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [new ImageRun({ type: "png", data: fs.readFileSync(path.join(KOK, "sunum/gorsel/kapak.png")), transformation: { width: px(16), height: px(9) },
    altText: { title: "Kapak görseli", description: "Çalışma alanındaki her konut binası bir nokta; renk metroya bağlantı türünü gösteriyor: yürüyerek, otobüsle ya da zayıf.", name: "kapak.png" } })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: "Metro Gelirken", font: BASLIK, size: 52, color: RENK.metin })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 900 }, children: [new TextRun({ text: "Gebze–Darıca Metrosuna (M1) Erişim ve Otobüs Bağlantısının Bina Düzeyinde CBS Analizi", size: 28, color: RENK.ikincil })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "Eren Kartal", font: BASLIK, size: 26 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 400 }, children: [new TextRun({ text: "B231210065", size: 24, color: RENK.ikincil })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Aralık 2026", size: 24, color: RENK.ikincil })] }),
];
bolumler.push({ properties: DIKEY, children: kapak });

// =====================================================================================
// ÖZET, ABSTRACT, İÇİNDEKİLER
// =====================================================================================
ekle(
  new Paragraph({ style: "OnBaslik", children: [new TextRun("Özet")] }),
  P("Gebze OSB–Darıca Sahil metrosu (M1; 15,4 km, 11 istasyon) inşa hâlindedir. Bir raylı sistemin kullanılabilmesi, insanların istasyona ne kadar kolay ulaşabildiğine bağlıdır. Bu çalışmada, hat açılmadan önce Darıca, Gebze ve Çayırova'da yaşayan 812.804 kişinin metroya yürüyerek mi, otobüsle mi bağlanabileceği ya da hiç bağlanamayacağı bina düzeyinde ölçülmüştür. TÜİK mahalle nüfusu, uydu görüntüsünden çıkarılmış bina ayak izleri kullanılarak 72.662 konut binasına dağıtılmış; yürüme süreleri OpenStreetMap yol ağı üzerinde pgRouting ile, otobüs bağlantısı ise e-komobil'den elle kaydedilen 67 hattın durak ve sefer verisiyle hesaplanmıştır. Tüm veri PostgreSQL/PostGIS konumsal veritabanında tek koordinat sisteminde (TUREF/TM30) tutulmuş; haritalar QGIS ile üretilmiş ve sonuçlar sunucusuz bir web haritasında (Leaflet) yayına hazırlanmıştır."),
  P("Bulgulara göre raylı sisteme 15 dakikada yürüyebilen nüfus bugün yalnızca Marmaray istasyonlarıyla 85.715 kişidir (%10,5); metro açıldığında bu sayı 356.372 kişiye (%43,8) çıkmaktadır. Nüfusun %87'si metroya yürüyerek ya da sık bir otobüsle bağlanabilmekte, 79.498 kişinin bağlantısı ise zayıf kalmaktadır. Klasik 800 m kuş uçuşu daire yöntemi, istasyon başına yürüme nüfusunu 1,2–2,1 kat fazla saymaktadır. Bağlantısı zayıf binalar 22 kümede toplanmış ve her küme için yeni besleyici hat, sefer artışı, yaya bağlantısı ya da çağrılı hizmet önerilmiştir. Metro, en çok ilçeler arası yolculukta fark yaratmaktadır: örneğin pazar günü Gebze'den Darıca Sahil'e 45 dakikada varabilenlerin payı %18'den %87'ye çıkmaktadır."),
  new Paragraph({ spacing: { before: 120, after: 360 }, children: runs("**Anahtar kelimeler:** coğrafi bilgi sistemleri, raylı sistem erişimi, ağ analizi, dasimetrik nüfus, otobüs–metro entegrasyonu, WebGIS") }),
  new Paragraph({ style: "OnBaslik", children: [new TextRun("Abstract")] }),
  P("The Gebze OSB–Darıca Sahil metro line (M1; 15.4 km, 11 stations) in Kocaeli, Türkiye, is under construction. Before it opens, this GIS study measures at building level how the 812,804 residents of Darıca, Gebze and Çayırova will reach it: on foot, by bus, or poorly. Neighbourhood census population was distributed to 72,662 residential building footprints derived from satellite imagery; walking times were computed with pgRouting on the OpenStreetMap network, and bus connections from stop and timetable data of 67 lines recorded manually. Rail access within a 15-minute walk rises from 10.5% (Marmaray only) to 43.8% of the population; 87% can reach the metro on foot or by a frequent bus, while 79,498 people remain poorly connected. The conventional 800 m buffer overestimates the walking catchment population by a factor of 1.2–2.1 per station. Poorly connected buildings form 22 clusters, each with a site-specific recommendation. Results are published in a serverless web map.", { run: { italics: false } }),
  new Paragraph({ spacing: { before: 120 }, children: runs("**Keywords:** GIS, rail station access, network analysis, dasymetric mapping, bus–metro integration, WebGIS") }),
  sayfaSonu(),
  new Paragraph({ style: "OnBaslik", children: [new TextRun("İçindekiler")] }),
  new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }),
);
yeniDikey();

// =====================================================================================
// 1 GİRİŞ
// =====================================================================================
ekle(
  H1("1. Giriş"),
  H2("1.1 Problem"),
  P("Darıca ve Gebze'de toplu taşıma bugün büyük ölçüde otobüse dayanmaktadır. Çalışma alanındaki tek raylı sistem olan Marmaray kıyıdan geçmekte, ilçelerin iç kesimlerine hizmet etmemektedir. Ulaştırma ve Altyapı Bakanlığı tarafından inşa edilen Gebze OSB–Darıca Sahil metrosu (M1), Darıca sahilinden Gebze merkezi ve Gebze Gar (Marmaray aktarması) üzerinden Gebze Organize Sanayi Bölgesi'ne uzanan 15,4 km'lik, 11 istasyonlu bir hattır."),
  P("Bir metro hattının ne kadar kullanılacağı yalnızca hattın kendisine değil, insanların istasyona ne kadar kolay ulaşabildiğine de bağlıdır. İstasyona yürüme mesafesinde oturmayanlar metroya ancak bir otobüsle bağlanabilir; otobüs ağı metroya göre düzenlenmezse hat potansiyelinin altında kalır. Kocaeli Sürdürülebilir Kentsel Ulaşım Planı (SKUP) da otobüslerin ve personel servislerinin raylı sistemle bütünleştirilmesini hedeflemektedir (Kocaeli Büyükşehir Belediyesi, 2024, s. 17, 32). Hat henüz açılmadığı için bu soruyu şimdi sormak, otobüs ağının açılıştan önce düzenlenmesine katkı sağlayabilir."),
  H2("1.2 Amaç ve araştırma soruları"),
  P("Çalışmanın amacı, M1 metrosuna erişimi bina düzeyinde ölçmek, metroya bağlantısı zayıf kalacak bölgeleri belirlemek ve bu bölgeler için yere bağlı öneriler geliştirmektir. Üç araştırma sorusu sorulmuştur:"),
  ...sira([
    "Metro istasyonlarına kimler yürüyerek ulaşabilecek ve yaygın kullanılan 800 m daire yöntemi bunu ne kadar doğru ölçüyor?",
    "Yürüme mesafesi dışında kalanlar metroya bugünkü otobüs ağıyla nasıl bağlanıyor; bağlantının zayıf olduğu bölgeler nereler ve oralar için ne önerilebilir?",
    "Metro, seçilen yolculuklarda kapıdan kapıya süreyi ve belirli bir sürede varılabilen nüfusu nasıl değiştiriyor?",
  ], "soru"),
  H2("1.3 Çalışmanın katkısı"),
  P("Metroyu bu çalışma tasarlamamaktadır; çalışma hattın kendisini değil, hatta erişimi incelemektedir. Özgün yönleri şunlardır:"),
  ...madde([
    "**Bina düzeyinde ölçüm:** Mahalle nüfusu binalara dağıtıldığı için erişim sokak sokak değerlendirilebilmektedir. Her bina için istasyona yürüme süresi ve metroya giden otobüs bağlantısının sıklığı hesaplanmıştır.",
    "**Yere bağlı öneri:** Bağlantısı zayıf binalar kümelenmiş ve her kümeye sorunun türüne göre bir öneri (yeni besleyici hat, sefer artışı, yaya bağlantısı, çağrılı hizmet) ve en yakın istasyona bir güzergâh atanmıştır.",
    "**Herkesin sorgulayabileceği bir web haritası:** Haritada bir noktaya tıklandığında en yakın istasyona yürüme süresi ve o yerdeki binaların otobüsle metroya bağlantısı görülebilmektedir.",
    "**Tekrarlanabilirlik ve yaygınlaştırma:** Tüm adımlar numaralı SQL ve Python dosyaları olarak kayıtlıdır (Ek A). İstasyon konumları değiştirilerek aynı zincir başka raylı sistem projelerine uygulanabilir; SKUP'un izleme göstergelerinden \"500 m yürüme yarıçapında toplu taşımaya erişebilen nüfus\" (s. 49) bu yöntemle mahalle düzeyinde üretilebilir.",
  ]),
  H2("1.4 Ödev beklentileriyle ilişki"),
  ...tabloBlok("Ödev tanımındaki beklentiler ve raporda karşılık geldikleri bölümler", null,
    ["Beklenti", "Bu projede karşılığı", "Bölüm"],
    [
      ["Grafik ve görsel anlatım", "Ortak şablonlu 8 harita paftası (QGIS), grafikler, sunum", "4, 5"],
      ["Mekânsal analiz (uydu görüntüsü, coğrafi veri)", "Ağ tabanlı yürüme alanları, dasimetrik nüfus (uydu görüntüsünden çıkarılmış bina ayak izleri), kümeleme, senaryo süreleri", "3, 4"],
      ["CBS yazılımları", "QGIS 4.2, PostGIS, pgRouting, GDAL, Leaflet", "2.5, 3, 5"],
      ["Konumsal veritabanı (toplama, depolama, saklama, güncelleme)", "PostgreSQL/PostGIS'te 6 şema, veri envanteri tablosu, ham verinin korunması, numaralı yeniden üretim zinciri", "2, Ek A–B"],
      ["Disiplinlerarası uyum", "Şehir ve ulaşım planlaması (TOD, TCQSM hizmet düzeyi), coğrafya (dasimetrik nüfus), bilişim (SQL, web)", "3, 6"],
      ["Yayınlanabilirlik ve yaygınlaşma etkisi", "Sunucusuz web haritası; aynı zincirin başka hatlara uygulanabilmesi", "5, 6.3"],
    ], [3.2, 6, 1.2]),
);

// =====================================================================================
// 2 ÇALIŞMA ALANI VE VERİ
// =====================================================================================
ekle(
  H1("2. Çalışma Alanı ve Veri"),
  H2("2.1 Çalışma alanı"),
  P("Metro Darıca ve Gebze ilçelerinden geçmektedir. Akse Sapağı, Adliye ve Yenikent istasyonlarının yürüme alanları komşu Çayırova ilçesine taştığı için (Yenikent'in 15 dakikalık yürüme alanının %61'i) Çayırova da etki alanı olarak çalışmaya katılmıştır; dışarıda bırakılsaydı bu istasyonların etkilediği nüfus olduğundan az görünecekti. Çalışma alanı 63 mahalleden oluşmakta ve TÜİK 2025 verisine göre 812.804 kişiyi kapsamaktadır: Çayırova 162.262, Darıca 235.632, Gebze 414.910 (Harita 1)."),
);
harita("01_calisma_alani", "Çalışma alanı: Darıca, Gebze ve Çayırova mahallelerinin nüfus yoğunluğu ve M1 metro hattı.");
ekle(
  H2("2.2 Veri kaynakları"),
  P("Çalışmada yalnızca açık ya da kamuya açık veri kullanılmıştır. Kaynaklar Tablo 2'de özetlenmiştir; her veri setinin kaynağı, lisansı, tarihi ve güncelleme sıklığı veritabanındaki **meta.veri_envanteri** tablosunda da kayıtlıdır (Ek B)."),
  ...tabloBlok("Veri kaynakları", "meta.veri_envanteri; belgeler/ADIM_GUNLUGU.md.",
    ["Kaynak", "İçerik", "Kullanım", "Tarih / lisans"],
    [
      ["OpenStreetMap (Geofabrik Türkiye özütü)", "Yol ağı, idari sınırlar, M1 hattı ve 11 istasyon (Wikidata bağlantılı), Marmaray istasyonları, arazi kullanımı", "Yaya ağı, mahalle sınırları, istasyonlar, konut dışı alan ayıklama", "13.12.2026 / ODbL"],
      ["TÜİK ADNKS (MEDAS)", "63 mahallenin nüfusu ve 18 yaş altı nüfusu", "Dasimetrik nüfus", "2025 / kaynak gösterilerek"],
      ["Overture Maps, buildings", "91.391 bina ayak izi (67.818'i Microsoft'un uydu görüntüsünden makine öğrenmesiyle çıkardığı, 23.573'ü OSM)", "Nüfusun binalara dağıtılması", "sürüm 2026-11-18.0 / ODbL, CDLA-P 2.0"],
      ["Overture Maps, places", "14.285 işletme ve hizmet noktası", "İstasyon çevresindeki varış noktaları", "sürüm 2026-11-18.0 / CDLA-P 2.0"],
      ["e-komobil (Kocaeli BB)", "67 hat, 134 hat-yön, 1.905 durak, 12.737 kalkış saati", "Otobüs–metro bağlantısı, senaryolar", "Aralık 2026 / kamuya açık bilgi"],
      ["Moovit", "14 hat-yönün yolculuk süresi", "Otobüs hızı kalibrasyonu (16 km/sa)", "Aralık 2026"],
      ["Resmî ve ikincil kaynaklar", "Hat uzunluğu ve istasyon sayısı, uçtan uca süre (basın), SKUP, ÇŞB plan raporu, emisyon katsayıları", "Senaryolar, kontrol, CO₂", "Kaynaklar bölümü"],
    ], [2.6, 4.2, 3.2, 2.2], { boyut: 17 }),
  H2("2.3 Verinin toplanması"),
  P("**OpenStreetMap:** Türkiye OSM dosyası indirilmiş, çalışma alanı kutusu GDAL/ogr2ogr ile kesilerek PostGIS'e yüklenmiştir. Ulaşımla ilgili etiketler (railway, public_transport, amenity, building:levels vb.) ayrı sütunlara alınmıştır. Overpass API önce denenmiş, sunucu yoğunluğu nedeniyle yanıt alınamamıştır; dosyadan çalışmak aynı zamanda tekrarlanabilirlik sağlamıştır."),
  P("**Otobüs verisi:** Kocaeli için açık bir GTFS (standart tarife veri biçimi) bulunamamıştır. e-komobil sitesinin robots.txt dosyası durak ve saat verisini getiren servisi otomatik erişime kapattığından **otomatik veri çekme yapılmamıştır**. 67 hattın sayfası tarayıcıda açılarak kaydedilmiş; durak sırası, adı, kimliği, koordinatı ve saat tablosu bir Python betiğiyle (scripts/04) kaydedilen dosyalardan ayıklanmıştır. e-komobil yalnızca ilk duraktan kalkış saatlerini vermektedir; ara duraklara geçiş saati yoktur."),
  P("**TÜİK nüfusu:** MEDAS'tan alınan mahalle nüfusu dosyası SQL içinde düzenli ifadeyle ayrıştırılmış, ad eşleştirmesi Türkçe büyük harf kurallarıyla yapılmıştır. Üç istisna (ör. Gebze \"Muallimköy Mah.\" ↔ OSM \"Muallim Mahallesi\") gerekçesiyle ayrı bir tabloda tutulmaktadır. 63 OSM mahalle poligonunun hepsi bir TÜİK kaydıyla eşleşmiş; ilçe toplamları TÜİK ilçe toplamlarıyla aynıdır."),
  P("**Overture Maps:** Bina ve yer katmanları Overture'ın komut satırı aracıyla aynı kutu ve sürümle indirilmiştir."),
  H2("2.4 Veri kalitesi ve düzeltmeler"),
  P("Ham veri hiçbir aşamada değiştirilmemiştir. Bulunan hatalar gerekçeleriyle ayrı dosyalarda tutulmuş ve yükleme sırasında uygulanmıştır:"),
  ...madde([
    "504 hattının bir durağı komşularından 8,6 km uzakta görünüyordu. Konum düzeltmesi **veri/duzeltme/durak_konum_duzeltme.csv** dosyasına yazılmış; hat uzunluğu 30,4 km'den 13,9 km'ye inmiş ve dönüş yönüyle (13,2 km) uyumlu hâle gelmiştir.",
    "421 ve 423 hatlarında üç kayıtta durak listesi başka bir yerdeki durağın kimliğini içeriyordu (komşuları birkaç yüz metre arayla dururken 3–7 km sıçrama). Bu durakların konumu doğru olduğundan yalnızca o sıradaki kayıt dışlanmıştır (**hat_durak_dislama.csv**).",
    "520 dönüş yönünün saat tablosu sitede boştur; bu yön için karşı yönün sefer sayısı kullanılmıştır.",
    "OSM'de yoğun mahallelerde bina neredeyse hiç çizilmemiştir (örneğin 11.390 kişilik Gebze Hürriyet'te 19 bina). Bu nedenle nüfus dağıtımında Overture bina verisi kullanılmıştır (Bölüm 3.2).",
  ]),
  H2("2.5 Konumsal veritabanı"),
  P("Tüm veri PostgreSQL 17 üzerinde PostGIS 3.7 ve pgRouting 4.0 eklentileriyle **cbs_metro** veritabanında tutulmaktadır. Veritabanı konuya göre altı şemaya ayrılmıştır (Tablo 3). Analizler metre cinsinden ve düşük bozulmayla yapılabilmesi için Türkiye'nin ulusal projeksiyonu **TUREF/TM30 (EPSG:5254)** üzerinde yürütülmüştür; Web Mercator bu enlemde mesafeleri yaklaşık %30 büyüttüğünden analizde kullanılmamış, yalnızca web gösteriminde WGS84'e dönüştürülmüştür."),
  ...tabloBlok("Veritabanı şemaları", null,
    ["Şema", "İçerik"],
    [
      ["ham", "İndirildiği hâliyle, değiştirilmeyen veri (OSM, e-komobil, TÜİK, Overture)"],
      ["ulasim", "Metro hattı ve istasyonlar, yaya ağı (37.468 kenar, 26.474 düğüm), otobüs hat, durak ve seferleri"],
      ["nufus", "İlçe ve mahalle sınırları, TÜİK nüfusu, binalar ve dasimetrik nüfus"],
      ["poi", "Okul, sağlık ve kültür tesisleri (OSM), varış noktaları (Overture places)"],
      ["analiz", "Erişim alanları, etki tabloları, otobüs–metro bağlantısı, kümeler, senaryolar, endeks"],
      ["meta", "Veri envanteri (29 kayıt), ad eşleştirme istisnaları, veri düzeltme kayıtları"],
    ], [1.5, 8.5]),
  P("Verinin **güncellenmesi** numaralı dosya zinciriyle yapılmaktadır: kaynak veri yenilendiğinde (ör. yeni bir otobüs tarifesi ya da metro açıldıktan sonra kesinleşen istasyon girişleri) ilgili dosyadan başlanarak sonraki adımlar yeniden çalıştırılır (Ek A). Proje klasörü git ile sürüm kontrolü altındadır."),
);

// =====================================================================================
// 3 YÖNTEM
// =====================================================================================
ekle(
  H1("3. Yöntem"),
  P("Yöntem dört adımdan oluşmaktadır: veri toplama, konumsal veritabanında saklama, SQL ve pgRouting ile analiz, QGIS ve web haritasıyla sunum. Analizlerin tamamı veritabanında SQL ile yapılmış; QGIS sonuçların görsel kontrolü ve harita üretimi için kullanılmıştır. Bu bölümde analiz adımları açıklanmaktadır."),
  H2("3.1 Nüfusun binalara dağıtılması"),
  P("TÜİK nüfusu mahalle düzeyindedir; oysa istasyona erişim sokak sokak değişmektedir. Bu nedenle mahalle nüfusu, mahalledeki konut binalarına **dasimetrik dağıtım** ile paylaştırılmıştır (Mennis, 2003). Dasimetrik dağıtım, bir alanın toplam nüfusunu içindeki yardımcı bir veriye göre alt birimlere dağıtmaktır; burada yardımcı veri binaların taban alanıdır."),
  P("**Bina ayak izi**, binanın tepeden bakıldığında görünen dış çizgisidir. Overture'daki ayak izlerinin çoğu Microsoft'un uydu görüntülerinden makine öğrenmesiyle çıkarılmıştır. Bu çalışmada uydu görüntüsü doğrudan sınıflandırılmamış, bu hazır ürün kullanılmıştır. **Taban alanı**, ayak izi çokgeninin alanıdır ve PostGIS ST_Area işleviyle EPSG:5254'te metrekare olarak hesaplanmıştır."),
  P("Konut dışı yapıların nüfus almaması için binalar önce ayıklanmıştır. 91.391 binadan 72.662'si **konut olabilecek bina** olarak seçilmiş, 18.729'u Tablo 4'teki kurallarla dışlanmıştır."),
  ...tabloBlok("Konut olabilecek bina seçiminde dışlanan yapılar", "nufus.yapi.dislama_nedeni (sql/06_dasimetrik.sql).",
    ["Dışlama nedeni", "Yapı sayısı"],
    [
      ["Taban alanı 30 m²'den küçük (kulübe, depo, trafo vb.)", "10.613"],
      ["Binanın ortası OSM'de konut dışı arazi kullanımında (sanayi, ticaret, taş ocağı, inşaat, mezarlık…)", "5.384"],
      ["Overture yapı türü konut dışı (sanayi, tarım, ibadet, eğitim, ticaret, sağlık…)", "1.540"],
      ["Taban alanı 3.000 m²'den büyük (çoğu fabrika ve depo)", "879"],
      ["OSM'de okul, üniversite, hastane, spor ya da cezaevi alanında", "289"],
      ["Yeraltı yapısı", "24"],
      ["**Toplam dışlanan**", "**18.729**"],
    ], [8, 2], { sag: [1] }),
  P("Mahalle nüfusu, konut olabilecek binalara taban alanlarıyla orantılı olarak dağıtılmıştır:"),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 }, children: runs("*bina nüfusu = mahalle nüfusu × bina taban alanı ÷ mahalledeki konut binalarının toplam taban alanı*") }),
  P("Örneğin Gebze Hürriyet Mahallesi'nde 11.390 kişi, 1.839 konut binası ve toplam 227.686 m² taban alanı vardır. 150 m²'lik bir binaya 11.390 × 150 ÷ 227.686 ≈ 7,5 kişi, 600 m²'lik bir apartman bloğuna yaklaşık 30 kişi düşmektedir. Böylece geniş bir blok küçük bir müstakil evden daha çok nüfus almaktadır."),
  P("72.662 bir **bina** sayısıdır; daire ya da hane sayısı değildir. Bina başına ortalama 11,2 kişi düşmekte, medyan taban alanı 144 m²'dir. Overture'daki binaların yalnızca %1,7'sinde kat ya da yükseklik bilgisi bulunduğundan ağırlık olarak kat alanı değil taban alanı kullanılmış; mahalle içinde kat yüksekliği eşit varsayılmıştır. **Kontrol:** dağıtılan nüfus üç ilçede de TÜİK toplamına birebir eşittir; konut binası olmayan mahalle yoktur."),
  H2("3.2 Bina verisinin bağımsız kontrolü"),
  P("Uydu kaynaklı bina sayısı, Çevre ve Şehircilik Bakanlığı'nın 2018 tarihli Gebze plan açıklama raporundaki saha sayımıyla karşılaştırılmıştır. Raporda Hürriyet, Yavuz Selim, Ulus ve Mevlana mahallelerini kapsayan 201,6 hektarlık planlama alanında 4.522 yapı sayılmıştır (hektar başına 22,4). Overture verisinde Hürriyet ve Yavuz Selim mahallelerinin tamamında (198 ha) 4.154 bina vardır (hektar başına 21,0); OSM'de ise aynı alanda yalnızca 50 bina (hektar başına 0,25) çizilmiştir. Sınırlar birebir örtüşmediği için bu karşılaştırma kesin bir doğrulama değil, büyüklük düzeyi kontrolüdür; yoğunluk düzeyi tutmaktadır. Aynı raporda 2017 için Hürriyet'te 3.015 hane bulunduğu ve alandaki yapıların %74'ünün 1–2 katlı olduğu belirtilmektedir; bu, bina başına yaklaşık 1,6 hane anlamına gelir ve bina sayısıyla tutarlıdır. Tablo 5, OSM'nin yoğun mahallelerdeki eksikliğini göstermektedir."),
  ...tabloBlok("Yoğun mahallelerde OSM ve Overture bina sayıları", "nufus.bina (OSM), nufus.yapi (Overture); ÇŞB (2018), s. 4, 21.",
    ["Mahalle", "Nüfus (2025)", "OSM bina", "Overture bina"],
    [
      ["Gebze Hürriyet", "11.390", "19", "2.004"],
      ["Gebze Yavuz Selim", "11.015", "31", "2.150"],
      ["Gebze Mustafapaşa", "20.390", "43", "1.021"],
      ["Gebze Arapçeşme", "36.293", "133", "2.357"],
      ["Darıca Kazımkarabekir", "45.281", "133", "2.783"],
    ], [4, 2, 2, 2], { sag: [1, 2, 3] }),
  H2("3.3 Yaya ağı ve istasyon erişim alanları"),
  P("**Yaya ağı:** OSM'deki yayaların kullanabildiği yollar yalnızca gerçek kavşaklarda (iki yolun paylaştığı OSM düğümlerinde) bölünerek bir ağ topolojisi kurulmuştur. Her kesişimden bölmek köprü ve alt geçitleri alttaki yola bağlayıp sahte kavşaklar üreteceği için bu yöntem seçilmiştir. Sonuçta 3.058 km uzunluğunda 37.468 kenar ve 26.474 düğüm elde edilmiş; kenarların %98,5'i birbirine bağlı tek büyük ağdadır ve analizler bu ana ağda yapılmıştır. Kenar maliyeti yürüme süresidir: uzunluk ÷ 1,25 m/sn (≈4,5 km/sa)."),
  P("**İstasyon girişleri:** İnşaatı süren istasyonların giriş yerleri bilinmemektedir. Bu nedenle istasyon merkezinin 100 m çevresindeki her ağ düğümü olası bir giriş sayılmış, girişten perona yürüme süresi kuş uçuşu mesafeden eklenmiştir. Ana senaryo 100 m'dir; 0, 50, 150 ve 200 m de denenmiştir (Bölüm 6.1). Noktaların ağa bağlanmasında yalnızca en yakın düğümü kullanmak hatalı sonuç vermiştir: Yenikent'te istasyon 30 m ötedeki sokak yerine 175 m'lik çıkmaz bir patikanın ucuna bağlanmış, 96 m uzaktaki bir durağa 784 m yürüme çıkmıştır. Bu nedenle istasyonlar, duraklar ve binalar ağa iki yolla bağlanmış ve kısa olan kullanılmıştır: en yakın düğüme kuş uçuşu ya da en yakın yola dik inip yolun iki ucuna."),
  P("**Erişim alanları:** Her istasyondan pgRouting'in pgr_drivingDistance işleviyle 15 dakikaya (900 sn) kadar yürünebilen ağ hesaplanmıştır. Süre bir kenarın ortasında bitiyorsa kenarın yalnızca yürünebilen kısmı alınmış (ST_LineSubstring), erişim alanı ulaşılan yol parçalarının 50 m tamponu olarak tanımlanmıştır. Böylece 5, 10 ve 15 dakikalık **eş-süre alanları** (izokron) elde edilmiştir. İki istasyona yakın oturan birinin iki kez sayılmaması için istasyon alanları ayrıca birleştirilmiş (koridor) ve nüfus sayımında binanın noktasının alan içinde olup olmadığına bakılmıştır."),
  P("**800 m daire karşılaştırması:** Toplu taşıma odaklı kentsel gelişim (TOD) literatüründe istasyon çevresine 800 m'lik (yarım mil) kuş uçuşu daire çizilmesi yaygındır ve bu yaklaşık 10 dakikalık yürüyüş kabul edilir (Guerra vd., 2012). Bu dairenin içindeki nüfus, yol ağında gerçekten 10 dakikada yürünebilen alanın nüfusuyla karşılaştırılmıştır. Ayrıca her istasyon için **yaya havzası oranı** (ağ tabanlı alanın aynı süredeki kuramsal daireye oranı) hesaplanmıştır; oran 1'e yaklaştıkça sokak dokusu geçirgenleşir."),
  H2("3.4 Otobüs–metro bağlantısı"),
  P("**Aktarma durağı:** İstasyon girişinden yol ağı üzerinden en çok 5 dakika (300 sn) yürüme mesafesindeki otobüs durağıdır."),
  P("**Hat sınıfları:** M1 ekseninin 300 m tamponu metro koridoru olarak tanımlanmış; her hat-yön için koridor içindeki uzunluk ve aktarma durağına uğradığı istasyon sayısı hesaplanmıştır. Yalnızca paralellik oranı yanıltıcıdır: 30 km'lik bir hat metronun 13 km'sini tekrarlasa da oranı %43 kalır. Bu nedenle iki ölçüt birlikte kullanılmıştır (Tablo 6)."),
  ...tabloBlok("Otobüs hattı sınıfları (hat-yön başına)", "sql/08_otobus_metro.sql.",
    ["Sınıf", "Kural", "Anlamı"],
    [
      ["Paralel", "≥3 istasyon ve hattın ≥%50'si koridorda", "Metroyu tekrarlıyor; yeniden düzenleme adayı"],
      ["Uzun ortak kesim", "≥3 istasyon ve koridorda ≥5 km (ama <%50)", "Ortak kesim kısaltılıp hat istasyonda bitirilebilir"],
      ["Kısmen paralel", "≥2 istasyon ve koridorda ≥3 km", "Sınırlı örtüşme"],
      ["Besleyici", "En az bir istasyona aktarma, kısa ortak kesim", "Metroyu besliyor"],
      ["Metroya dokunmuyor", "Hiçbir aktarma durağından geçmiyor", "Metroyla ilişkisiz"],
    ], [2.3, 4, 4]),
  P("**Binanın metroya bağlantısı:** Bina istasyonun 15 dakikalık yürüme alanındaysa bağlantı \"yürüme\" sayılmıştır. Değilse binadan yol ağında 5 dakika içindeki duraklar bulunmuş; bu duraklardan geçip daha sonra bir aktarma durağına varan hatların hafta içi sabah 07–09 arasındaki ilk durak kalkışları toplanmıştır. Sıklık eşikleri TCQSM'in hizmet düzeylerinden alınmıştır (TCRP, 2013): 2 saatte en az 8 sefer (≤15 dk aralık) **sık**, 4–7 sefer **orta**, 1–3 sefer **seyrek**. Durak olup da metroya giden hat yoksa ya da 5 dakikada durak yoksa ayrı sınıflar verilmiştir. Yalnızca tek aktarma (otobüs → metro) hesaba katılmış, otobüs + otobüs + metro yolculuğu dışarıda bırakılmıştır."),
  H2("3.5 Bağlantısı zayıf bölgeler için öneri"),
  P("Yürüme alanı dışında kalıp seyrek otobüs bağlantısı olan, durağı olup metroya hattı olmayan ya da 5 dakikada durağı olmayan binalar \"zayıf bağlantılı\" sayılmıştır (79.498 kişi). Bu binalar PostGIS'in ST_ClusterDBSCAN işleviyle yoğunluğa dayalı olarak kümelenmiştir (Ester vd., 1996). Komşuluk eşiği (eps) 300 m'dir: bir durağın hizmet alanı yaklaşık 5 dakikalık yürüyüştür (375 m yol, dolaylılık ~1,2 ile ≈300 m kuş uçuşu). 1.000 kişiden küçük kümelere öneri yapılmamıştır."),
  P("Her kümeye sırayla uygulanan kurallarla bir öneri türü atanmıştır:"),
  ...madde([
    "**Kırsal, çağrılı hizmet:** Dasimetrik nüfus 1 km²'lik hücrelere toplanmış; kümenin nüfusunun çoğu km²'de 300 kişiden seyrek hücrelerdeyse (Eurostat/BM Kentleşme Derecesi eşiği; Eurostat, 2021) düzenli hat yerine talebe duyarlı, çağrılı bir hizmet (DDRT) önerilmiştir.",
    "**Yaya bağlantısı / durak yeri:** Kümenin nüfusunun en az yarısı, metroya giden sık bir hattın durağına 400 m kuş uçuşu içindeyse (TCQSM'in klasik durak etki alanı) ama ağ üzerinden 5 dakikada ulaşamıyorsa sorun hat değil yürüme yoludur.",
    "**Sefer sıklığını artır:** Seyrek otobüs bağlantısı baskınsa mevcut hatların sıklığı artırılmalıdır.",
    "**Yeni besleyici hat:** Diğer durumlar (çoğunlukla 5 dakikada durak yok).",
  ]),
  P("Güzergâh için kümenin nüfus ağırlık merkezinden en yakın istasyona, otobüslerin kullanabileceği yollarda (servis yolu, patika ve arazi yolu hariç) pgRouting ile en kısa yol hesaplanmıştır. Süre, kalibre edilmemiş 15–20 km/sa ticari hızla aralık olarak verilmiştir. Güzergâhlar kavramsal koridordur; tek yön ve dönüş yasakları denetlenmemiştir."),
  H2("3.6 Senaryo bazlı yolculuk süreleri"),
  P("Önemli yolculuk amaçları için sekiz senaryo kurulmuştur: OSB'ye işe giriş ve çıkış, Gebze Gar (Marmaray ve hızlı tren aktarması), Darıca Sahil (pazar), Stadyum (maç akşamı), Fatih ve Farabi devlet hastaneleri (mesai), Gebze merkez (sabah). Her bina için **kapıdan kapıya süre** (yürüme + bekleme + araç içi + varışta yürüme) bugün ve metroyla hesaplanmıştır."),
  ...madde([
    "**Bugün:** varışa en çok 45 dakika yürüme ya da aktarmasız tek otobüs (binadan durağa ≤5 dk, bekleme, otobüs, duraktan varışa ≤5 dk).",
    "**Metroyla:** istasyona en çok 15 dakika yürüme ya da otobüs, ardından metro ve perondan çıkış (1 dk). Kişi metroyu yalnızca daha kısaysa seçer.",
    "**Otobüs hızı:** 16 km/sa. Moovit'teki hat süreleri, durak sayısı bizim e-komobil verimizle tutan 14 hat-yönden kalibrasyon için kullanılmıştır (15,3–16,9 km/sa).",
    "**Bekleme:** iki uç hesaplanmıştır. Rastgele gelen yolcu her binişte ortalama aralığın yarısı kadar bekler; tarifeye bakan yolcu ilk binişte beklemez.",
    "**Metro:** uçtan uca 19–22 dk (basın); sefer aralığı açıklanmadığı için 5 ve 10 dk. İyimser = 19 dk + 5 dk aralık, kötümser = 22 dk + 10 dk aralık. Sonuçlarda temkinli birleşim (tarifeli bekleme, kötümser metro) kullanılmıştır.",
  ]),
  P("Ölçü olarak **kümülatif fırsat erişilebilirliği** (belirli bir sürede, burada 45 dakikada, varabilen nüfus) ve nüfus ağırlıklı ortalama süre kullanılmıştır (Geurs ve van Wee, 2004). Bu ölçü kaç kişinin gidebileceğini gösterir, kaç kişinin gideceğini değil; yolculuk talebi (Kocaeli Kart, mobil hat verisi) açık olmadığından ölçülmemiştir. Süre kazancı yalnızca bugün aktarmasız gidebilenler için hesaplanmış, bugün aktarmasız ulaşamayan nüfus ayrıca raporlanmıştır."),
  H2("3.7 Mahalle etki endeksi"),
  P("Mahallelerin metrodan ne kadar yararlandığını sıralamak için üç gösterge birleştirilmiştir: nüfusun istasyona 15 dakikada yürüyebilen payı (+), sekiz senaryonun ortalama süre kazancı (+) ve zayıf bağlantılı nüfus payı (−). Göstergeler min–maks yöntemiyle 0–1 arasına ölçeklenmiştir. Tek bir ağırlık seçmek keyfi olacağından ağırlıklar 0,1 adımla değiştirilerek 66 kombinasyonun tümü denenmiş, her mahallenin ilk 10'da kaldığı kombinasyon sayısı çıkarılmıştır. Göstergeler bağımsız değildir (zayıf bağlantı payı ile diğerleri arasında r = −0,51 ve −0,66); endeks yalnızca bir sıralama aracıdır."),
  H2("3.8 CO₂ senaryosu"),
  P("Çevresel etki iki parçada ele alınmıştır. **(A) Otobüs ağının düzenlenmesi** tarifeden hesaplanabilmektedir: koridor içinde paralel ve uzun ortak kesimli hatların hafta içi günlük otobüs-km'si, 35–45 L/100 km yakıt tüketimi ve 2,51 kg CO₂/L dizel katsayısıyla çarpılmıştır. **(B) Otomobilden metroya geçiş** için veri yoktur; bu nedenle açık varsayımlı bir \"eğer\" senaryosu kurulmuştur: günde 10–20 bin otomobil yolculuğu (resmî günlük kapasite olan 330 bin yolcunun %3–6'sı), 5–10 km ortalama uzunluk, 0,17 kg CO₂/km. Yıllık değerler 250 iş günü üzerinden hesaplanmıştır. Metronun ek yolcu için ek emisyonu marjinal yaklaşımla sıfır kabul edilmiştir."),
  H2("3.9 Harita üretimi"),
  P("Sekiz harita paftası PyQGIS betiğiyle (scripts/10) ortak bir şablonda üretilmiştir. Başlıklar sorunun ya da bulgunun kendisidir; ölçek çubuğu, kuzey oku, lejant ve kaynak her paftada aynı yerdedir. Renkler verinin işine göre seçilmiştir: büyüklük için tek tonlu sıralı palet, iyiden kötüye sıra için ıraksak palet, kategoriler için en çok üç ton. Bütün paletler renk körlüğü ayrımı ve zemine karşı kontrast için bir doğrulama betiğiyle denetlenmiştir. Metro çizgisi tematik renklerle yarışmasın diye nötr koyu gri seçilmiştir."),
);

// =====================================================================================
// 4 BULGULAR
// =====================================================================================
ekle(
  H1("4. Bulgular"),
  H2("4.1 Raylı sisteme yürüme erişimi: bugün ve metroyla"),
  P("Marmaray'ın çalışma alanındaki beş istasyonuna (Çayırova, GTÜ-Fatih, Osmangazi, Darıca, Gebze) M1 ile aynı yöntemle 15 dakikada yürüyebilen nüfus 85.715 kişidir (%10,5). Yalnız M1 istasyonlarına yürüyebilen nüfus 313.194 kişidir (%38,5); iki sistem birlikte 356.372 kişiye (%43,8) hizmet etmektedir (Şekil 1). Metro, raylı sisteme yürüyebilen nüfusu yaklaşık dört katına çıkarmaktadır; ancak nüfusun %56'sı metroya ancak bir otobüsle bağlanabilecektir. Karşılaştırma için: SKUP'a göre Kocaeli genelinde 2021'de toplu taşıma yolculuklarının %7,5'i raylı sistemle yapılmıştır (s. 10); bu il geneli bir değerdir ve İzmit tramvayını da kapsar."),
  ...sekil(path.join(__dirname, "gorsel/g1_rayli_erisim.png"), 16, "Raylı sistem istasyonuna 15 dakikada yürüyebilen nüfus: bugün (Marmaray) ve metro açıldıktan sonra.", "analiz.rayli_erisim_karsilastirma (sql/16)."),
  H2("4.2 İstasyon erişim alanları"),
  P("İstasyonlardan yol ağı üzerinde 10 dakikada 200.863 kişiye (%24,7), 15 dakikada 313.194 kişiye (%38,5) ulaşılmaktadır (Harita 2, Tablo 7). 15 dakikalık koridorda 80.650 kişi 18 yaşın altındadır; OSM'ye göre 40 okul ve 15 sağlık tesisi bulunmaktadır (OSM'deki okul sayısı eksik olabilir, MEB verisiyle karşılaştırılmamıştır)."),
  ...tabloBlok("Metro koridorunda yürüme mesafesindeki nüfus (istasyonlar birleşik, örtüşmesiz)", "analiz.koridor_etki (sql/07); giriş alanı 100 m.",
    ["Yürüme süresi", "Alan (km²)", "Nüfus", "Üç ilçe nüfusuna oranı", "18 yaş altı", "Okul", "Sağlık"],
    [["5 dk", "3,6", "62.285", "%7,7", "15.610", "9", "8"], ["10 dk", "11,4", "200.863", "%24,7", "51.027", "32", "13"], ["15 dk", "19,8", "313.194", "%38,5", "80.650", "40", "15"]],
    [1.6, 1.4, 1.5, 1.9, 1.5, 1, 1], { sag: [1, 2, 3, 4, 5, 6] }),
);
harita("02_yurume_erisim", "İstasyonlara yol ağı üzerinden 5, 10 ve 15 dakikalık yürüme alanları ve 800 m kuş uçuşu daireler.");
ekle(
  P("İstasyonlar arasında büyük farklar vardır (Tablo 8). En kalabalık 15 dakikalık alanlar Akse Sapağı (77.756), Gebze Kent Meydanı (67.617) ve Stadyum'dur (60.010). Darıca Sahil'de alanın bir kısmı deniz olduğu, Adliye'de ise otoyol ve demiryolu yürümeyi uzattığı için nüfus düşüktür. OSB istasyonunun 15 dakikalık yürüme alanında yalnızca 191 kişi yaşamaktadır; bu istasyon bir varış noktasıdır."),
  ...tabloBlok("İstasyon başına yürüme nüfusu, 800 m daireyle karşılaştırma ve otobüs aktarması", "analiz.istasyon_etki, istasyon_etki_tampon, v_erisim_karsilastirma, istasyon_aktarma. İstasyon alanları örtüştüğü için sütun toplamı koridor nüfusundan büyüktür.",
    ["İstasyon", "5 dk", "10 dk", "15 dk", "800 m daire", "Daire ÷ 10 dk", "Yaya havzası oranı (10 dk)", "Aktarma hattı"],
    [
      ["Darıca Sahil", "1.051", "4.167", "12.119", "8.715", "2,09", "0,32", "6"],
      ["Darıca Cumhuriyet Meydanı", "8.515", "22.239", "35.016", "27.217", "1,22", "0,62", "24"],
      ["Farabi Devlet Hastanesi", "7.962", "27.124", "52.230", "37.907", "1,40", "0,68", "23"],
      ["Gebze Gar", "5.970", "22.273", "46.723", "34.348", "1,54", "0,64", "37"],
      ["Fatih Devlet Hastanesi", "8.765", "25.718", "53.514", "42.260", "1,64", "0,55", "50"],
      ["Gebze Kent Meydanı", "7.026", "31.158", "67.617", "45.287", "1,45", "0,68", "56"],
      ["Stadyum", "4.196", "25.482", "60.010", "40.748", "1,60", "0,65", "41"],
      ["Akse Sapağı", "11.789", "39.369", "77.756", "48.191", "1,22", "0,78", "26"],
      ["Adliye", "1.649", "10.246", "32.250", "19.246", "1,88", "0,54", "20"],
      ["Yenikent", "5.330", "16.748", "26.417", "22.685", "1,35", "0,58", "12"],
      ["Organize Sanayi Bölgesi", "30", "85", "191", "1.307", "15,38", "0,18", "3"],
    ], [3.2, 1.1, 1.3, 1.3, 1.4, 1.3, 1.6, 1.2], { sag: [1, 2, 3, 4, 5, 6, 7], boyut: 16 }),
  P("Konut nüfusu istasyonun kaynak tarafını, işletme ve hizmet noktaları ise varış tarafını göstermektedir. 15 dakikalık koridor nüfusun %38,5'ini, Overture'daki 14.285 varış noktasının ise %49,5'ini içermektedir; koridor varış noktası bakımından nüfusa göre daha zengindir. Gebze Kent Meydanı (3.590 nokta) ve Stadyum (2.461 nokta) merkez karakterli, Farabi, Adliye, Gebze Gar, Yenikent ve Darıca Cumhuriyet Meydanı ise konut karakterli istasyonlardır."),
  H2("4.3 800 m daire yöntemi nüfusu fazla sayıyor"),
  P("Kuş uçuşu 800 m daire, yol ağında gerçekten 10 dakikada yürünebilen alanın nüfusunu istasyona göre 1,2 ile 2,1 kat fazla saymaktadır (Şekil 2). En büyük fark Darıca Sahil'de (2,09 kat; dairenin yaklaşık yarısı deniz) ve Adliye'dedir (1,88 kat; otoyol ve demiryolu yürüme yolunu uzatıyor). Sanayi alanındaki OSB istasyonunda oran 15 kata çıkmaktadır. Bu fark önemlidir: daireyle planlama yapılırsa \"zaten yürüyebiliyor\" sayılan ama gerçekte besleyici otobüse ihtiyaç duyan yerler gözden kaçar. Bulgu, yarım millik dairenin istasyon havzasını iyi temsil etmediğini gösteren literatürle de uyumludur (Guerra vd., 2012)."),
  ...sekil(path.join(__dirname, "gorsel/g2_daire_ag.png"), 15, "İstasyon başına 800 m kuş uçuşu dairedeki nüfus ile yol ağında 10 dakikada yürünebilen alandaki nüfus. Etiket: daire ÷ yol ağı. OSB istasyonu ölçek nedeniyle gösterilmemiştir (85 kişi; 15,4 kat).", "analiz.istasyon_etki, analiz.istasyon_etki_tampon (sql/07)."),
  H2("4.4 Mahallelere göre yürüme erişimi"),
  P("Gebze merkezi neredeyse tamamen yürüme mesafesindedir: Osman Yılmaz (%99,7), Hacıhalil (%100) ve Mustafapaşa (%98,2). Darıca'nın kuzey ve batısındaki altı mahallede (Osmangazi, Nenehatun, Sırasöğütler, Emek, Piri Reis, Bayramoğlu) ise nüfusun %0–4'ü yürüme mesafesindedir; bu mahallelerde toplam 112.907 kişi yaşamaktadır ve metroya ancak otobüsle bağlanabilir (Harita 3). Darıca'nın en kalabalık mahallesi Kazımkarabekir'in (45.281 kişi) %64,5'i 15 dakika içindedir. İlçe düzeyinde 15 dakikalık yürüme payı Darıca'da %42,0, Gebze'de %48,7, Çayırova'da %7,6'dır; metro Çayırova'nın yalnızca doğu kenarından geçmektedir."),
);
harita("03_mahalle_etki", "Mahalle nüfusunun istasyona 15 dakika yürüme mesafesindeki payı.");
ekle(
  H2("4.5 Her binanın metroya bağlantı türü"),
  P("Nüfusun %38,5'i istasyona yürüyebilmekte, %48,9'u ise sabah zirvesinde en çok 15 dakikada bir gelen bir otobüsle metroya bağlanabilmektedir. Böylece nüfusun **%87'si** metroya yürüyerek ya da tek ve sık bir otobüsle bağlanabilmektedir (Şekil 3, Harita 4). Orta sıklıkta otobüsle bağlanan %2,8'lik bir grup vardır. **79.498 kişinin (%9,8) bağlantısı zayıftır:** 59.900 kişinin 5 dakika içinde durağı yoktur, 14.139 kişinin otobüsü seyrektir, 5.459 kişinin durağından metroya giden hat geçmemektedir. Zayıf bağlantılı binalar Darıca'nın batısında, Gebze Barış ve Hürriyet çevresinde ve kırsal mahallelerde toplanmaktadır."),
  ...sekil(path.join(__dirname, "gorsel/g3_baglanti_turu.png"), 16, "Nüfusun metroya en iyi bağlantı türüne göre dağılımı. Mavi: yürüme ya da sık otobüs; turuncu: zayıf bağlantı.", "analiz.yapi_metro_baglanti (sql/08)."),
);
harita("05_metroya_baglanti", "Her binanın metroya en iyi bağlantısı: yürüyerek, sık, orta ya da seyrek otobüsle, ya da durak yok.");
harita("04_hat_sinif", "67 otobüs hattının metro koridoruyla ilişkisi: paralel, uzun ortak kesim ve diğer hatlar.");
ekle(
  H2("4.6 Otobüs hatlarının metroyla ilişkisi"),
  P("67 hattın 6'sı en az bir yönde metroyla büyük ölçüde aynı güzergâhı izlemektedir (paralel: 416, 417, 418, 419, 422, 507). 23 hattın ise uzun bir kesimi metroyla ortaktır (501 ailesi, 502, 510, 515, 425, 430, 440 vb.) (Harita 5). Metro açıldığında paralel hatların yolcu kaybetmesi beklenir; uzun ortak kesimli hatlar istasyonda bitirilirse aynı otobüsler metroya uzak mahalleleri beslemek için kullanılabilir. Bu liste kesin bir kaldırma önerisi değil, sefer ve güzergâh düzenlemesi için aday listesidir; karar yolcu sayımı verisiyle verilmelidir."),
  P("İstasyonların otobüs aktarma olanakları da farklıdır (Tablo 8, son sütun). Gebze Kent Meydanı (56 hat), Fatih DH (50) ve Stadyum (41) güçlü aktarma noktalarıdır. Darıca Sahil'de 6, OSB'de 3 hat vardır."),
);
ekle(
  H2("4.7 Bağlantısı zayıf bölgeler ve besleyici öneriler"),
  P("Zayıf bağlantılı binalardan en az 1.000 kişilik 22 küme çıkmıştır; bu kümelerde 63.958 kişi (zayıf bağlantılı nüfusun %80'i) yaşamaktadır (Harita 6). Öneri türlerine göre dağılım Tablo 9'da, en kalabalık kümeler için öneriler Tablo 10'da, 22 kümenin tamamı Ek C'de verilmiştir."),
  ...tabloBlok("Bağlantısı zayıf kümeler için öneri türleri", "analiz.besleyici_oneri (sql/09).",
    ["Öneri türü", "Küme", "Nüfus", "Ne zaman"],
    [
      ["Yeni besleyici hat", "9", "30.788", "Yakında metroya giden hat yok; çoğunlukla 5 dk'da durak yok"],
      ["Sefer sıklığını artır", "3", "14.187", "Metroya giden hat var ama seyrek"],
      ["Yaya bağlantısı / durak yeri", "7", "11.989", "Sık hattın durağı 400 m yakında ama ağ üzerinden 5 dk'da ulaşılamıyor"],
      ["Kırsal: çağrılı hizmet (DDRT)", "3", "6.993", "Km²'de 300 kişiden seyrek yerleşim"],
    ], [3.2, 1, 1.4, 5.4], { sag: [1, 2] }),
  ...tabloBlok("Öncelikli besleyici hat önerileri (en kalabalık kümeler)", "analiz.besleyici_oneri. Süre: önerilen güzergâhın 20 ve 15 km/sa ortalama hızla yolculuk süresi.",
    ["Küme", "Mahalleler", "Kişi", "İstasyon", "Uzunluk", "Süre", "Öneri"],
    [
      ["1", "Gebze Barış", "6.827", "Stadyum", "2,4 km", "7–10 dk", "Yeni besleyici"],
      ["2", "Darıca Kazımkarabekir, Bağlarbaşı", "5.762", "Darıca Cumhuriyet M.", "1,2 km", "4–5 dk", "Sefer artışı"],
      ["3", "Darıca Piri Reis, Cami, Bayramoğlu", "5.375", "Darıca Sahil", "2,4 km", "7–10 dk", "Yeni besleyici"],
      ["4", "Gebze Kirazpınar, Sultan Orhan", "5.108", "Stadyum", "2,8 km", "8–11 dk", "Sefer artışı"],
      ["5", "Gebze Hürriyet, Köşklü Çeşme, Mevlana", "4.401", "Fatih DH", "2,9 km", "9–12 dk", "Yeni besleyici"],
      ["7", "Darıca Bayramoğlu, Emek; Gebze Cumhuriyet", "3.692", "Darıca Sahil", "5,6 km", "17–22 dk", "Yeni besleyici"],
      ["8", "Darıca Sırasöğütler, Osmangazi; Gebze Beylikbağı", "3.564", "Gebze Gar", "2,5 km", "7–10 dk", "Yeni besleyici"],
    ], [0.9, 4.1, 1.1, 2.4, 1.3, 1.3, 1.9], { sag: [2, 4, 5], boyut: 16 }),
  P("Küme 6 (Gebze Cumaköy, Mollafenari, Kadıllı; 3.825 kişi) kırsal niteliktedir; 12,5 km'lik bir hat yerine çağrılı hizmet önerilmiştir. Yaya bağlantısı türündeki kümelerde (örneğin Çayırova Özgürlük ve Darıca Emek) sorun hattın yokluğu değil; kapalı siteler, engeller ya da OSM'de eksik patikalar nedeniyle durağa yürüme yolunun uzamasıdır. Bu, yeni hattan daha ucuz bir önlemdir. Öneriler kesin bir hat planı değildir; bu hatlarla kaç kişinin metroya bağlanabileceğini gösterir, kaç yolcu taşınacağını tahmin etmez."),
);
harita("06_besleyici_oneri", "Bağlantısı zayıf 22 bina kümesi, öneri türleri ve önerilen besleyici güzergâhlar.");
ekle(
  H2("4.8 Seçilen yolculuklarda süre kazancı"),
  P("Tablo 11 sekiz senaryonun sonuçlarını iki uçla vermektedir. Temkinli varsayımla (tarifeli bekleme, kötümser metro) pazar günü Darıca Sahil'e ortalama süre 45'ten 30 dakikaya, Farabi Devlet Hastanesi'ne 33'ten 24 dakikaya inmektedir (Harita 7). Fatih Devlet Hastanesi zaten otobüsle iyi bağlı olduğundan kazanç küçüktür. En büyük kazanç, bugün varış noktasına doğrudan otobüsü olmayan uzak mahallelerdedir."),
  ...tabloBlok("Senaryo sonuçları: nüfus ağırlıklı ortalama kapıdan kapıya süre ve 45 dakikada varabilen nüfus", "analiz.senaryo_ozet (sql/11). Bugün: tarifeli–rastgele bekleme; metroyla: iyimser–kötümser. 45 dk'da varabilen nüfusun metroyla değeri kötümser–iyimser aralığıdır. * OSB: yalnızca toplu taşımayla gidenleri temsil eder; çalışanların çoğu servisle gitmektedir (Bölüm 4.10).",
    ["Senaryo", "Bugün (dk)", "Metroyla (dk)", "45 dk'da varabilen: bugün → metroyla"],
    [
      ["Darıca Sahil (pazar)", "45–76", "26–36", "85–183 bin → 524–658 bin"],
      ["Farabi DH (mesai)", "33–49", "22–30", "343–466 bin → 588–709 bin"],
      ["Gebze Gar", "27–39", "20–28", "493–584 bin → 629–721 bin"],
      ["Gebze merkez (sabah)", "27–35", "21–29", "541–664 bin → 664–732 bin"],
      ["Stadyum (cumartesi akşam)", "28–44", "21–31", "349–557 bin → 621–724 bin"],
      ["Fatih DH", "23–30", "20–28", "634–713 bin → 668–737 bin"],
      ["OSB işe giriş*", "69–84", "26–34", "52 bin → 530–669 bin"],
      ["OSB iş çıkışı*", "72–88", "31–35", "51 bin → 512 bin"],
    ], [3.4, 1.6, 1.8, 4.2], { sag: [1, 2] }),
);
harita("07_senaryo_kazanc", "Dört varış senaryosunda mahalle ortalama süre kazancı (temkinli varsayım): Darıca Sahil, Farabi DH, Gebze Gar, Gebze merkez.");
ekle(
  H2("4.9 Metro en çok ilçeler arası yolculukta fark yaratıyor"),
  P("Süreler başlangıç binasının ilçesine göre toplandığında belirgin bir örüntü çıkmaktadır. İlçe içi yolculukta metro az fark yaratmaktadır: Darıca'dan Gebze Gar'a nüfus ağırlıklı ortalama süre bugün 17,2, metroyla 16,8 dakikadır. İlçeler arasında ise bugün doğrudan otobüs ya yoktur ya da seyrektir: pazar günü Gebze'den Darıca Sahil'e 45 dakikada varabilenlerin payı %18'den %87'ye, Darıca'dan Stadyum'a %38'den %89'a çıkmaktadır (Şekil 4)."),
  ...sekil(path.join(__dirname, "gorsel/g4_ilceler_arasi.png"), 16, "İlçeler arası yolculukta 45 dakika içinde varabilen nüfusun payı (temkinli varsayım).", "analiz.senaryo_yapi (sql/11)."),
  H2("4.10 OSB ve personel servisleri"),
  P("OSB metronun son istasyonudur. Toplu taşımayla giden biri için OSB'ye ortalama süre bugün 69, metroyla 30 dakika çıkmaktadır (temkinli); bugün çalışma alanında 471.284 kişi OSB'ye aktarmasız otobüsle ulaşamamaktadır. Ancak OSB'ye ulaşımda personel servisleri ve otomobil ağırlıktadır; SKUP da servis taşımacılığının özel taşımacılığın ağırlığını artırdığını ve bu hizmetler için \"kapsamlı veri bulunmadığını\" belirtmektedir (Tedbir 10.1.1, 10.1.2; s. 32). Servisle gidenleri temsil etmediği için OSB süre kazancı bu çalışmada ana sonuç olarak sunulmamıştır. OSB istasyonunun 15 dakikalık yürüme alanında yalnızca 191 kişi yaşadığından bu istasyonu besleyecek olan yürüyüş değil aktarmadır. SKUP'un Tedbir 10.2.1'i (servis güzergâhlarının toplu taşımayla bütünleştirilmesi) doğrultusunda servislerin Yenikent ve OSB istasyonlarından kalkması önerilmektedir."),
  H2("4.11 Mahalle etki endeksi"),
  P("66 ağırlık kombinasyonunun hiçbirinde aynı mahalle sürekli birinci değildir; sıralamanın üst kısmı ağırlığa duyarlıdır. Ancak sekiz mahalle kombinasyonların çoğunda (43–58 / 66) ilk 10'da kalmaktadır: Darıca Yeni Mahalle, Yalı, Zincirlikuyu; Gebze Yenikent, Hacıhalil, Mevlana, Mustafapaşa ve Osman Yılmaz (Harita 8). Gebze'nin kırsal mahalleleri (Ahatlı, Kadıllı, Ovacık vb.) her ağırlıkta en alttadır. Bu nedenle sonuç tek bir \"birinci\" olarak değil, ağırlıktan bağımsız kalan bir grup olarak ifade edilmiştir."),
);
harita("08_etki_endeksi", "Mahalle etki endeksi (eşit ağırlık); siyah çerçeve: 66 ağırlık kombinasyonunun çoğunda ilk 10'da kalan mahalleler.");
ekle(
  H2("4.12 18 yaş altı nüfusun erişimi"),
  P("18 yaş altı nüfus otomobil kullanamadığı için toplu taşımaya bağımlıdır. Bu grubun istasyona yürüyebilen payı %36,4'tür (toplam nüfusta %38,5); sık otobüs bağlantısı ise biraz daha yüksektir (%51,3; toplamda %48,9). Senaryo süre kazançları iki grupta neredeyse aynıdır (fark ≤0,5 dk). Anlamlı bir eşitsizlik bulunmamıştır. 18 yaş altı nüfus TÜİK mahalle oranıyla binalara dağıtıldığından bu karşılaştırma yalnızca mahalleler arası yaş yapısı farkını yansıtmaktadır."),
  H2("4.13 CO₂ senaryosu"),
  ...tabloBlok("Yıllık CO₂ azaltımı senaryoları", "sql/13_co2_senaryo.sql; DEFRA/EST (2025), VCA (2024). 250 iş günü.",
    ["Değişiklik", "t CO₂ / yıl", "Dayanak"],
    [
      ["Paralel hatlar koridorda kalkarsa (1.820 otobüs-km/gün)", "400–514", "Tarifeden hesaplandı"],
      ["Ek olarak uzun ortak kesimlerin (10.832 otobüs-km/gün) yarısı kısalırsa", "1.589–2.043", "Tarifeden hesaplandı"],
      ["Günde 10–20 bin otomobil yolculuğu metroya geçerse", "2.125–8.500", "Varsayım (\"eğer\" senaryosu)"],
    ], [6, 2, 2.6], { sag: [1] }),
  P("Otomobilden metroya geçiş senaryosunun etkisi, otobüs ağı düzenlemesinin 1,5–4 katıdır. İklim açısından asıl kazanç metronun yolcuyu otomobilden alıp alamamasına bağlıdır; bunun ön koşulu da istasyona kolay ulaşımdır. Otomobilden metroya geçişin verisi olmadığından son satır bir tahmin değil, açık varsayımlı bir senaryodur."),
);

// =====================================================================================
// 5 WEBGIS
// =====================================================================================
ekle(
  H1("5. Web Haritası (WebGIS)"),
  P("Sonuçlar, uzman olmayanların da kendi sokağına bakabilmesi için tek sayfalık etkileşimli bir web haritasında toplanmıştır (Şekil 5). Uygulama Leaflet 1.9.4 ile yazılmış ve sunucu gerektirmemektedir: veri PostGIS'ten WGS84'e dönüştürülüp hafifçe sadeleştirilerek JavaScript dosyalarına aktarılmıştır (sql/14, sql/15; toplam yaklaşık 600 KB). Sayfa, klasör bir tarayıcıda açıldığında internet bağlantısı olmadan da çalışmakta; statik bir web barındırma hizmetinde (ör. GitHub Pages) olduğu gibi yayımlanabilmektedir; uygulama GitHub Pages üzerinde yayımlanmıştır."),
  new Paragraph({ spacing: { after: 160 }, children: runs("**Yayın adresi:** https://mavimakumba.github.io/gebze-darica-metro-webgis/ (kaynak kod ve veri dosyaları: github.com/MaviMakumba/gebze-darica-metro-webgis)") }),
  P("Uygulamanın başlıca işlevleri:"),
  ...madde([
    "**Gösterge seçimi:** mahalle yürüme payı, zayıf bağlantı payı, etki endeksi ve sekiz senaryonun süre kazancı. Her göstergenin yanında hesaba otobüsün girip girmediği yazmaktadır.",
    "**Bugün / metroyla görünümü:** senaryolarda mahalle ortalama süresi iki durum arasında yumuşak geçişle oynatılabilmektedir; aktarmasız gidilemeyen yerler renk yerine taralı desenle gösterilmektedir.",
    "**Noktayı sorgula:** haritada tıklanan yerden en yakın istasyona yol ağı üzerinden yürüme süresi (30 dakikaya kadar) ve o 100 m'lik alandaki binaların metroya en iyi bağlantısı gösterilmektedir. Süreler tarayıcıda hızlı çalışması için 100 m'lik ızgarada (4.261 hücre) önceden hesaplanmıştır. **Bağımsız kontrol:** ızgaraya göre 15 dakika içinde 302.861 kişi yaşamaktadır; bina düzeyindeki analizde bu sayı 313.194'tür (%3 fark, sürenin hücre merkezinden ölçülmesinden kaynaklanır ve kartta belirtilmektedir).",
    "**Metro hat şeması, sıralama listesi ve bilgi kartları:** istasyon başına yürüme nüfusu, mahalle kartında tüm göstergeler ve sıra aralığı, istasyon kartında otobüs aktarması.",
    "**Paylaşılabilir görünüm:** adres çubuğundaki durum (ör. #g=k4&v=bugun) sayesinde belirli bir görünüme doğrudan bağlantı verilebilmektedir.",
  ]),
  ...sekil(path.join(KOK, "sunum/gorsel/webgis_k4.png"), 16, "WebGIS: Darıca Sahil (pazar) senaryosunda mahalle süre kazancı ve durum kartı (45 → 30 dk).", null),
  ...sekil(path.join(KOK, "sunum/gorsel/webgis_zayif.png"), 16, "WebGIS: mahallelerde metroya bağlantısı zayıf nüfusun payı, bağlantısı zayıf kümeler ve önerilen besleyici güzergâhlar.", null),
);

// =====================================================================================
// 6 TARTIŞMA
// =====================================================================================
ekle(
  H1("6. Tartışma"),
  H2("6.1 Duyarlılık ve belirsizlik"),
  P("Kesin olarak bilinmeyen her varsayım için ya bir duyarlılık testi yapılmış ya da iki uç değerle hesaplanmıştır (Tablo 13). Ana sonuçlar bu testlerde büyük ölçüde değişmemektedir."),
  ...tabloBlok("Varsayımlar, denenen aralık ve sonuca etkisi", "analiz.giris_duyarlilik, sql/09, sql/11, sql/12.",
    ["Varsayım", "Denenen", "Sonuca etkisi"],
    [
      ["İstasyon giriş alanı yarıçapı", "0, 50, 100 (ana), 150, 200 m", "15 dk koridor nüfusu 297.818–320.528; 50–150 m arasında ±%2,5. Adliye (14.582 → 32.250) ve Darıca Sahil (7.338 → 12.119) girişe en duyarlı istasyonlar."],
      ["Kümeleme eşiği (eps)", "200, 300 (ana), 400 m", "≥1.000 kişilik küme 21 / 22 / 17; kümelerdeki nüfus 54.312 / 63.958 / 71.145. Öncelikli kümeler üç eşikte de çıkıyor."],
      ["Bekleme süresi", "Tarifeye bakan ↔ rastgele gelen yolcu", "Bugünkü süreler iki uç olarak verildi (Tablo 11)."],
      ["Metro süresi ve sefer aralığı", "19 dk + 5 dk ↔ 22 dk + 10 dk", "Metroyla süreler iki uç olarak verildi; sonuçlarda kötümser uç kullanıldı."],
      ["Endeks ağırlıkları", "66 kombinasyon (0,1 adım)", "Tek birinci yok; 8 mahallelik grup ağırlıktan büyük ölçüde bağımsız."],
      ["Otobüs hızı", "Moovit'ten 14 hat-yön: 15,3–16,9 km/sa", "Modelde 16 km/sa; durak sayısı tutmayan 26 değer (medyan 16,6) tutarlı."],
    ], [2.6, 2.8, 5.2], { boyut: 17 }),
  P("Ağ analizinde noktanın ağa nasıl bağlandığı, sonuçları yöntemin kendisi kadar etkileyebilmektedir: bağlantı kuralı düzeltildiğinde Yenikent'in 10 dakikalık yürüme nüfusu 7.778'den 15.873'e, yani iki katına çıkmıştır. Bu nedenle bağlantı kuralı yöntemin açık bir parçası olarak belgelenmiştir."),
  H2("6.2 Sınırlılıklar"),
  ...madde([
    "**Talep ölçülmedi:** Çalışma kimin metroyu kullanabileceğini ölçmektedir, kaç kişinin kullanacağını değil. Yolculuk talebi (Kocaeli Kart, anket, mobil hat verisi) açık değildir.",
    "**Bina katı bilinmiyor:** Nüfus taban alanıyla dağıtılmıştır; yüksek bloklar ile müstakil evler mahalle içinde aynı yoğunlukta varsayılmıştır. Bina sayısı uydu kaynaklı bir tahmindir; görüntü tarihi bina bina bilinmemektedir (yaklaşık 2020–2023).",
    "**Yürüme süresi iyimser bir alt sınırdır:** eğim, kaldırım varlığı ve karşıdan karşıya geçiş beklemeleri hesaba katılmamıştır.",
    "**Tek otobüs hızı:** saat dilimine göre trafik farkı yoktur; ara duraklara geçiş aralığı ilk durak aralığıyla aynı varsayılmıştır; aralık ayı tarifesi kullanılmıştır.",
    "**Otobüs–otobüs aktarması** hesaba katılmamıştır; bugün aktarmalı gidenler süre karşılaştırmasına girmemiştir.",
    "**İstasyon girişleri ve metro sefer aralığı** belli değildir; duyarlılık testleriyle ele alınmıştır.",
    "**OSM kapsamı:** okul ve sağlık tesisi sayıları resmî kayıtlarla karşılaştırılmamıştır; varış noktaları tüketiciye dönük işletmeleri iyi, fabrika ve kamu işyerlerini zayıf temsil etmektedir.",
  ]),
  H2("6.3 Yaygınlaştırma"),
  P("İşlem zinciri istasyon noktaları ve otobüs verisi dışında bölgeye özgü bir girdi gerektirmemektedir. Bu nedenle M1B kolu (Adliye–Sabiha Gökçen) istasyonları kesinleştiğinde ya da Kocaeli'de planlanan başka raylı sistem hatları için aynı SQL zinciri çalıştırılabilir. Yöntem, SKUP'un izleme göstergelerinden \"500 m yürüme yarıçapında bir toplu taşıma moduna erişebilen sakinlerin yüzdesi\"ni kuş uçuşu yerine yol ağı üzerinden ve mahalle düzeyinde üretebilmektedir. Metro açıldıktan sonra gerçek tarifeler ve istasyon girişleriyle aynı analizin tekrarlanması bir önce–sonra karşılaştırması sağlayacaktır."),
);

// =====================================================================================
// 7 SONUÇ
// =====================================================================================
ekle(
  H1("7. Sonuç ve Öneriler"),
  P("**Soru 1:** Metro, raylı sisteme 15 dakikada yürüyebilen nüfusu 85.715 kişiden 356.372 kişiye çıkarmaktadır (%10,5 → %43,8). Gebze merkezi neredeyse tamamen yürüme mesafesindeyken Darıca'nın kuzey ve batısında 113 bin kişi istasyona yürüyememektedir. Klasik 800 m daire yöntemi yürüme nüfusunu istasyona göre 1,2–2,1 kat fazla saymakta; yol ağı tabanlı analiz bu nedenle planlama için gereklidir."),
  P("**Soru 2:** Nüfusun %87'si metroya yürüyerek ya da tek ve sık bir otobüsle bağlanabilmektedir. 79.498 kişinin bağlantısı zayıftır ve bunların %80'i 22 kümede toplanmaktadır. 6 otobüs hattı metroyla paralel, 23 hattın uzun bir kesimi ortaktır."),
  P("**Soru 3:** Metro en çok ilçeler arası yolculukta fark yaratmaktadır; ilçe içi yolculukta kazanç küçüktür. Örneğin pazar günü Gebze'den Darıca Sahil'e 45 dakikada varabilenlerin payı %18'den %87'ye çıkmaktadır."),
  P("Bu bulgulara dayanarak beş öneri getirilmektedir:"),
  ...sira([
    "**Darıca'nın kuzeyi ve batısı için besleyici hatlar:** Piri Reis–Cami–Bayramoğlu → Darıca Sahil; Sırasöğütler–Osmangazi → Gebze Gar (yaklaşık 9 bin kişi).",
    "**Gebze'de iki kısa besleyici:** Barış → Stadyum (6.827 kişi, 2,4 km); Hürriyet–Köşklü Çeşme → Fatih DH (4.401 kişi, 2,9 km).",
    "**Otobüs ağının metroya göre düzenlenmesi:** paralel 6 hatta sefer azaltılması; uzun ortak kesimli 23 hattın istasyonda aktarmaya bağlanması ve açığa çıkan otobüslerin besleyicilere verilmesi. Kararlar yolcu sayımı verisiyle doğrulanmalıdır.",
    "**Personel servislerinin istasyonlara bağlanması:** servislerin Yenikent ve OSB istasyonlarından kalkması (SKUP Tedbir 10.2.1).",
    "**İstasyon çevresinde yaya bağlantıları:** sık bir hattın 400 m yakında olduğu 7 kümede (11.989 kişi) sorun yürüme yolu ve durak yeridir; yeni hattan daha ucuz bir önlemdir.",
  ], "oneri"),
  P("Sonraki adım olarak en değerli çalışma, metro açıldıktan sonra aynı analizin gerçek tarifeler ve istasyon girişleriyle tekrarlanması ve Kocaeli Kart verisiyle gerçek kullanımın ölçülmesidir. Bina yüksekliği verisiyle kat alanına göre nüfus dağıtımı, eğime duyarlı yürüme hızı ve SGK istihdam ile servis güzergâhlarıyla OSB analizi diğer geliştirme olanaklarıdır."),
  P("Özetle metro, raylı sisteme yürüyebilen nüfusu dört katına çıkarmaktadır; geri kalan %56'nın metroyu kullanabilmesi ise otobüs ağının metroya göre yeniden düzenlenmesine bağlıdır."),
);

// =====================================================================================
// KAYNAKLAR
// =====================================================================================
const kaynak = (t) => new Paragraph({ alignment: AlignmentType.LEFT, indent: { left: 567, hanging: 567 }, spacing: { after: 100 }, children: runs(t) });
ekle(
  H1("Kaynaklar"),
  ...[
    "Çevre ve Şehircilik Bakanlığı. (2018). *Kocaeli İli, Gebze İlçesi, Yavuzselim, Hürriyet, Ulus ve Mevlana Mahallelerine İlişkin Nazım İmar Planı Değişikliği Plan Açıklama Raporu*. https://webdosya.csb.gov.tr/db/kocaeli/duyurular/gebze-ilcesi--8230-11624-20180710120947.pdf",
    "Department for Energy Security and Net Zero / DEFRA. (2025). *Greenhouse gas reporting: conversion factors 2025*. Birleşik Krallık Hükümeti.",
    "Ester, M., Kriegel, H.-P., Sander, J. ve Xu, X. (1996). A density-based algorithm for discovering clusters in large spatial databases with noise. *Proceedings of the Second International Conference on Knowledge Discovery and Data Mining (KDD-96)*, 226–231.",
    "Eurostat. (2021). *Applying the degree of urbanisation: A methodological manual to define cities, towns and rural areas for international comparisons*. Publications Office of the European Union.",
    "Geurs, K. T. ve van Wee, B. (2004). Accessibility evaluation of land-use and transport strategies: Review and research directions. *Journal of Transport Geography, 12*(2), 127–140.",
    "Guerra, E., Cervero, R. ve Tischler, D. (2012). Half-mile circle: Does it best represent transit station catchments? *Transportation Research Record, 2276*, 101–109.",
    "Kocaeli Büyükşehir Belediyesi. (2024). *Kocaeli Sürdürülebilir Kentsel Ulaşım Planı (SKUP) Özet Raporu*. Egis ve Boğaziçi Proje.",
    "Kocaeli Büyükşehir Belediyesi. (2026). *e-komobil: hat, durak ve hareket saatleri*. https://www.e-komobil.com (Aralık 2026'da erişildi; sayfalar elle kaydedildi).",
    "Mennis, J. (2003). Generating surface models of population using dasymetric mapping. *The Professional Geographer, 55*(1), 31–42.",
    "Microsoft. (t.y.). *Global ML Building Footprints* [veri seti]. https://github.com/microsoft/GlobalMLBuildingFootprints",
    "Moovit. (2026). *Kocaeli toplu taşıma hat süreleri*. Aralık 2026'da erişildi.",
    "OpenStreetMap katkıcıları. (2026). *OpenStreetMap verisi, Geofabrik Türkiye özütü (13.12.2026)*. ODbL. https://www.openstreetmap.org",
    "Overture Maps Foundation. (2026). *Overture Maps, buildings ve places temaları, sürüm 2026-11-18.0*. https://overturemaps.org",
    "T.C. Enerji ve Tabii Kaynaklar Bakanlığı. (2022). *Türkiye elektrik üretimi emisyon faktörü*.",
    "TCRP (Transit Cooperative Research Program). (2013). *Transit Capacity and Quality of Service Manual* (3. baskı; TCRP Report 165). Transportation Research Board.",
    "TÜİK. (2026). *Adrese Dayalı Nüfus Kayıt Sistemi sonuçları, 2025: mahalle nüfusları* (MEDAS).",
    "Ulaştırma ve Altyapı Bakanlığı. (2025). *Gebze OSB–Darıca Sahil metro hattı proje bilgileri* (15,4 km, 11 istasyon, günlük kapasite).",
    "Vehicle Certification Agency. (2024). *Fuel and CO₂ conversion factors*. Birleşik Krallık.",
  ].map(kaynak),
  P("**Yazılım:** PostgreSQL 17, PostGIS 3.7, pgRouting 4.0, GDAL/ogr2ogr, QGIS 4.2 (PyQGIS), Overture Maps CLI, Python, Leaflet 1.9.4."),
);

// =====================================================================================
// EKLER
// =====================================================================================
ekle(
  H1("Ek A. İşlem zinciri"),
  P("Tüm analiz aşağıdaki sırayla yeniden üretilebilir. Dosyalar proje klasöründedir; veritabanı şifresi dosyalara yazılmamış, PostgreSQL'in pgpass dosyasında tutulmuştur."),
  ...tabloBlok("Betikler ve ürettikleri", null,
    ["Dosya", "Ne yapar"],
    [
      ["sql/00_veritabani.sql", "Veritabanı, eklentiler, şemalar, veri envanteri tablosu"],
      ["scripts/01–03 (.bat)", "OSM Türkiye dosyasından çalışma alanını kesme, PostGIS'e yükleme, idari sınırlar"],
      ["sql/01_osm_tablolari.sql", "İlçe, mahalle, bina, metro, yol ve tesis tabloları (EPSG:5254)"],
      ["scripts/04, 05 (.py) → sql/02", "Kaydedilen e-komobil sayfalarını ayıklama, kontrol, otobüs tablolarına yükleme ve düzeltmeler"],
      ["sql/03_tuik_nufus.sql", "TÜİK mahalle nüfusunu ayrıştırma ve mahalle poligonlarıyla eşleştirme"],
      ["sql/04_yaya_agi.sql", "Yaya ağı topolojisi, maliyet, ana ağ, noktaların ağa bağlanması"],
      ["sql/05, 05b; scripts/08", "İstasyon erişim alanları, 800 m tampon, giriş alanı duyarlılığı"],
      ["scripts/07 → sql/06", "Overture binalarını indirme; konut adayı seçimi ve dasimetrik nüfus"],
      ["sql/07_etki.sql", "İstasyon, koridor ve mahalle düzeyinde etkilenen nüfus"],
      ["sql/08_otobus_metro.sql", "Aktarma durakları, hat sınıfları, bina bağlantı türü"],
      ["sql/09_besleyici.sql", "Zayıf bağlantı kümeleri, öneri türü, besleyici güzergâh"],
      ["scripts/09 → sql/10", "Overture places; istasyon çevresindeki varış noktaları"],
      ["sql/11_senaryo_erisim.sql", "Sekiz senaryoda kapıdan kapıya süre"],
      ["sql/12, sql/13", "Mahalle etki endeksi ve duyarlılığı; CO₂ senaryosu"],
      ["sql/14, sql/15", "WebGIS verisi ve 100 m sorgu ızgarası"],
      ["sql/16_marmaray_bugun.sql", "Bugünkü Marmaray erişimi ile karşılaştırma"],
      ["scripts/06, 10 (PyQGIS)", "QGIS projesi ve harita paftaları"],
      ["rapor/grafikler.py, rapor/olustur.js", "Rapor grafikleri ve bu rapor"],
    ], [3.6, 6.4], { boyut: 17 }),
  sayfaSonu(),
  H1("Ek B. Veri envanteri"),
  P("meta.veri_envanteri tablosundaki kayıtlar (türetilmiş tablolar özetlenmiştir):"),
  ...tabloBlok("Veri envanteri", "meta.veri_envanteri (29 kayıt).",
    ["Tablo", "Kaynak", "Lisans", "Veri tarihi", "Güncelleme"],
    [
      ["nufus.ilce, nufus.mahalle, nufus.bina", "OpenStreetMap (Geofabrik)", "ODbL", "13.12.2026", "yıllık"],
      ["ulasim.metro_hat, metro_istasyon", "OpenStreetMap + Wikidata", "ODbL / CC0", "13.12.2026", "metro açılınca"],
      ["ulasim.yol, poi.tesis", "OpenStreetMap (Geofabrik)", "ODbL", "13.12.2026", "yıllık"],
      ["ulasim.otobus_durak, otobus_hat, otobus_sefer", "e-komobil (Kocaeli BB)", "kamuya açık bilgi", "15.12.2026", "tarife / hat değişikliğinde"],
      ["nufus.mahalle_nufus", "TÜİK ADNKS (MEDAS)", "kaynak gösterilerek", "31.12.2025", "yıllık (Şubat)"],
      ["nufus.yapi", "Overture buildings (OSM + Microsoft ML)", "ODbL / CDLA-P 2.0", "18.11.2026", "aylık sürüm"],
      ["poi.varis", "Overture places", "CDLA-P 2.0", "18.11.2026", "aylık sürüm"],
      ["ulasim.yaya_kenar, yaya_dugum; analiz.erisim_*", "OSM'den türetilmiş", "ODbL", "13.12.2026", "yol verisiyle"],
      ["analiz.* (16 tablo)", "Türetilmiş", "—", "15.12.2026", "kaynak veri değiştikçe"],
    ], [3.6, 2.8, 1.7, 1.4, 1.7], { boyut: 16 }),
  sayfaSonu(),
  H1("Ek C. Bağlantısı zayıf 22 küme"),
  ...tabloBlok("Kümeler, öneri türü ve en yakın istasyona önerilen güzergâh", "analiz.besleyici_oneri (sql/09). Süre: 20 ve 15 km/sa.",
    ["No", "Mahalleler", "Kişi", "Öneri", "İstasyon", "km", "dk"],
    [
      ["1", "Gebze Barış", "6.827", "Yeni besleyici", "Stadyum", "2,4", "7–10"],
      ["2", "Darıca Kazımkarabekir, Bağlarbaşı", "5.762", "Sıklık artışı", "Darıca Cumhuriyet M.", "1,2", "4–5"],
      ["3", "Darıca Piri Reis, Cami, Bayramoğlu", "5.375", "Yeni besleyici", "Darıca Sahil", "2,4", "7–10"],
      ["4", "Gebze Kirazpınar, Sultan Orhan", "5.108", "Sıklık artışı", "Stadyum", "2,8", "8–11"],
      ["5", "Gebze Hürriyet, Köşklü Çeşme, Mevlana", "4.401", "Yeni besleyici", "Fatih DH", "2,9", "9–12"],
      ["6", "Gebze Cumaköy, Mollafenari, Kadıllı", "3.825", "Kırsal: çağrılı", "OSB", "12,5", "38–50"],
      ["7", "Darıca Bayramoğlu, Emek; Gebze Cumhuriyet", "3.692", "Yeni besleyici", "Darıca Sahil", "5,6", "17–22"],
      ["8", "Darıca Sırasöğütler, Osmangazi; Gebze Beylikbağı", "3.564", "Yeni besleyici", "Gebze Gar", "2,5", "7–10"],
      ["9", "Gebze İnönü, Güzeller, Kirazpınar", "3.317", "Sıklık artışı", "Stadyum", "2,0", "6–8"],
      ["10", "Çayırova Özgürlük, Çayırova", "2.618", "Yaya bağlantısı", "Yenikent", "4,1", "12–16"],
      ["11", "Çayırova Akse, Şekerpınar", "2.421", "Yeni besleyici", "Yenikent", "4,3", "13–17"],
      ["12", "Gebze Tavşanlı, Muallim", "2.110", "Kırsal: çağrılı", "Stadyum", "7,4", "22–30"],
      ["13", "Darıca Emek", "1.903", "Yaya bağlantısı", "Gebze Gar", "4,7", "14–19"],
      ["14", "Darıca Abdi İpekçi, Bağlarbaşı, Fevziçakmak", "1.868", "Yeni besleyici", "Farabi DH", "1,6", "5–6"],
      ["15", "Çayırova Yeni Mahalle, Atatürk", "1.802", "Yaya bağlantısı", "Yenikent", "5,3", "16–21"],
      ["16", "Çayırova Emek, İnönü", "1.695", "Yaya bağlantısı", "Adliye", "2,2", "6–9"],
      ["17", "Çayırova Akse; Gebze Güzeller", "1.543", "Yeni besleyici", "OSB", "2,7", "8–11"],
      ["18", "Gebze İnönü", "1.488", "Yaya bağlantısı", "Akse Sapağı", "1,4", "4–5"],
      ["19", "Çayırova Özgürlük", "1.242", "Yaya bağlantısı", "Yenikent", "3,1", "9–12"],
      ["20", "Darıca Nenehatun", "1.241", "Yaya bağlantısı", "Farabi DH", "2,5", "8–10"],
      ["21", "Çayırova Cumhuriyet", "1.097", "Yeni besleyici", "Yenikent", "7,6", "23–30"],
      ["22", "Gebze Pelitli, Mollafenari", "1.058", "Kırsal: çağrılı", "OSB", "6,1", "18–24"],
    ], [0.7, 4.4, 1.1, 1.9, 2.3, 0.8, 1.1], { sag: [2, 5, 6], boyut: 16 }),
);
yeniDikey();

// =====================================================================================
const doc = new Document({
  creator: "Eren Kartal", title: "Metro Gelirken: Gebze–Darıca Metrosuna Erişim ve Otobüs Bağlantısı", description: "CBS dönem projesi raporu",
  styles: {
    default: {
      document: { run: { font: GOVDE, size: 22, color: RENK.metin }, paragraph: { spacing: { after: 140, line: 276 } } },
      heading1: { run: { font: BASLIK, size: 32, color: RENK.metin }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, keepLines: true } },
      heading2: { run: { font: BASLIK, size: 26, color: RENK.mavi }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, keepLines: true } },
      heading3: { run: { font: BASLIK, size: 22, color: RENK.metin }, paragraph: { spacing: { before: 200, after: 80 }, keepNext: true } },
    },
    paragraphStyles: [
      { id: "Altyazi", name: "Altyazı", basedOn: "Normal", run: { size: 19, color: RENK.metin }, paragraph: { spacing: { before: 60, after: 200, line: 240 }, alignment: AlignmentType.LEFT } },
      { id: "TabloNot", name: "Tablo notu", basedOn: "Normal", run: { size: 17, color: RENK.ikincil }, paragraph: { spacing: { before: 60, after: 220, line: 240 } } },
      { id: "OnBaslik", name: "Ön başlık", basedOn: "Normal", run: { font: BASLIK, size: 32, color: RENK.metin }, paragraph: { spacing: { before: 0, after: 200 } } },
    ],
  },
  numbering: {
    config: [
      { reference: "madde", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
      ...["soru", "oneri"].map((r) => ({ reference: r, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] })),
    ],
  },
  sections: bolumler,
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(CIKTI, b); console.log("yazıldı:", CIKTI, `(${bolumler.length} bölüm; şekil ${sayac["Şekil"]}, tablo ${sayac.Tablo}, harita ${sayac.Harita})`); });
