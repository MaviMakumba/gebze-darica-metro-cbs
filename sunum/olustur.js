// Sunum üretici: node olustur.js  →  metro_gelirken.pptx  (SUNUM_CIKTI=ad.pptx ile başka ada yazılır)
// Her sayı veritabanından (cbs_metro) alındı; kaynağı slaytın konuşmacı notunda yazıyor.
// Plan: SUNUM_PLANI.md · Konuşma metni: KONUSMA_TASLAGI.md
// Harita görselleri: gorsel/slayt/*.png ← scripts/10_paftalar.py --slayt ; kapak: kapak_gorseli.py
const pptxgen = require("pptxgenjs");
const path = require("path");
const { applyTheme } = require("./lib/apply_theme.js");

const THEME = {
  name: "Metro gelirken",
  headFontFace: "Segoe UI Semibold",
  bodyFontFace: "Segoe UI",
  colors: {
    dk1: "1B2430", lt1: "FFFFFF", dk2: "4A5568", lt2: "F3F5F8",
    accent1: "D9622B", // metroyla / öneri (turuncu)
    accent2: "1F5FBF", // yürüme (pafta mavisi)
    accent3: "8D96A1", // bugün (gri)
    accent4: "C9D2DC", // koyu zeminde soluk metin
    accent5: "2E7D5B", accent6: "B23A3A",
    hlink: "1F5FBF", folHlink: "6B4FA0",
  },
};
const HEX = THEME.colors;
const GORSEL = path.join(__dirname, "gorsel");

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Metro gelirken";
pres.author = "Eren Kartal";
const C = pres.SchemeColor;
const W = 13.333, M = 0.6, IW = W - 2 * M;

// ---------- düzenler (layout) ----------
pres.defineSlideMaster({
  title: "KAPAK",
  background: { color: HEX.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 1.75, w: 6.6, h: 1.3, fontSize: 60, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 3.2, w: 6.4, h: 1.3, fontSize: 20, color: C.accent4, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "ARA",
  background: { color: HEX.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.4, w: IW, h: 1.2, fontSize: 44, bold: true, color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 3.8, w: 10.5, h: 1.6, fontSize: 20, color: C.accent4, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "ICERIK",
  background: { color: HEX.lt1 },
  margin: [0.5, 0.6, 0.7, 0.6],
  slideNumber: { x: W - M - 0.5, y: 7.0, w: 0.5, h: 0.3, fontSize: 11, color: HEX.dk2, align: "right" },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.4, w: IW, h: 0.65, fontSize: 30, bold: true, color: C.text1, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});

// ---------- yardımcılar ----------
let bolum = null;
function yeni(masterName, bolumAdi) {
  if (bolumAdi && bolumAdi !== bolum) { pres.addSection({ title: bolumAdi }); bolum = bolumAdi; }
  return pres.addSlide({ masterName, sectionTitle: bolum });
}
const tb = (s, metin, o) => s.addText(metin, Object.assign({ margin: 0, isTextBox: true, valign: "top" }, o));
const baslik = (s, t) => s.addText(t, { placeholder: "title" });

// Konuşmacı notu: söylenecekler, kaynak, olası sorular
function notlar(s, { sure, soyle, kaynak = [], soru = [] }) {
  let t = (sure ? `[${sure}] ` : "") + soyle;
  if (kaynak.length) t += "\n\nKAYNAK:\n" + kaynak.map((k) => "- " + k).join("\n");
  if (soru.length) t += "\n\nOLASI SORULAR:\n" + soru.map(([q, a]) => `S: ${q}\nC: ${a}`).join("\n");
  s.addNotes(t);
}
// Slayt altı kaynak satırı
const dipnot = (s, metin) => tb(s, metin, { x: M, y: 6.98, w: IW - 0.8, h: 0.32, fontSize: 10, color: C.text2 });

// Slayt modunda üretilmiş harita (lejant ve kaynak görselin içinde). Sayfa: 243 x 148 mm (07: 300 x 148)
function harita(s, ad, alt, { y = 1.12, h = 5.65, oran = 243 / 148 } = {}) {
  const w = h * oran;
  s.addImage({ path: path.join(GORSEL, "slayt", ad + ".png"), x: M, y, w, h, altText: alt, objectName: "Harita " + ad });
  const x = M + w + 0.3;
  return { x, w: W - M - x };
}

// Büyük sayı + iki satır açıklama
function sayi(s, x, y, w, buyuk, renk, satir1, satir2, boyut = 32) {
  tb(s, buyuk, { x, y, w, h: 0.6, fontSize: boyut, bold: true, color: renk, valign: "bottom" });
  const parca = [{ text: satir1, options: { color: C.text1, breakLine: !!satir2 } }];
  if (satir2) parca.push({ text: satir2, options: { color: C.text2 } });
  tb(s, parca, { x, y: y + 0.64, w, h: 0.95, fontSize: 14 });
}

// İstasyon halkası (desteyi bağlayan motif)
const halka = (s, x, y, d = 0.3, renk = C.text1) =>
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: C.background1 }, line: { color: renk, width: 3.5 } });

// Numaralı daire
function numara(s, x, y, n, renk = C.accent1, d = 0.5) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: renk }, line: { type: "none" } });
  tb(s, String(n), { x, y, w: d, h: d, fontSize: d > 0.45 ? 18 : 14, bold: true, color: C.background1, align: "center", valign: "middle" });
}

// Açık gri kart
const kart = (s, x, y, w, h, ad) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: C.background2 }, line: { type: "none" }, rectRadius: 0.08, objectName: ad || "Kart" });

// Tablo: ilk satır başlık; sag = sağa hizalı sütun indeksleri; vurgu = {sütun: renk}
function tablo(s, satirlar, { x = M, y, w, colW, sag = [], boyut = 14, rowH = 0.42, vurgu = {} }) {
  s.addTable(satirlar.map((satir, i) => satir.map((h, j) => ({ text: h, options: {
    bold: i === 0, color: i === 0 ? HEX.dk2 : (vurgu[j] || HEX.dk1), align: sag.includes(j) ? "right" : "left", valign: "middle",
    fill: { color: i === 0 ? HEX.lt2 : HEX.lt1 }, border: [{ type: "none" }, { type: "none" }, { type: "solid", color: "DDE2E8", pt: 1 }, { type: "none" }],
  } }))), { x, y, w, colW, fontSize: boyut, rowH, margin: [0, 0.08, 0, 0.08], objectName: "Tablo" });
}

// Grafik ortak biçimi (her çağrıda yeni nesne: pptxgenjs seçenekleri yerinde değiştirir)
const grafik = (ek) => Object.assign({
  catAxisLabelColor: HEX.dk2, valAxisLabelColor: HEX.dk2, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", titleFontFace: "+mn-lt", catAxisLabelFontSize: 13, legendFontSize: 12,
  valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: false,
  showValue: true, dataLabelColor: HEX.dk1, dataLabelFontSize: 13, showLegend: false,
}, ek);

// =====================================================================
// 1 Kapak: her nokta bir konut binası, renk = metroya bağlantı türü
// =====================================================================
let s = yeni("KAPAK", "Giriş");
s.addImage({ path: path.join(GORSEL, "kapak.png"), x: 0, y: 0, w: W, h: 7.5, altText: "Çalışma alanındaki konut binaları: istasyona yürüyerek, otobüsle ya da zayıf bağlantılı; ortada M1 metro hattı", objectName: "Kapak görseli" });
tb(s, "CBS DÖNEM PROJESİ · ARALIK 2026", { x: M, y: 1.2, w: 6.5, h: 0.4, fontSize: 14, bold: true, charSpacing: 2, color: C.accent1 });
s.addText("Metro gelirken", { placeholder: "title" });
s.addText("Gebze–Darıca metrosuna (M1) erişim ve otobüs bağlantısı: hat açılmadan önce bir CBS analizi", { placeholder: "body" });
[["4D96EB", "istasyona 15 dk'da yürünebiliyor"], ["A8CDF5", "metroya otobüsle bağlanıyor"], ["F05C4C", "bağlantısı zayıf"]].forEach(([renk, ad], i) => {
  const y = 4.85 + i * 0.36;
  s.addShape(pres.shapes.OVAL, { x: M, y: y + 0.07, w: 0.16, h: 0.16, fill: { color: renk }, line: { type: "none" } });
  tb(s, ad, { x: M + 0.3, y, w: 4, h: 0.3, fontSize: 13, color: C.accent4 });
});
tb(s, "Her nokta bir konut binası.", { x: M, y: 5.95, w: 5, h: 0.3, fontSize: 12, italic: true, color: C.accent3 });
tb(s, "Eren Kartal · B231210065 · Sakarya Üniversitesi", { x: M, y: 6.6, w: 6.5, h: 0.35, fontSize: 14, color: C.background1 });
notlar(s, {
  sure: "20 sn",
  soyle: "Darıca'da oturuyorum. Gebze–Darıca metrosu inşa ediliyor. Bu proje, hat açılmadan önce kimin metroya nasıl bağlanacağını CBS ile ölçüyor. Kapaktaki her nokta bir konut binası: koyu mavi binalardan istasyona 15 dakikada yürünebiliyor, açık maviler otobüsle bağlanıyor, kırmızılar ise bugünkü otobüs ağıyla metroya zayıf bağlı.",
  kaynak: ["Kapak görseli: analiz.yapi_metro_baglanti (72.662 konut binası), sunum/kapak_gorseli.py.", "Renk anlamı pafta 05 ile aynı (kırmızı = seyrek otobüs, metroya gitmeyen hat ya da 5 dk'da durak yok)."],
});

// =====================================================================
// 2 Problem: bugün raylı sisteme yürüyebilen nüfus
// =====================================================================
s = yeni("ICERIK", "Problem ve katkı");
baslik(s, "Bugün nüfusun %10,5'i raylı sisteme yürüyebiliyor");
tb(s, "İstasyona 15 dk yürüme mesafesinde yaşayan nüfus (Darıca, Gebze, Çayırova)", { x: M, y: 1.3, w: 7.4, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
s.addChart(pres.charts.BAR, [{ name: "Nüfus", labels: ["Bugün: Marmaray · %10,5", "Yalnız M1 metro · %38,5", "M1 + Marmaray · %43,8"], values: [85715, 313194, 356372] }], grafik({
  x: M, y: 1.7, w: 7.4, h: 2.75, barDir: "bar", catAxisOrientation: "maxMin", barGapWidthPct: 45,
  chartColors: [HEX.accent3, HEX.accent1, HEX.accent1], dataLabelFormatCode: "#,##0", dataLabelPosition: "outEnd", catAxisLabelFontSize: 14, valAxisMaxVal: 420000,
}));
tb(s, "Marmaray yalnızca kıyıdan geçiyor; iç kesimde raylı sistem yok. M1 açılınca yürüme mesafesindeki nüfus dört katına çıkıyor. Geri kalan %56 metroya otobüsle bağlanmak zorunda.", { x: M, y: 4.55, w: 7.4, h: 0.85, fontSize: 15, color: C.text2 });
const olgu2 = [
  ["M1: 15,4 km · 11 istasyon", "Darıca Sahil'den Gebze OSB'ye; Gebze Gar'da Marmaray aktarması"],
  ["812.804 kişi", "Darıca, Gebze ve Çayırova (TÜİK 2025)"],
  ["SKUP hedefi", "Kocaeli Sürdürülebilir Kentsel Ulaşım Planı: otobüs ve personel servisleri raylı sisteme bağlanmalı"],
];
olgu2.forEach(([b, a], i) => {
  const y = 1.35 + i * 1.3;
  halka(s, 8.45, y + 0.08);
  tb(s, b, { x: 8.95, y, w: 3.8, h: 0.45, fontSize: 19, bold: true, color: C.text1, valign: "middle" });
  tb(s, a, { x: 8.95, y: y + 0.47, w: 3.8, h: 0.8, fontSize: 13, color: C.text2 });
});
kart(s, M, 5.6, IW, 1.2, "Araştırma soruları");
tb(s, [
  { text: "Araştırma soruları", options: { bold: true, color: C.text1, breakLine: true } },
  { text: "Metroya kim yürüyerek ulaşabilecek, kim otobüse ihtiyaç duyacak, kim hiç bağlanamıyor?  ·  Otobüs ağı metroya nasıl bağlanmalı?  ·  Metro hangi yolculukları kısaltıyor?", options: { color: C.text2 } },
], { x: M + 0.3, y: 5.72, w: IW - 0.6, h: 1.0, fontSize: 15, paraSpaceAfter: 4 });
dipnot(s, "Kaynak: bu proje (sql/16 ve sql/05: yol ağında 15 dk yürüme, iki sistem için aynı yöntem); Ulaştırma ve Altyapı Bakanlığı (2025); Kocaeli SKUP Özet Raporu (2024), s. 17, 32.");
notlar(s, {
  sure: "1,5 dk",
  soyle: "Çalışma alanında bugün tek raylı sistem Marmaray, o da yalnızca kıyıdan geçiyor. Beş Marmaray istasyonuna 15 dakikada yürüyebilen nüfus 86 bin, yani yüzde 10,5. Metro açılınca bu sayı 356 bine, yüzde 44'e çıkıyor: raylı sisteme yürüyebilen nüfus dört katına çıkıyor. Ama geri kalan yüzde 56 metroya otobüsle bağlanmak zorunda. Kocaeli'nin ulaşım ana planı SKUP da otobüslerin ve personel servislerinin raylı sisteme bağlanmasını hedefliyor. Bizim sorumuz: bu, M1 için mahalle ve bina düzeyinde nasıl olur?",
  kaynak: [
    "Marmaray istasyonları: OSM railway=station, çalışma alanı içinde: Çayırova, GTÜ-Fatih, Osmangazi, Darıca, Gebze (Gebze = M1 Gebze Gar).",
    "85.715 / 313.194 / 356.372: analiz.rayli_erisim_karsilastirma (sql/16_marmaray_bugun.sql). Yöntem M1 ile aynı: istasyonun 100 m çevresinden giriş, yol ağında 1,25 m/sn, 15 dk; binalara dağıtılmış nüfus.",
    "SKUP: Kocaeli Sürdürülebilir Kentsel Ulaşım Planı, Kocaeli Büyükşehir Belediyesi, 2024 (Egis & Boğaziçi Proje). Seçilen senaryo S5 personel servislerinin entegrasyonunu içeriyor (s. 17); Tedbir 10.2.1 (s. 32).",
    "15,4 km / 11 istasyon: Ulaştırma ve Altyapı Bakanlığı, Şubat 2025.",
  ],
  soru: [
    ["Kocaeli genelinde raylı sistemin payı ne?", "SKUP'a göre 2021'de Kocaeli'deki toplu taşıma yolculuklarının %92,1'i lastik tekerlekli, %7,5'i raylı (s. 10). Ama bu il geneli; İzmit tramvayı ve Marmaray dahil. Çalışma alanına özgü bir pay yok; bu yüzden slaytta kendi hesapladığım yürüme erişimini kullandım."],
    ["Neden Çayırova da var?", "Akse Sapağı, Adliye ve Yenikent'in yürüme alanları Çayırova'ya taşıyor (Yenikent'in 15 dk alanının %61'i). Dışarıda kalsaydı bu istasyonların etkisi eksik görünürdü."],
    ["SKUP nedir?", "Sürdürülebilir Kentsel Ulaşım Planı. Avrupa Birliği'nin önerdiği plan türü; Kocaeli'ninki 2024'te Büyükşehir Belediyesi için hazırlandı ve ilin ulaşım ana planı niteliğinde."],
  ],
});

// =====================================================================
// 3 Katkı
// =====================================================================
s = yeni("ICERIK", "Problem ve katkı");
baslik(s, "Bu projenin katkısı");
const kartlar = [
  ["Kim metroya nasıl bağlanıyor?", "812.804 kişi yaklaşık 72.700 konut binasına dağıtıldı; her bina için istasyona yürüme süresi ve metroya giden otobüs bağlantısı hesaplandı."],
  ["Bağlanamayana ne önerilir?", "Bağlantısı zayıf bölgeler 22 kümeye ayrıldı; her biri için yeni besleyici hat, sefer artışı, yaya bağlantısı ya da çağrılı hizmet önerildi."],
  ["Herkes kendi sokağına bakabilsin", "Sonuçlar bir web haritasında: haritada bir noktaya tıklayınca en yakın istasyona yürüme süresi ve otobüs bağlantısı görünüyor."],
];
const kw = (IW - 2 * 0.3) / 3;
kartlar.forEach(([b, a], i) => {
  const x = M + i * (kw + 0.3);
  kart(s, x, 1.35, kw, 3.6, "Katkı " + (i + 1));
  numara(s, x + 0.3, 1.6, i + 1);
  tb(s, b, { x: x + 0.3, y: 2.3, w: kw - 0.6, h: 0.9, fontSize: 20, bold: true, color: C.text1 });
  tb(s, a, { x: x + 0.3, y: 3.2, w: kw - 0.6, h: 1.65, fontSize: 15, color: C.text2 });
});
tb(s, [
  { text: "Başka hatlara uygulanabilir. ", options: { bold: true, color: C.text1 } },
  { text: "İşlem zinciri istasyon konumları değiştirilerek başka raylı sistem projelerine uygulanabilir. SKUP'un izleme göstergelerinden \"500 m içinde toplu taşımaya erişen nüfus\" mahalle düzeyinde hesaplanabilir.", options: { color: C.text2 } },
], { x: M, y: 5.25, w: IW, h: 1.2, fontSize: 16 });
dipnot(s, "M1 metrosunu Ulaştırma ve Altyapı Bakanlığı inşa ediyor; bu proje hattın kendisini değil, hatta erişimi ve otobüs bağlantısını inceliyor.");
notlar(s, {
  sure: "1 dk",
  soyle: "Metroyu biz yapmıyoruz. Bu projenin katkısı üç şey: birincisi, her bina için metroya nasıl bağlanıldığını ölçmek; ikincisi, bağlanamayanlar için yere bağlı somut öneriler; üçüncüsü, herkesin kendi sokağını sorgulayabileceği bir web haritası. Hepsi açık veriyle ve kayıtlı betiklerle yapıldı; yani başka bir hatta da tekrarlanabilir.",
  kaynak: ["812.804 kişi / 72.662 konut binası: nufus.yapi (sql/06).", "22 küme: analiz.besleme_kume (sql/09), DBSCAN eps 300 m, en az 1.000 kişi.", "SKUP izleme göstergesi: Özet Rapor s. 49."],
  soru: [["Bu çalışma daha önce yapılmamış mı?", "SKUP il ölçeğinde bir plan; bu çalışma M1'e istasyon ve bina ölçeğinde bakıyor. Kapsamlı bir literatür taraması yapmadım; benzer bir çalışma varsa yöntemleri karşılaştırmak iyi olur."]],
});

// =====================================================================
// 4 Veri
// =====================================================================
s = yeni("ICERIK", "Veri ve yöntem");
baslik(s, "Çalışma alanı ve veri kaynakları");
let r = harita(s, "01_calisma_alani", "Çalışma alanı: Darıca, Gebze ve Çayırova mahalle nüfus yoğunluğu ve M1 metro hattı");
const veri = [
  ["e-komobil", "67 hat · 1.905 durak · 12.737 sefer (elle kaydedildi)"],
  ["OpenStreetMap", "3.058 km yaya ağı, sınırlar, metro"],
  ["TÜİK ADNKS 2025", "63 mahalle · 812.804 kişi"],
  ["Overture Maps", "91.391 bina ayak izi · 14.285 işyeri"],
  ["Moovit", "otobüs hızı: 16 km/sa (kalibrasyon)"],
];
veri.forEach(([b, a], i) => {
  const y = 1.25 + i * 1.08;
  tb(s, b, { x: r.x, y, w: r.w, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
  tb(s, a, { x: r.x, y: y + 0.36, w: r.w, h: 0.62, fontSize: 13, color: C.text2 });
});
notlar(s, {
  sure: "1 dk",
  soyle: "Çalışma alanı üç ilçe: Darıca, Gebze ve hattın kuzeyde komşu olduğu Çayırova. Bütün veriler açık. En emek isteyen kısım otobüs verisiydi: Kocaeli'nin açık bir tarife dosyası (GTFS) yok. e-komobil sitesindeki 67 hattın sayfasını tek tek kaydettim; durak konumlarını ve saat tablolarını bir Python betiğiyle ayıkladım. ADNKS, TÜİK'in adrese dayalı nüfus kayıt sistemi. Overture Maps açık bir harita veri kümesi; bina ayak izlerinin çoğu uydu görüntüsünden çıkarılmış.",
  kaynak: ["ulasim.otobus_hat (134 hat-yön), otobus_durak (1.905), otobus_sefer (12.737) — sql/02, scripts/04.", "ulasim.yaya_kenar: 3.058 km (ana ağ 2.971 km) — sql/04.", "nufus.mahalle_nufus — sql/03; nufus.yapi 91.391, poi.varis 14.285 — sql/06, sql/10.", "Moovit kalibrasyonu: veri/elle/moovit_kalibrasyon.csv (14 hat-yön, 15,3–16,9 km/sa).", "meta.veri_envanteri: 29 kayıt (kaynak, lisans, tarih)."],
  soru: [["e-komobil'den veri çekmek yasal mı?", "Site robots.txt ile otomatik erişimi kapatıyor; bu yüzden otomatik çekme yapmadım. Sayfaları tarayıcıda kendim açıp kaydettim, ayıklamayı yerelde yaptım."], ["Veri hatası çıktı mı?", "Evet: 504 hattında 8,6 km uzağa düşen bir durak ve 3 hatta sıra hatası. Ham veri değiştirilmedi; düzeltmeler gerekçeli CSV dosyalarında (yedek slayt)."]],
});

// =====================================================================
// 5 Yöntem akışı
// =====================================================================
s = yeni("ICERIK", "Veri ve yöntem");
baslik(s, "Yöntem");
const adim = [
  ["Veri toplama", "Açık kaynaklardan konumsal veri indirildi; otobüs tarifeleri e-komobil sayfalarından kaydedilip ayrıştırıldı.", "GDAL, Overture CLI, Python", "Konumsal veri toplama"],
  ["Veritabanı", "Tüm katmanlar tek veritabanında ve tek koordinat sisteminde (TUREF/TM30, metre) saklandı. Ham veri değiştirilmedi; düzeltmeler ayrı tablolarda.", "PostgreSQL 17, PostGIS", "Konumsal veritabanı"],
  ["Analiz", "Yol ağında yürüme süreleri, nüfusun binalara dağıtılması, otobüs–metro bağlantısı, kümeleme, senaryolar ve endeks.", "pgRouting, SQL", "Mekânsal analiz"],
  ["Sunum", "8 harita paftası, web haritası, rapor ve bu sunum.", "QGIS, Leaflet", "Grafik anlatım"],
];
const aw = 2.65, ag = (IW - 4 * aw) / 3;
adim.forEach(([b, metin, arac, etiket], i) => {
  const x = M + i * (aw + ag);
  kart(s, x, 1.3, aw, 4.3, "Adım " + b);
  numara(s, x + 0.25, 1.55, i + 1, i === 2 ? C.accent1 : C.text1);
  tb(s, b, { x: x + 0.9, y: 1.55, w: aw - 1.05, h: 0.5, fontSize: 20, bold: true, color: C.text1, valign: "middle" });
  tb(s, metin, { x: x + 0.25, y: 2.3, w: aw - 0.45, h: 2.1, fontSize: 14, color: C.text2 });
  tb(s, [{ text: "Araç: ", options: { bold: true, color: C.text1 } }, { text: arac, options: { color: C.text2 } }], { x: x + 0.25, y: 4.45, w: aw - 0.45, h: 0.5, fontSize: 12 });
  tb(s, etiket, { x: x + 0.25, y: 5.05, w: aw - 0.45, h: 0.35, fontSize: 12, bold: true, color: C.accent2 });
  if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + aw + ag / 2 - 0.12, y: 3.3, w: 0.24, h: 0.3, fill: { color: C.accent4 }, line: { type: "none" } });
});
tb(s, "Tüm adımlar numaralı SQL ve Python dosyaları olarak kayıtlı (sql/00–16, scripts/01–10). Veri güncellendiğinde analiz baştan yeniden üretilebilir.", { x: M, y: 5.85, w: IW, h: 0.7, fontSize: 15, color: C.text2 });
dipnot(s, "Mavi etiketler, ödev tanımındaki beklentilere karşılık geliyor.");
notlar(s, {
  sure: "1 dk",
  soyle: "Dört adım var. Önce veriyi topladım. Sonra hepsini bir konumsal veritabanında, metre cinsinden aynı koordinat sisteminde sakladım. Analizlerin tamamı veritabanında SQL ile yapıldı; QGIS'i görsel kontrol ve harita üretimi için kullandım. Son adımda haritalar, web haritası ve rapor geliyor. Mavi etiketler ödevin istediği dört başlığa karşılık geliyor.",
  kaynak: ["Koordinat sistemi: TUREF/TM30 (EPSG:5254), metre cinsinden; web gösterimi WGS84.", "Yeniden üretim sırası: DEVAM_NOTLARI.md."],
  soru: [["Neden shapefile değil de PostGIS?", "Tüm katmanlar, veri envanteri ve pgRouting ile ağ analizi tek yerde; 11 istasyon × 3 süre tek SQL ile hesaplanıyor."], ["Neden Web Mercator'da analiz yok?", "Bu enlemde mesafeleri yaklaşık %30 büyütür; analiz metre cinsinden TM30'da yapıldı."]],
});

// =====================================================================
// 6 Dasimetrik nüfus: nasıl dağıttık
// =====================================================================
s = yeni("ICERIK", "Veri ve yöntem");
baslik(s, "Nüfusun binalara dağıtılması");
const dadim = [
  ["TÜİK mahalle nüfusu", "63 mahallenin 2025 nüfusu, toplam 812.804 kişi. Mahallenin içinde insanların nerede oturduğu bilinmiyor."],
  ["Konut olabilecek binalar", "91.391 bina ayak izinden 72.662'si seçildi. Elenenler: 30 m²'den küçük (10.613), konut dışı arazide ya da türü konut dışı (7.213), 3.000 m²'den büyük (879), yeraltı (24)."],
  ["Taban alanına göre paylaştırma", "Mahalle nüfusu, binalara taban alanlarıyla orantılı dağıtıldı: geniş bir apartman bloğu, küçük bir müstakil evden daha çok kişi alır."],
];
const dw = (IW - 2 * 0.45) / 3;
dadim.forEach(([b, a], i) => {
  const x = M + i * (dw + 0.45);
  kart(s, x, 1.25, dw, 2.75, "Dağıtım adımı " + (i + 1));
  numara(s, x + 0.25, 1.45, i + 1, C.accent2, 0.42);
  tb(s, b, { x: x + 0.8, y: 1.45, w: dw - 1.0, h: 0.42, fontSize: 17, bold: true, color: C.text1, valign: "middle" });
  tb(s, a, { x: x + 0.25, y: 2.05, w: dw - 0.45, h: 1.85, fontSize: 13.5, color: C.text2 });
  if (i < 2) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + dw + 0.1, y: 2.5, w: 0.25, h: 0.3, fill: { color: C.accent4 }, line: { type: "none" } });
});
tb(s, "Formül", { x: M, y: 4.25, w: 7.3, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
tb(s, [
  { text: "bina nüfusu = mahalle nüfusu × ", options: { color: C.text1 } },
  { text: "bina taban alanı ÷ mahalledeki konut binalarının toplam taban alanı", options: { color: C.accent2, bold: true } },
], { x: M, y: 4.62, w: 7.3, h: 0.7, fontSize: 15 });
tb(s, [
  { text: "Örnek, Gebze Hürriyet: ", options: { bold: true, color: C.text1 } },
  { text: "11.390 kişi, 1.839 konut binası, toplam taban alanı 227.686 m². 150 m²'lik bir binaya 11.390 × 150 ÷ 227.686 ≈ 7,5 kişi, 600 m²'lik bir bloğa ≈ 30 kişi düşer.", options: { color: C.text2 } },
], { x: M, y: 5.4, w: 7.3, h: 0.95, fontSize: 14 });
kart(s, 8.3, 4.25, W - M - 8.3, 2.45, "Bina ve daire farkı");
tb(s, [
  { text: "Bina ≠ daire", options: { bold: true, color: C.text1, breakLine: true } },
  { text: "72.662 bir bina sayısıdır, daire ya da hane sayısı değildir: bir apartmanda çok sayıda hane yaşar. Taban alanı, ayak izi çokgeninden hesaplandı.", options: { color: C.text2, breakLine: true } },
  { text: "Varsayım: kat sayısı yapıların yalnızca %2'sinde var; mahalle içinde kat yüksekliği eşit kabul edildi.", options: { color: C.text2 } },
], { x: 8.55, y: 4.4, w: W - M - 8.8, h: 2.2, fontSize: 13, paraSpaceAfter: 6 });
dipnot(s, "Kaynak: TÜİK ADNKS 2025; Overture Maps buildings 2026-11-18.0 (67.818'i Microsoft'un uydu görüntüsünden çıkardığı ayak izi); sql/06_dasimetrik.sql.");
notlar(s, {
  sure: "1,5 dk",
  soyle: "Mahalle nüfusu tek bir sayı; ama metroya erişim sokak sokak değişiyor. Bu yüzden nüfusu binalara dağıttık; bu yönteme dasimetrik dağıtım deniyor. Üç adım var. Birincisi TÜİK'in mahalle nüfusu. İkincisi konut olabilecek binalar: bina ayak izi, binanın tepeden bakınca görünen dış çizgisi; çoğu uydu görüntüsünden makine öğrenmesiyle çizilmiş. Küçük kulübeleri, fabrikaları, okulları ayıkladık. Üçüncüsü paylaştırma: nüfusu binalara eşit bölmedik, taban alanına göre dağıttık; büyük bir blok küçük bir evden daha çok kişi alıyor. Dikkat: 72.662 bina sayısı, daire ya da hane sayısı değil.",
  kaynak: [
    "Konut adayı kuralı (sql/06), elenen 18.729 bina: 30 m²'den küçük 10.613; binanın ortası OSM'de konut dışı arazi kullanımında (sanayi, ticaret, taş ocağı, inşaat, mezarlık…) 5.384; Overture alt tipi konut dışı (sanayi, tarım, ibadet, eğitim, ticaret, sağlık…) 1.540; 3.000 m²'den büyük 879; OSM'de okul/üniversite/hastane/spor/cezaevi alanında 289; yeraltı 24. Slayttaki 7.213 = 5.384 + 1.540 + 289.",
    "Taban alanı: ayak izi çokgeninin alanı, PostGIS ST_Area, EPSG:5254 (metre).",
    "Hürriyet örneği: nufus.yapi, konut_adayi, taban_m2 toplamı 227.686.",
    "Ortalama 11,2 kişi/bina = 812.804 ÷ 72.662; medyan bina tabanı 144 m².",
  ],
  soru: [
    ["72.662 konut az değil mi? 800 bin kişi / 4 = 200 bin hane olmalı.", "72.662 hane değil, bina sayısı. Ortalama bir binada 11 kişi, yani yaklaşık 3 hane var; müstakil evler ve apartmanlar karışık. Taban alanıyla dağıttığımız için büyük apartmanlar daha çok nüfus alıyor."],
    ["Bina sayısı kesin mi?", "Hayır, tahmin. Makine öğrenmesi bitişik binaları birleştirebilir, görüntü birkaç yıllık olabilir, sınıflandırma kuralları yaklaşık. Ama kişi sayıları TÜİK'ten ve mahalle düzeyinde kesin; bina hatası kişileri yalnızca mahalle içinde kaydırır. Bir sonraki slaytta saha sayımıyla karşılaştırdım."],
    ["Kat sayısı yok, yüksek bloklar?", "Doğru, kat bilgisi yapıların yalnızca %2'sinde var; mahalle içinde yoğunluk eşit varsayıldı. Sınırlılıklarda yazıyor. Daha iyi bir sürüm bina yüksekliği verisiyle taban alanı yerine kat alanı kullanır."],
    ["Uydu görüntüsünü siz mi işlediniz?", "Hayır; Microsoft'un uydu görüntüsünden makine öğrenmesiyle çıkardığı bina ayak izlerini Overture üzerinden kullandım."],
  ],
});

// =====================================================================
// 7 Bina verisinin kontrolü
// =====================================================================
s = yeni("ICERIK", "Veri ve yöntem");
baslik(s, "Bina verisinin kontrolü");
tb(s, "Bina yoğunluğu (bina / hektar): Gebze Hürriyet ve Yavuz Selim", { x: M, y: 1.25, w: 6.5, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
s.addChart(pres.charts.BAR, [{ name: "Bina / ha", labels: ["Saha sayımı (ÇŞB, 2018)", "Overture (bu proje)", "OpenStreetMap"], values: [22.4, 21.0, 0.25] }], grafik({
  x: M, y: 1.65, w: 6.5, h: 2.5, barDir: "bar", catAxisOrientation: "maxMin", barGapWidthPct: 45,
  chartColors: [HEX.dk2, HEX.accent2, HEX.accent6], dataLabelFormatCode: "0.0", dataLabelPosition: "outEnd", catAxisLabelFontSize: 14, valAxisMaxVal: 27,
}));
tb(s, "Saha sayımı: Çevre ve Şehircilik Bakanlığı plan raporu, Hürriyet–Yavuz Selim–Ulus–Mevlana'daki 201,6 ha'lık planlama alanında 4.522 yapı. Overture ve OSM: Hürriyet ve Yavuz Selim mahallelerinin tamamı (198 ha; 4.154 ve 50 bina). Sınırlar birebir aynı değil, ama yoğunluk aynı düzeyde; OSM'de bina neredeyse hiç çizilmemiş.", { x: M, y: 4.3, w: 6.5, h: 1.6, fontSize: 13, color: C.text2 });
tb(s, "Yoğun mahallelerde bina sayısı", { x: 7.55, y: 1.25, w: W - M - 7.55, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
tablo(s, [
  ["Mahalle", "OSM", "Overture"],
  ["Gebze Hürriyet", "19", "2.004"],
  ["Gebze Yavuz Selim", "31", "2.150"],
  ["Gebze Mustafapaşa", "43", "1.021"],
  ["Gebze Arapçeşme", "133", "2.357"],
  ["Darıca Kazımkarabekir", "133", "2.783"],
], { x: 7.55, y: 1.7, w: W - M - 7.55, colW: [2.85, 1.0, 1.33], sag: [1, 2], vurgu: { 1: HEX.accent6 } });
kart(s, M, 5.95, IW, 0.85, "TÜİK kontrolü");
tb(s, [
  { text: "%100  ", options: { bold: true, color: C.accent5, fontSize: 22 } },
  { text: "Binalara dağıtılan nüfus üç ilçede de TÜİK toplamına eşit: Çayırova 162.262 · Darıca 235.632 · Gebze 414.910", options: { color: C.text2 } },
], { x: M + 0.3, y: 6.02, w: IW - 0.6, h: 0.7, fontSize: 14, valign: "middle" });
notlar(s, {
  sure: "1 dk",
  soyle: "Uydu kaynaklı bina verisini bağımsız bir kaynakla karşılaştırdım. Çevre ve Şehircilik Bakanlığı'nın 2018'de Gebze için hazırladığı bir plan raporunda, Hürriyet ve Yavuz Selim çevresinde sahada 4.522 yapı sayılmış; hektar başına 22,4. Bizim verimizde aynı iki mahallede hektar başına 21 bina var. Sınırlar birebir aynı olmadığı için bu kesin bir doğrulama değil, ama büyüklük düzeyi tutuyor. OSM'de ise bina neredeyse hiç çizilmemiş: aynı yerde 50 bina. OSM'yi kullansaydık Hürriyet'teki 11 bin kişiyi 19 binaya yığacaktık.",
  kaynak: [
    "ÇŞB 2018: \"Kocaeli İli, Gebze İlçesi, Yavuzselim, Hürriyet, Ulus ve Mevlana Mahallelerine İlişkin 1/25.000 Ölçekli Nazım İmar Planı Değişikliği Plan Açıklama Raporu\", s. 4 ve 21: 2.016.124 m² (201,6 ha), 4.522 yapı (4.397 konut). belgeler/kaynaklar/CSB_2018_...pdf; webdosya.csb.gov.tr.",
    "Overture/OSM sayıları: nufus.yapi (mahalle_gid) ve nufus.bina (mahalle poligonuyla kesişen); mahalle alanları: Hürriyet 99,2 ha, Yavuz Selim 98,8 ha.",
    "Yoğunluk: saha 4.522 / 201,6 = 22,4; Overture 4.154 / 198 = 21,0; OSM 50 / 198 = 0,25 bina/ha.",
    "TÜİK kontrolü: sql/06 sonundaki ilçe toplamı karşılaştırması.",
  ],
  soru: [
    ["Konut (daire) sayısını da doğruladınız mı?", "Hayır; elimizde ilçe ya da mahalle düzeyinde açık bir daire sayısı yok. Aynı ÇŞB raporunda 2017 için Hürriyet'te 3.015 hane ve 12.071 kişi var; bizim 1.839 konut binamızla bina başına yaklaşık 1,6 hane ediyor. Raporda bu alandaki yapıların %74'ü 1–2 katlı; yani tutarlı. Ama yıllar farklı olduğu için bunu yalnızca destekleyici bir kontrol sayıyorum."],
    ["2018'den bu yana kentsel dönüşüm olmadı mı?", "Olmuş olabilir; bu yüzden karşılaştırmayı birebir sayı değil, yoğunluk düzeyi olarak sunuyorum."],
  ],
});

// =====================================================================
// 8 Yürüme erişimi
// =====================================================================
s = yeni("ICERIK", "Bulgular: yürüme");
baslik(s, "İstasyonlara yürüme mesafesi");
r = harita(s, "02_yurume_erisim", "İstasyonlara yol ağı üzerinden 5, 10 ve 15 dakikalık yürüme alanları ve 800 m kuş uçuşu daire");
sayi(s, r.x, 1.25, r.w, "313.194", C.accent2, "kişi 15 dk yürüme mesafesinde", "nüfusun %38,5'i");
sayi(s, r.x, 3.0, r.w, "200.863", C.accent2, "kişi 10 dk yürüme mesafesinde", "%24,7");
tb(s, "Gerçek yol ağında, 1,25 m/sn (≈4,5 km/sa) yürüme hızıyla; otoyol, demiryolu ve dolambaçlı sokaklar hesaba katıldı.", { x: r.x, y: 4.8, w: r.w, h: 1.5, fontSize: 13, color: C.text2 });
notlar(s, {
  sure: "1 dk",
  soyle: "İstasyonlardan gerçek yol ağı üzerinde 5, 10 ve 15 dakikada yürünebilen alanları hesapladık; buna izokron, yani eş-süre alanı deniyor. 15 dakikada 313 bin kişi, nüfusun yüzde 38,5'i, bir istasyona yürüyebiliyor. Kırmızı kesikli daireler klasik yöntemin 800 metrelik daireleri; bir sonraki slaytta ikisini karşılaştırıyorum.",
  kaynak: ["313.194 / 200.863: analiz.koridor_etki, istasyon girişi 100 m senaryosu (sql/05, sql/07).", "pgr_drivingDistance, ana yaya ağı, yönsüz, 900 sn; kenarlar kısmen yürünür; 50 m tampon."],
  soru: [["Neden 1,25 m/sn?", "Literatürde yaygın ortalama yürüme hızı (≈4,5 km/sa). Eğim, kaldırım ve ışık bekleme yok; süreler iyimser alt sınır."], ["İstasyon girişleri belli değil?", "Doğru. İstasyon çevresinde 0–200 m giriş yarıçapı denendi; sonuç 297.818 ile 320.528 arasında değişiyor (yedek slayt)."]],
});

// =====================================================================
// 9 800 m daire karşılaştırması
// =====================================================================
s = yeni("ICERIK", "Bulgular: yürüme");
baslik(s, "800 m daire yöntemi nüfusu fazla sayıyor");
const ist9 = [["Darıca Sahil", 4167, 8715], ["Darıca Cumhuriyet M.", 22239, 27217], ["Farabi DH", 27124, 37907], ["Gebze Gar", 22273, 34348], ["Fatih DH", 25718, 42260], ["Gebze Kent Meydanı", 31158, 45287], ["Stadyum", 25482, 40748], ["Akse Sapağı", 39369, 48191], ["Adliye", 10246, 19246], ["Yenikent", 16748, 22685]];
s.addChart(pres.charts.BAR, [
  { name: "800 m kuş uçuşu daire", labels: ist9.map((x) => x[0]), values: ist9.map((x) => x[2]) },
  { name: "10 dk yürüme, yol ağı", labels: ist9.map((x) => x[0]), values: ist9.map((x) => x[1]) },
], grafik({
  x: M, y: 1.2, w: 7.6, h: 5.6, barDir: "bar", barGrouping: "clustered", catAxisOrientation: "maxMin", barGapWidthPct: 40,
  chartColors: [HEX.accent3, HEX.accent2], dataLabelFormatCode: "#,##0", dataLabelPosition: "outEnd", dataLabelFontSize: 10, catAxisLabelFontSize: 12,
  showLegend: true, legendPos: "t", valAxisMaxVal: 58000,
}));
const k9 = 8.6, w9 = W - M - k9;
tb(s, [
  { text: "Klasik yöntem: ", options: { bold: true, color: C.text1 } },
  { text: "istasyonun çevresine 800 m yarıçaplı daire çizilir; bu, yaklaşık 10 dk yürüme varsayımıdır.", options: { color: C.text2, breakLine: true } },
  { text: "Bu proje: ", options: { bold: true, color: C.text1 } },
  { text: "yol ağında gerçekten 10 dk'da yürünebilen alan.", options: { color: C.text2 } },
], { x: k9, y: 1.3, w: w9, h: 1.9, fontSize: 14, paraSpaceAfter: 8 });
sayi(s, k9, 3.3, w9, "1,2–2,1 kat", C.accent6, "daire, istasyona göre bu kadar", "fazla nüfus sayıyor");
tb(s, [
  { text: "Darıca Sahil 2,1 kat: ", options: { bold: true, color: C.text1 } }, { text: "dairenin yarısı deniz.", options: { color: C.text2, breakLine: true } },
  { text: "Adliye 1,9 kat: ", options: { bold: true, color: C.text1 } }, { text: "otoyol ve demiryolu yolu uzatıyor.", options: { color: C.text2 } },
], { x: k9, y: 5.0, w: w9, h: 1.3, fontSize: 13.5, paraSpaceAfter: 6 });
dipnot(s, "OSB istasyonu grafikte yok: sanayi alanında 10 dk yürümede 85 kişi yaşıyor (oran 15 kat). Kaynak: analiz.istasyon_etki, analiz.istasyon_etki_tampon (sql/07).");
notlar(s, {
  sure: "1 dk",
  soyle: "Toplu taşıma planlamasında sık kullanılan yöntem, istasyonun çevresine 800 metrelik bir daire çizip içindeki nüfusu saymak; 800 metre yaklaşık 10 dakikalık yürüyüş kabul ediliyor. Ama insanlar kuş uçuşu değil, sokaklardan yürüyor. Gri çubuklar dairenin saydığı nüfus, mavi çubuklar yol ağında gerçekten 10 dakikada yürünebilen alandaki nüfus. Daire her istasyonda 1,2 ile 2,1 kat fazla sayıyor. En büyük fark Darıca Sahil'de, çünkü dairenin yarısı deniz; Adliye'de ise otoyol ve demiryolu yürüme yolunu uzatıyor.",
  kaynak: ["analiz.istasyon_etki (dakika = 10) ve analiz.istasyon_etki_tampon (mesafe_m = 800); oran = daire ÷ 10 dk.", "Oranlar: Darıca Sahil 2,09; Adliye 1,88; Fatih DH 1,64; Stadyum 1,60; Gebze Gar 1,54; Gebze Kent M. 1,45; Farabi DH 1,40; Yenikent 1,35; Darıca Cumhuriyet M. 1,22; Akse Sapağı 1,22."],
  soru: [["800 m nereden geliyor?", "Toplu taşıma odaklı kentsel gelişim (TOD) literatüründe raylı istasyon için yaygın kabul edilen yürüme yarıçapı (yarım mil ≈ 800 m)."], ["Bu fark neden önemli?", "Daireyle planlarsak 'bu insanlar zaten yürüyebiliyor' deyip besleyici otobüs gerektiren yerleri gözden kaçırırız."]],
});

module.exports = { pres, yeni, tb, baslik, notlar, dipnot, harita, sayi, halka, numara, kart, tablo, grafik, C, HEX, W, M, IW, GORSEL };

if (require.main === module) {
  // 10 ve sonrası, yedekler: slaytlar_2.js
  try { require("./slaytlar_2.js"); } catch (e) { if (e.code !== "MODULE_NOT_FOUND" || !/slaytlar_2/.test(e.message)) throw e; }
  (async () => {
    const out = path.join(__dirname, process.env.SUNUM_CIKTI || "metro_gelirken.pptx");
    await pres.writeFile({ fileName: out });
    await applyTheme(out, THEME);
    console.log("yazıldı:", out);
  })();
}
