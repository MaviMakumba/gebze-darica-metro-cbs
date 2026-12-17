// Slayt 10 ve sonrası + yedekler. olustur.js tarafından yüklenir (tek başına çalıştırılmaz).
const path = require("path");
const { pres, yeni, tb, baslik, notlar, dipnot, harita, sayi, halka, numara, kart, tablo, grafik, C, HEX, W, M, IW, GORSEL } = require("./olustur.js");

let s, r;

// =====================================================================
// 10 Mahalleler
// =====================================================================
s = yeni("ICERIK", "Bulgular: yürüme");
baslik(s, "Mahallelere göre yürüme erişimi");
r = harita(s, "03_mahalle_etki", "Mahalle nüfusunun istasyona 15 dakika yürüme mesafesindeki payı");
sayi(s, r.x, 1.25, r.w, "113 bin", C.accent6, "kişi, Darıca'nın 6 mahallesinde", "istasyona 15 dk'da yürüyemiyor");
tb(s, "Osmangazi, Nenehatun, Sırasöğütler, Emek, Piri Reis, Bayramoğlu", { x: r.x, y: 2.85, w: r.w, h: 0.7, fontSize: 12, color: C.text2 });
sayi(s, r.x, 3.75, r.w, "%98–100", C.accent2, "Gebze merkezinde yürüme payı", "Osman Yılmaz, Hacıhalil, Mustafapaşa");
tb(s, "Bu 113 bin kişi metroya ancak otobüsle bağlanabilir.", { x: r.x, y: 5.6, w: r.w, h: 0.8, fontSize: 13, bold: true, color: C.text1 });
notlar(s, {
  sure: "1 dk",
  soyle: "Mahalle düzeyinde bakınca tablo ikiye ayrılıyor. Gebze merkezi neredeyse tamamen yürüme mesafesinde. Darıca'nın kuzeyinde ve batısında ise 113 bin kişi istasyona yürüyemiyor; bu kişiler metroya ancak otobüsle bağlanabilir. Bir sonraki soru bu: otobüs onları metroya götürüyor mu?",
  kaynak: ["analiz.mahalle_etki (pay_15dk). Darıca: Osmangazi 31.791 (%0), Nenehatun 27.219 (%0), Sırasöğütler 17.831 (%4,4), Emek 14.015 (%0), Piri Reis 11.495 (%0), Bayramoğlu 10.556 (%0); toplam 112.907.", "Gebze: Osman Yılmaz %99,7, Hacıhalil %100, Mustafapaşa %98,2.", "İlçe toplamı 15 dk yürüme payı: Darıca %42,0; Gebze %48,7; Çayırova %7,6."],
  soru: [["Kazımkarabekir?", "Darıca'nın en kalabalık mahallesi (45.281); %64,5'i 15 dk içinde."], ["Çayırova neden bu kadar düşük?", "M1 Çayırova'nın yalnızca doğu kenarından geçiyor; planlanan M1B kolu açılırsa durum değişir."]],
});

// =====================================================================
// 11 Bağlantı türü
// =====================================================================
s = yeni("ICERIK", "Bulgular: otobüs bağlantısı");
baslik(s, "Her binanın metroya bağlantı türü");
r = harita(s, "05_metroya_baglanti", "Her binanın metroya en iyi bağlantısı: yürüyerek, sık otobüs, orta, seyrek ya da durak yok");
sayi(s, r.x, 1.25, r.w, "%87", C.accent2, "metroya yürüyerek ya da", "sık otobüsle bağlanabiliyor");
sayi(s, r.x, 3.0, r.w, "79.498", C.accent6, "kişinin bağlantısı zayıf", "seyrek otobüs ya da durak yok");
tb(s, "Otobüs bağlantısı: binadan 5 dk içindeki duraktan kalkıp bir metro istasyonunun yakınından geçen hat; sıklık sabah 07–09 tarifesinden.", { x: r.x, y: 4.75, w: r.w, h: 1.7, fontSize: 12.5, color: C.text2 });
notlar(s, {
  sure: "1,5 dk",
  soyle: "Bu harita projenin ana sonucu. Her nokta bir bina; rengi, o binadaki insanların metroya en iyi nasıl bağlanabildiğini gösteriyor. Koyu mavi yürüyerek, açık mavi 15 dakikadan sık gelen bir otobüsle. Nüfusun yüzde 87'si böyle bağlanabiliyor; bu iyi haber. Ama yaklaşık 80 bin kişinin bağlantısı zayıf: ya 5 dakika içinde durak yok, ya otobüs seyrek, ya da hat metroya gitmiyor. Kırmızı kümeler Darıca'nın batısında, Gebze Barış ve Hürriyet'te toplanıyor.",
  kaynak: ["analiz.yapi_metro_baglanti (sql/08): yürüme %38,5 (313.194); sık otobüs ≤15 dk aralık %48,9 (397.619); orta 16–30 dk %2,8 (22.493); seyrek %1,7 (14.139); hat metroya gitmiyor %0,7 (5.459); 5 dk'da durak yok %7,4 (59.900).", "Zayıf = seyrek + metroya gitmeyen + durak yok = 79.498 (%9,8).", "Aktarma durağı: istasyon girişinden yol ağında en çok 5 dk (300 sn) yürüme mesafesindeki durak; sıklık: binanın 5 dk yakınındaki duraklardan geçip bir aktarma durağına varan hatların hafta içi 07–09 ilk durak kalkışları toplamı (≥8 sık, 4–7 orta, 1–3 seyrek; TCQSM)."],
  soru: [["Sık otobüs neden 15 dk?", "15 dakikanın altında aralıkla gelen otobüste yolcu tarifeye bakmadan durağa gelir; yaygın kullanılan bir eşik. 16–30 dk 'orta' olarak ayrı gösterildi."], ["Otobüs + otobüs + metro?", "Hesaba katılmadı; tek aktarma (otobüs → metro) sınır kabul edildi. İki aktarmalı yolculuk pratikte çok az tercih ediliyor."]],
});

// =====================================================================
// 12 Otobüs hatları
// =====================================================================
s = yeni("ICERIK", "Öneriler");
baslik(s, "Otobüs hatlarının metroyla ilişkisi");
r = harita(s, "04_hat_sinif", "67 otobüs hattının metro koridoruyla ilişkisi: paralel, uzun ortak kesim ve diğer");
sayi(s, r.x, 1.25, r.w, "6 hat", C.accent2, "metroyla aynı güzergâhı izliyor", "416, 417, 418, 419, 422, 507");
sayi(s, r.x, 3.0, r.w, "23 hat", C.accent1, "uzun bir kesimi metroyla ortak", "501 ailesi, 502, 510, 515, 425…");
tb(s, [
  { text: "Öneri: ", options: { bold: true, color: C.text1 } },
  { text: "paralel hatların sefer sayısı azaltılabilir; uzun ortak kesimli hatlar istasyonda bitirilip ağın metroya uzak kesimlerine kaydırılabilir.", options: { color: C.text2 } },
], { x: r.x, y: 4.75, w: r.w, h: 1.8, fontSize: 13 });
notlar(s, {
  sure: "1 dk",
  soyle: "67 hattın her biri için metro koridorunda ne kadar yol aldığına ve kaç istasyonun yanından geçtiğine baktım. Mavi 6 hat neredeyse tamamen metroyla aynı yolu izliyor; metro açılınca bu hatlar yolcu kaybedecek. Turuncu 23 hattın uzun bir kesimi metroyla ortak. Bu hatlar istasyonda bitirilirse, aynı otobüsler metroya uzak mahalleleri beslemek için kullanılabilir.",
  kaynak: ["analiz.hat_metro (sql/08): metro koridoru 300 m; sınıf: paralel (koridor payı yüksek ve çok istasyon) / uzun ortak kesim / diğer.", "Paralel (en az bir yönde): 416, 417, 418, 419, 422, 507. Uzun ortak kesim: 23 hat (501 ailesi, 502, 510, 515, 425, 430, 440…)."],
  soru: [["Hat kaldırmayı mı öneriyorsunuz?", "Hayır, kesin bir kaldırma önerisi değil; sefer ve güzergâh düzenlemesi için aday listesi. Karar yolcu sayımı (Kocaeli Kart) verisiyle verilmeli; bu veri açık değil."]],
});

// =====================================================================
// 13 Öneri haritası
// =====================================================================
s = yeni("ICERIK", "Öneriler");
baslik(s, "Bağlantısı zayıf bölgeler için öneriler");
r = harita(s, "06_besleyici_oneri", "Bağlantısı zayıf 22 yapı kümesi ve öneri türleri, önerilen besleyici güzergâhlar");
sayi(s, r.x, 1.15, r.w, "22 küme", C.text1, "63.958 kişi, en az 1.000 kişilik", "", 28);
const tur13 = [
  [HEX.accent1, "Yeni besleyici hat", "9 küme · 30.788 kişi"],
  ["257DE0", "Sefer sıklığını artır", "3 küme · 14.187 kişi"],
  ["00B894", "Yaya bağlantısı", "7 küme · 11.989 kişi"],
  ["5A5A5A", "Kırsal: çağrılı hizmet", "3 küme · 6.993 kişi"],
];
tur13.forEach(([renk, ad, sayiMetin], i) => {
  const y = 2.55 + i * 0.82;
  s.addShape(pres.shapes.RECTANGLE, { x: r.x, y: y + 0.06, w: 0.22, h: 0.22, fill: { color: renk }, line: { type: "none" } });
  tb(s, ad, { x: r.x + 0.35, y, w: r.w - 0.35, h: 0.35, fontSize: 14, bold: true, color: C.text1 });
  tb(s, sayiMetin, { x: r.x + 0.35, y: y + 0.36, w: r.w - 0.35, h: 0.4, fontSize: 13, color: C.text2 });
});
tb(s, "Küme numarası büyüklük sırası (1 = en kalabalık).", { x: r.x, y: 5.95, w: r.w, h: 0.6, fontSize: 12, color: C.text2 });
notlar(s, {
  sure: "1,5 dk",
  soyle: "Bağlantısı zayıf binaları kümeledim ve en az bin kişilik 22 bölge çıktı. Her kümeye sorunun türüne göre bir öneri verdim. Turuncu kümelerde yakında metroya giden sık bir hat yok: yeni besleyici hat gerekiyor. Mavide hat var ama seyrek: sefer artışı yeterli. Yeşilde sık hat 400 metre yakında, sorun yürüyüş yolu ya da durağın yeri. Gri kümeler kırsal; düzenli hat yerine çağrılı, yani talebe göre çalışan bir hizmet daha uygun.",
  kaynak: ["analiz.besleme_kume (sql/09): ST_ClusterDBSCAN eps 300 m (bir durağın ~5 dk yürüme alanı), küme ≥1.000 kişi.", "Öneri kuralı: 400 m içinde sık hat → yaya bağlantısı; metroya giden seyrek/orta hat → sıklık; hiçbiri → yeni besleyici; kırsal yoğunluk → çağrılı hizmet (DDRT).", "Güzergâh: pgRouting ile kümeden en yakın istasyona en kısa yol (analiz.besleyici_oneri)."],
  soru: [["Neden 300 m?", "Duyarlılık denendi: 200 m'de 21 küme / 54.312 kişi, 400 m'de 17 küme / 71.145 kişi; 300 m ortada ve durak etki alanına yakın (yedek slayt)."], ["DDRT nedir?", "Talebe duyarlı toplu taşıma: sabit tarifeli hat yerine, yolcunun çağırdığı ve güzergâhı talebe göre oluşan minibüs hizmeti."]],
});

// =====================================================================
// 14 Öncelikli besleyiciler (tablo)
// =====================================================================
s = yeni("ICERIK", "Öneriler");
baslik(s, "Öncelikli besleyici hat önerileri");
tablo(s, [
  ["Küme", "Mahalleler", "Kişi", "Metro istasyonu", "Uzunluk", "Süre", "Öneri"],
  ["1", "Gebze Barış", "6.827", "Stadyum", "2,4 km", "7–10 dk", "yeni besleyici"],
  ["2", "Darıca Kazımkarabekir, Bağlarbaşı", "5.762", "Darıca Cumhuriyet M.", "1,2 km", "4–5 dk", "sefer artışı"],
  ["3", "Darıca Piri Reis, Cami, Bayramoğlu", "5.375", "Darıca Sahil", "2,4 km", "7–10 dk", "yeni besleyici"],
  ["4", "Gebze Kirazpınar, Sultan Orhan", "5.108", "Stadyum", "2,8 km", "8–11 dk", "sefer artışı"],
  ["5", "Gebze Hürriyet, Köşklü Çeşme, Mevlana", "4.401", "Fatih DH", "2,9 km", "9–12 dk", "yeni besleyici"],
  ["7", "Darıca Bayramoğlu, Emek; Gebze Cumhuriyet", "3.692", "Darıca Sahil", "5,6 km", "17–22 dk", "yeni besleyici"],
  ["8", "Darıca Sırasöğütler, Osmangazi", "3.564", "Gebze Gar", "2,5 km", "7–10 dk", "yeni besleyici"],
], { y: 1.35, w: IW, colW: [0.75, 4.1, 0.95, 2.35, 1.15, 1.15, 1.68], sag: [2, 4, 5], boyut: 14, rowH: 0.52 });
tb(s, "Süre: önerilen güzergâhın 20 ve 15 km/sa ortalama hızla yolculuk süresi. Küme 6 (Gebze Cumaköy, Mollafenari, Kadıllı; 3.825 kişi) kırsal: 12,5 km'lik bir hat yerine çağrılı hizmet önerildi.", { x: M, y: 5.75, w: IW, h: 0.8, fontSize: 13, color: C.text2 });
dipnot(s, "Kaynak: analiz.besleyici_oneri (sql/09); güzergâh pgRouting ile kümeden istasyona en kısa yol.");
notlar(s, {
  sure: "1 dk",
  soyle: "En kalabalık kümeler için önerileri tabloya döktüm. Örneğin Gebze Barış'ta 6.800 kişi var; 2,4 kilometrelik bir besleyiciyle Stadyum istasyonuna 7–10 dakikada bağlanabilir. Darıca'nın batısındaki Piri Reis, Cami ve Bayramoğlu, Darıca Sahil'e; Sırasöğütler ve Osmangazi de Gebze Gar'a bağlanabilir. Bunlar kısa, ucuz hatlar; metroya yeni yolcu getirmenin en doğrudan yolu.",
  kaynak: ["analiz.besleyici_oneri: kume_no, mahalleler, nufus, istasyon, uzunluk_km, sure_dk_20kmsa, sure_dk_15kmsa.", "Küme 7'nin rotası 5,6 km (uzak); küme 6 kırsal (12,5 km)."],
  soru: [["Bu hatlar ne kadar yolcu taşır?", "Tahmin etmedim; elimizde talep verisi (yolculuk anketi, Kocaeli Kart) yok. Tablo, kaç kişinin bu hatla metroya bağlanabileceğini gösteriyor; gerçek kullanım için talep çalışması gerekir."]],
});

// =====================================================================
// 15 Senaryolar (4 harita)
// =====================================================================
s = yeni("ICERIK", "Metroyla yolculuk");
baslik(s, "Seçilen yolculuklarda süre kazancı");
harita(s, "07_senaryo_kazanc", "Dört varış senaryosu için mahalle ortalama süre kazancı: Darıca Sahil, Farabi DH, Gebze Gar, Gebze merkez", { oran: 300 / 148 });
dipnot(s, "Kapıdan kapıya, temkinli varsayım: tarifeye bakan yolcu, metro uçtan uca 22 dk ve 10 dk aralık. Bugün: yürüme ya da aktarmasız tek otobüs (16 km/sa).");
notlar(s, {
  sure: "1,5 dk",
  soyle: "Seçtiğim yolculuklar için, her binadan kapıdan kapıya süreyi bugün ve metroyla hesapladım. Haritalarda mahallelerin ortalama kazancı var; başlıkta nüfus ağırlıklı ortalama süre. Örneğin pazar günü Darıca Sahil'e gitmek bugün ortalama 45 dakika, metroyla 30 dakika. Temkinli varsayım kullandım: metro uçtan uca 22 dakika ve 10 dakikada bir. En büyük kazanç, bugün doğrudan otobüsü olmayan uzak mahallelerde.",
  kaynak: ["analiz.senaryo_yapi / senaryo_mahalle / senaryo_ozet (sql/11). Tarifeli bekleme, kötümser metro (22 dk + 10 dk aralık).", "Nüfus ağırlıklı ortalama (bugün → metroyla): Darıca Sahil (pazar) 45,3 → 29,8; Farabi DH 33,4 → 24,1; Gebze Gar 26,6 → 21,7; Gebze merkez 26,9 → 23,3.", "Bugün: varışa ≤45 dk yürüme ya da aktarmasız tek otobüs; otobüs hızı 16 km/sa (Moovit kalibrasyonu). Metro: başka istasyona ≤15 dk yürüme ya da otobüs + metro + 1 dk çıkış; kişi kısa olanı seçer."],
  soru: [["Metro uçtan uca süre nereden?", "Basında açıklanan 19–22 dk; sefer aralığı açıklanmadığı için 5 ve 10 dk denendi. Slayttaki değerler kötümser uç (yedek slaytta iki uç)."], ["Otobüste trafik?", "Tek ortalama hız kullanıldı (16 km/sa); saat dilimine göre trafik farkı yok. Bu bir sınırlılık."], ["Bugün aktarmalı gidenler?", "Otobüs–otobüs aktarmalı yolculuk hesaplanmadı; aktarmasız ulaşamayanlar ortalamaya katılmadı ve ayrı raporlandı."]],
});

// =====================================================================
// 16 İlçeler arası erişim
// =====================================================================
s = yeni("ICERIK", "Metroyla yolculuk");
baslik(s, "Metro en çok ilçeler arası yolculukta fark yaratıyor");
tb(s, "45 dk içinde varabilen nüfusun payı (kapıdan kapıya, temkinli)", { x: M, y: 1.3, w: 7.6, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
s.addChart(pres.charts.BAR, [
  { name: "Bugün", labels: ["Gebze → Darıca Sahil (pazar)", "Darıca → Stadyum", "Gebze → Farabi DH"], values: [18, 38, 53] },
  { name: "Metroyla", labels: ["Gebze → Darıca Sahil (pazar)", "Darıca → Stadyum", "Gebze → Farabi DH"], values: [87, 89, 91] },
], grafik({
  x: M, y: 1.7, w: 7.6, h: 4.3, barDir: "bar", barGrouping: "clustered", catAxisOrientation: "maxMin", barGapWidthPct: 50,
  chartColors: [HEX.accent3, HEX.accent1], dataLabelFormatCode: "\"%\"0", dataLabelPosition: "outEnd", catAxisLabelFontSize: 14,
  showLegend: true, legendPos: "t", legendFontSize: 13, valAxisMaxVal: 105,
}));
const k16 = 8.6, w16 = W - M - k16;
sayi(s, k16, 1.3, w16, "17,2 → 16,8 dk", C.accent3, "Darıca → Gebze Gar, ilçe içi:", "metro az fark yaratıyor", 28);
tb(s, "İlçeler arasında ise bugün doğrudan otobüs ya yok ya da seyrek; metro bu yolculukları 45 dakikanın altına indiriyor.", { x: k16, y: 3.2, w: w16, h: 1.4, fontSize: 14, color: C.text2 });
kart(s, k16, 4.8, w16, 1.6, "Erişilebilirlik notu");
tb(s, "Bu bir erişilebilirlik ölçüsü: kaç kişinin gidebileceğini gösterir, kaç kişinin gideceğini değil.", { x: k16 + 0.2, y: 4.95, w: w16 - 0.4, h: 1.35, fontSize: 13.5, color: C.text1 });
dipnot(s, "Kaynak: analiz.senaryo_yapi (sql/11), ilçe bazında; tarifeli bekleme, metro 22 dk + 10 dk aralık.");
notlar(s, {
  sure: "1 dk",
  soyle: "Süreleri ilçe bazında topladığımda ilginç bir sonuç çıktı. Metro, ilçe içi yolculukta neredeyse fark yaratmıyor: Darıca'dan Gebze Gar'a bugün 17, metroyla yine 17 dakika. Fark ilçeler arasında: pazar günü Gebze'den Darıca Sahil'e 45 dakikada varabilenler bugün yüzde 18, metroyla yüzde 87. Darıca'dan Stadyum'a yüzde 38'den 89'a. Bu, 'kaç kişi gidecek' değil 'kaç kişi gidebilir' sorusunun cevabı; yani bir fırsat ölçüsü.",
  kaynak: ["analiz.senaryo_yapi: ilçe = başlangıç binasının ilçesi; 45 dk içinde varabilen nüfus ÷ ilçe nüfusu. Tarifeli bekleme, kötümser metro.", "Darıca → Gebze Gar: nüfus ağırlıklı ortalama 17,2 → 16,8 dk."],
  soru: [["Kümülatif fırsat ölçüsü nedir?", "Belirli bir sürede (burada 45 dk) bir yere ulaşabilen nüfus. Ulaşım planlamasında yaygın bir erişilebilirlik ölçüsü; talep tahmini değildir."]],
});

// =====================================================================
// 17 OSB ve servisler
// =====================================================================
s = yeni("ICERIK", "Metroyla yolculuk");
baslik(s, "OSB ve personel servisleri");
const osb = [
  ["Çalışanların çoğu servisle gidiyor", "Gebze OSB'ye ulaşımda personel servisleri ve otomobil ağırlıkta. Bu yüzden OSB için hesapladığım toplu taşıma süre kazancını sonuç olarak öne çıkarmadım."],
  ["Servis verisi açık değil", "SKUP Tedbir 10.1.2: servis hizmetleri için \"kapsamlı veri bulunmamakta\". Servis güzergâhları ve kullanıcı sayısı kamuya açık değil."],
  ["SKUP önerisi", "Tedbir 10.2.1: servis güzergâhlarının toplu taşımayla bütünleştirilmesi; sanayi alanlarındaki talebin toplu taşımayla karşılanması."],
];
osb.forEach(([b, a], i) => {
  const y = 1.35 + i * 1.45;
  halka(s, M, y + 0.06);
  tb(s, b, { x: M + 0.5, y, w: 6.6, h: 0.42, fontSize: 18, bold: true, color: C.text1 });
  tb(s, a, { x: M + 0.5, y: y + 0.45, w: 6.6, h: 0.95, fontSize: 14, color: C.text2 });
});
kart(s, 7.9, 1.35, W - M - 7.9, 4.3, "OSB önerisi");
tb(s, [
  { text: "Öneri", options: { bold: true, color: C.accent1, fontSize: 18, breakLine: true } },
  { text: "Servis güzergâhları Yenikent ve OSB istasyonlarına bağlansın: çalışan metroyla istasyona, oradan servisle fabrikaya.", options: { color: C.text1, breakLine: true } },
  { text: "OSB istasyonunun 15 dk yürüme alanında yalnızca 191 kişi yaşıyor; bu istasyonu besleyecek olan yürüyüş değil, aktarma.", options: { color: C.text2 } },
], { x: 8.15, y: 1.55, w: W - M - 8.4, h: 3.95, fontSize: 15, paraSpaceAfter: 10 });
tb(s, "Bugün çalışma alanında 471 bin kişi OSB'ye aktarmasız otobüsle ulaşamıyor.", { x: M, y: 5.9, w: IW, h: 0.5, fontSize: 15, bold: true, color: C.text1 });
dipnot(s, "Kaynak: Kocaeli SKUP Özet Raporu (2024), s. 32; analiz.senaryo_yapi (OSB işe giriş senaryosu, sql/11).");
notlar(s, {
  sure: "1 dk",
  soyle: "OSB metronun son istasyonu, ama OSB'ye toplu taşımayla değil, çoğunlukla personel servisiyle ya da otomobille gidiliyor. Bu yüzden OSB için hesapladığım toplu taşıma süre kazancını sonuç olarak öne çıkarmadım; servisle gidenleri temsil etmiyor. SKUP da servis verisinin eksik olduğunu söylüyor ve servislerin toplu taşımayla bütünleşmesini öneriyor. Benim önerim: servisler Yenikent ve OSB istasyonlarından kalksın; çalışan metroyla gelip servise aktarma yapsın.",
  kaynak: ["SKUP Özet Rapor s. 32: Tedbir 10.1.1 (\"servis taşımacılığı ve güzergâhların mevcut durumu özel taşımacılığın ağırlığını artırmakta\"), 10.1.2 (\"kapsamlı veri bulunmamakta\"), 10.2.1 (servis güzergâhlarının entegrasyonu). s. 49: izleme göstergesi \"servis yolcularının yüzdesi\".", "Özet raporda ulaşım türü payı (otomobil / servis / otobüs) sayısal olarak yok; 'çoğunluk servisle gidiyor' nitel bir değerlendirme.", "471.284: OSB işe giriş senaryosunda bugün aktarmasız ulaşamayan nüfus (analiz.senaryo_yapi).", "OSB istasyonu yürüme alanı nüfusu: analiz.istasyon_etki (5 dk 30, 10 dk 85, 15 dk 191 kişi)."],
  soru: [["OSB'ye metroyla ne kadar sürüyor?", "Toplu taşımayla giden biri için hesapladım: bugün ortalama 69 dk, metroyla 30 dk (temkinli). Ama bu yalnızca servisi olmayan, toplu taşımayla giden azınlık için geçerli; bu yüzden sonuç olarak sunmadım."], ["Servis payı neden bilinmiyor?", "SKUP özet raporunda sayısal pay yok; ayrıntılı hane anketi verisi açık değil. SGK istihdam verisi ve servis güzergâhları gelecek çalışma."]],
});

// =====================================================================
// 18 Etki endeksi
// =====================================================================
s = yeni("ICERIK", "Sonuç");
baslik(s, "Metrodan en çok yararlanan mahalleler");
r = harita(s, "08_etki_endeksi", "Mahalle etki endeksi: yürüme payı, süre kazancı ve zayıf bağlantı payı; siyah çerçeve ağırlıkların çoğunda ilk 10");
tb(s, "Endeks üç göstergeden:", { x: r.x, y: 1.25, w: r.w, h: 0.35, fontSize: 14, bold: true, color: C.text1 });
tb(s, [
  { text: "istasyona yürüyebilen pay (+)", options: { bullet: { indent: 12 }, breakLine: true } },
  { text: "ortalama süre kazancı (+)", options: { bullet: { indent: 12 }, breakLine: true } },
  { text: "zayıf bağlantılı pay (−)", options: { bullet: { indent: 12 } } },
], { x: r.x, y: 1.65, w: r.w, h: 1.15, fontSize: 13, color: C.text2, paraSpaceAfter: 3 });
sayi(s, r.x, 2.9, r.w, "66 ağırlık", C.accent2, "denendi; tek bir birinci yok", "", 28);
tb(s, "Çoğunda ilk 10'da kalan 8 mahalle: Darıca Yeni Mahalle, Yalı, Zincirlikuyu; Gebze Yenikent, Hacıhalil, Mevlana, Mustafapaşa, Osman Yılmaz.", { x: r.x, y: 4.3, w: r.w, h: 2.0, fontSize: 13, color: C.text1 });
notlar(s, {
  sure: "1 dk",
  soyle: "Üç göstergeyi birleştirip mahalleleri sıraladım. Tek bir ağırlık seti seçmek keyfi olacağı için, üç göstergenin ağırlıklarını 0,1 adımla değiştirip 66 kombinasyonun hepsini denedim. Sonuç: tek bir 'birinci' mahalle yok, sıralama ağırlığa duyarlı. Ama 8 mahalle ağırlıkların çoğunda ilk 10'da kalıyor: Gebze merkezi ile Yenikent ve Darıca'nın sahil mahalleleri. Gebze'nin kırsal mahalleleri ise her ağırlıkta en altta.",
  kaynak: ["analiz.mahalle_endeks, analiz.mahalle_endeks_duyarlilik (sql/12). Min–maks ölçekleme; ana harita eşit ağırlık.", "8 mahalle 66 ağırlığın 43–58'inde ilk 10'da.", "Göstergeler bağımsız değil: G3 ile G1 r = −0,51, G2 r = −0,66; endeks yalnızca sıralama aracı."],
  soru: [["Neden eşit ağırlık?", "Eşit ağırlık yalnızca haritadaki renk için; sonucu 66 ağırlıkla test ettim ve yalnızca ağırlıktan bağımsız kalan grubu sonuç olarak söylüyorum."]],
});

// =====================================================================
// 19 Otomobil yerine metro
// =====================================================================
s = yeni("ICERIK", "Sonuç");
baslik(s, "Otomobil yerine metro");
const oto = [
  ["19–22 dk", C.accent1, "Darıca Sahil'den OSB'ye uçtan uca metro süresi; trafikten bağımsız."],
  ["10 kişiden 9'u", C.accent2, "metroya yürüyerek ya da tek ve sık bir otobüsle bağlanabiliyor (%87)."],
  ["356 bin kişi", C.accent2, "bir raylı sistem istasyonuna 15 dakikada yürüyebilecek (bugün 86 bin)."],
];
const ow = (IW - 2 * 0.3) / 3;
oto.forEach(([b, renk, a], i) => {
  const x = M + i * (ow + 0.3);
  kart(s, x, 1.3, ow, 2.3, "Olgu " + (i + 1));
  tb(s, b, { x: x + 0.3, y: 1.5, w: ow - 0.6, h: 0.65, fontSize: 30, bold: true, color: renk, valign: "bottom" });
  tb(s, a, { x: x + 0.3, y: 2.25, w: ow - 0.6, h: 1.25, fontSize: 14, color: C.text2 });
});
tb(s, "Yıllık CO₂ azaltımı (ton)", { x: M, y: 3.9, w: 6, h: 0.35, fontSize: 15, bold: true, color: C.text1 });
tablo(s, [
  ["Değişiklik", "t CO₂ / yıl", "Dayanak"],
  ["Paralel otobüs hatları koridorda kalkarsa", "400–514", "tarifeden hesaplandı"],
  ["+ uzun ortak kesimlerin yarısı kısalırsa", "1.589–2.043", "tarifeden hesaplandı"],
  ["Günde 10–20 bin otomobil yolculuğu metroya geçerse", "2.125–8.500", "varsayım (\"eğer\")"],
], { y: 4.3, w: IW, colW: [6.2, 2.4, 3.53], sag: [1], boyut: 15, rowH: 0.55 });
dipnot(s, "Otomobilden metroya geçiş verisi yok; son satır bir tahmin değil, açık varsayımlı bir senaryo. Kaynak: sql/13_co2_senaryo.sql; DEFRA 2025, VCA 2024.");
notlar(s, {
  sure: "1 dk",
  soyle: "Metroyu otomobile tercih edilir kılan iki şey var: trafikten bağımsız, tahmin edilebilir bir süre ve istasyona kolay ulaşım. Uçtan uca 19–22 dakika; ve bu projenin gösterdiği gibi, 10 kişiden 9'u metroya yürüyerek ya da tek bir sık otobüsle bağlanabiliyor. Çevresel kazancı iki parçada hesapladım. Otobüs ağını düzenlemenin etkisini tarifeden hesaplayabildim: yılda 400 ile 2.000 ton CO₂. Otomobilden metroya geçişin ise verisi yok; günde 10–20 bin otomobil yolculuğu geçerse yılda 2.000 ile 8.500 ton. İklim açısından asıl kazanç, metronun yolcuyu otomobilden alıp alamamasına bağlı; bunun için de istasyona ulaşım kolay olmalı.",
  kaynak: ["19–22 dk: basın (uçtan uca, Darıca Sahil–OSB).", "%87 = yürüme %38,5 + sık otobüs %48,9 (analiz.yapi_metro_baglanti).", "CO₂ A (sql/13): koridorda hafta içi paralel hatlarda 1.820, uzun ortak kesimli hatlarda 10.832 otobüs-km/gün; dizel 2,51 kg/L (VCA 2024); 35–45 L/100 km; × 250 gün.", "CO₂ B: N = 10–20 bin otomobil yolculuğu/gün (günlük kapasite 330 binin %3–6'sı), 5–10 km, 0,17 kg/km (DEFRA/EST 2025), × 250 gün.", "Metronun kendi emisyonu marjinal yaklaşımla ≈ 0 kabul edildi (metro zaten çalışacak)."],
  soru: [["İnsanlar gerçekten arabayı bırakır mı?", "Bunu ölçemedim; talep ve tercih verisi yok. Gösterebildiğim, metroyu kullanabilmenin önündeki erişim engelinin büyük ölçüde küçük olduğu ve nerede büyük olduğu."], ["Otomobilde süre karşılaştırması?", "Yapmadım; trafik verisi (saatlik hız) açık değil. Tahminle bir sayı vermek yerine bıraktım."]],
});

// =====================================================================
// 20 WebGIS
// =====================================================================
s = yeni("ICERIK", "Sonuç");
baslik(s, "Web haritası (WebGIS)");
const gw = 8.2, gh = gw * 900 / 1600;
s.addImage({ path: path.join(GORSEL, "webgis_k4.png"), x: M, y: 1.25, w: gw, h: gh, altText: "WebGIS: Darıca Sahil senaryosu, mahalle süre kazancı ve durum kartı 45 → 30 dk", objectName: "WebGIS ekran görüntüsü" });
s.addShape(pres.shapes.RECTANGLE, { x: M, y: 1.25, w: gw, h: gh, fill: { type: "none" }, line: { color: HEX.accent4, width: 1 } });
const wx = M + gw + 0.35, ww = W - M - wx;
[["Gösterge seç", "yürüme süresi, zayıf bağlantı, etki endeksi ve 8 senaryo"],
 ["Bugün / metroyla", "senaryolarda iki durum arasında oynatılabilir geçiş"],
 ["Noktayı sorgula", "haritada bir yere tıklayınca en yakın istasyona yürüme süresi ve oradaki binaların otobüsle metroya bağlantısı"],
].forEach(([b, a], i) => {
  const y = 1.3 + i * 1.45;
  halka(s, wx, y + 0.05, 0.26);
  tb(s, b, { x: wx + 0.42, y, w: ww - 0.42, h: 0.38, fontSize: 16, bold: true, color: C.text1 });
  tb(s, a, { x: wx + 0.42, y: y + 0.4, w: ww - 0.42, h: 1.0, fontSize: 13, color: C.text2 });
});
tb(s, "Sunucu gerektirmiyor: tarayıcıda açılan tek bir klasör (Leaflet).", { x: M, y: 6.05, w: gw, h: 0.4, fontSize: 14, color: C.text2 });
dipnot(s, "Canlı: mavimakumba.github.io/gebze-darica-metro-webgis · çevrimdışı: webgis/index.html. Altlık © OpenStreetMap katkıcıları; veri: TÜİK, e-komobil, bu proje.");
notlar(s, {
  sure: "1,5 dk (canlı gösterim)",
  soyle: "Bütün sonuçları bir web haritasında topladım. Burada canlı göstereyim: göstergeyi seçiyorum, örneğin Darıca Sahil senaryosu; 'bugün' ile 'metroyla' arasında geçişi oynatabiliyorum. Ve en önemlisi: 'Haritada nokta seç' ile kendi sokağıma tıklıyorum; en yakın istasyona kaç dakika yürüdüğümü ve otobüsle bağlantımı gösteriyor.",
  kaynak: ["webgis/ (Leaflet 1.9, sunucusuz); veri webgis/veri/*.js (sql/14, sql/15 100 m ızgara).", "Ekran görüntüsü: Darıca Sahil (pazar) senaryosu, süre kazancı görünümü."],
  soru: [["Yayında mı?", "Evet, GitHub Pages'te: mavimakumba.github.io/gebze-darica-metro-webgis. Sunucu gerektirmez; klasör internetsiz de açılır."], ["Neden ızgara?", "Nokta sorgusunun tarayıcıda hızlı olması için yürüme süreleri 100 m'lik ızgarada önceden hesaplandı."]],
});

// =====================================================================
// 21 Sonuç ve öneriler
// =====================================================================
s = yeni("ICERIK", "Sonuç");
baslik(s, "Sonuç ve öneriler");
const oneri = [
  ["Darıca'nın kuzeyi ve batısı için besleyici hatlar", "Piri Reis–Cami–Bayramoğlu → Darıca Sahil; Sırasöğütler–Osmangazi → Gebze Gar (≈9 bin kişi)."],
  ["Gebze'de iki kısa besleyici", "Barış → Stadyum (6.827 kişi); Hürriyet–Köşklü Çeşme → Fatih DH (4.401 kişi)."],
  ["Otobüs ağını metroya göre yeniden düzenle", "6 paralel hatta sefer azalt; 23 uzun hattı istasyonda aktarmaya bağla, açığa çıkan otobüsleri besleyicilere ver."],
  ["Servisleri istasyonlara bağla", "Yenikent ve OSB istasyonlarından servis kalkışı (SKUP Tedbir 10.2.1)."],
  ["İstasyon çevresinde yaya bağlantıları", "Sık hattın 400 m yakında olduğu 7 kümede sorun yürüyüş yolu ve durak yeri."],
];
oneri.forEach(([b, a], i) => {
  const y = 1.3 + i * 1.08;
  numara(s, M, y + 0.02, i + 1, C.accent1, 0.42);
  tb(s, b, { x: M + 0.65, y, w: IW - 0.65, h: 0.42, fontSize: 18, bold: true, color: C.text1, valign: "middle" });
  tb(s, a, { x: M + 0.65, y: y + 0.44, w: IW - 0.65, h: 0.55, fontSize: 14, color: C.text2 });
});
dipnot(s, "Metro, raylı sisteme yürüyebilen nüfusu dört katına çıkarıyor; geri kalan %56'nın metroyu kullanabilmesi otobüs bağlantısına bağlı.");
notlar(s, {
  sure: "1 dk",
  soyle: "Özetle: metro, raylı sisteme yürüyebilen nüfusu dört katına çıkarıyor. Ama nüfusun yarıdan fazlası metroya otobüsle bağlanacak; bu yüzden metronun başarısı otobüs ağının ona göre yeniden düzenlenmesine bağlı. Beş somut önerim var: Darıca'nın kuzeyi ve batısı için besleyiciler, Gebze'de iki kısa besleyici, paralel ve uzun hatların düzenlenmesi, servislerin istasyonlara bağlanması ve istasyon çevresinde yaya bağlantıları.",
  kaynak: ["Öneri 1: küme 3 (5.375) + küme 8 (3.564) = 8.939 kişi.", "Öneri 2: küme 1, küme 5.", "Öneri 3: analiz.hat_metro.", "Öneri 5: yaya bağlantısı/durak yeri türündeki 7 küme, 11.989 kişi."],
});

// =====================================================================
// 22 Sınırlılıklar ve sonraki adımlar
// =====================================================================
s = yeni("ICERIK", "Sonuç");
baslik(s, "Sınırlılıklar ve sonraki adımlar");
const sinir = [
  "Talep yok: kaç kişinin metroyu kullanacağı değil, kimin kullanabileceği ölçüldü.",
  "Bina katı bilinmiyor: nüfus taban alanıyla dağıtıldı; bina sayısı uydu kaynaklı bir tahmin.",
  "Tek otobüs hızı (16 km/sa): saat dilimine göre trafik farkı yok.",
  "Metro sefer aralığı açıklanmadı: 5 ve 10 dk iki uç olarak denendi.",
  "İstasyon girişleri belli değil: 0–200 m yarıçapla duyarlılık testi yapıldı.",
  "Otobüs–otobüs aktarması hesaba katılmadı.",
];
const sonraki = [
  "Kocaeli Kart verisiyle gerçek yolculuklar ve talep.",
  "Bina yüksekliği verisiyle kat alanına göre dağıtım.",
  "Açılıştan sonra tarifelerle aynı analizin tekrarı (önce–sonra).",
  "SGK istihdam ve servis güzergâhlarıyla OSB analizi.",
  "Aynı işlem zincirinin başka raylı hatlara uygulanması.",
];
[[M, "Sınırlılıklar", sinir, C.accent6], [M + IW / 2 + 0.2, "Sonraki adımlar", sonraki, C.accent2]].forEach(([x, b, liste, renk]) => {
  tb(s, b, { x, y: 1.3, w: IW / 2 - 0.2, h: 0.45, fontSize: 20, bold: true, color: renk });
  tb(s, liste.map((t, j) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: j < liste.length - 1 } })), { x, y: 1.9, w: IW / 2 - 0.3, h: 4.8, fontSize: 15, color: C.text1, paraSpaceAfter: 10 });
});
notlar(s, {
  sure: "1 dk",
  soyle: "Sınırlılıkları açıkça söylemek istiyorum. En önemlisi: talep verisi yok; bu çalışma kimin metroyu kullanabileceğini ölçüyor, kaç kişinin kullanacağını değil. Bina katları bilinmiyor; otobüs için tek ortalama hız kullandım; metro sefer aralığı henüz açıklanmadı. Bunların her biri için ya duyarlılık testi yaptım ya da iki uç değerle hesapladım. Sonraki adım olarak en değerlisi, metro açıldıktan sonra aynı analizi gerçek tarifelerle tekrarlamak.",
});

// =====================================================================
// 23 Teşekkür
// =====================================================================
s = yeni("ARA", "Sonuç");
s.addText("Teşekkürler", { placeholder: "title" });
s.addText("Sorular?\nWeb haritası: mavimakumba.github.io/gebze-darica-metro-webgis\nKod ve veri: sql/, scripts/", { placeholder: "body" });
tb(s, "Eren Kartal · B231210065 · Sakarya Üniversitesi", { x: M, y: 6.6, w: 8, h: 0.35, fontSize: 14, color: C.accent3 });
notlar(s, { soyle: "Dinlediğiniz için teşekkürler. Sorularınızı alabilirim; ayrıntılar için yedek slaytlar var." });

// =====================================================================
// YEDEK SLAYTLAR
// =====================================================================
// Y1 İstasyon girişi duyarlılığı
s = yeni("ICERIK", "Yedek");
baslik(s, "Yedek: istasyon girişi duyarlılığı");
s.addChart(pres.charts.BAR, [{ name: "15 dk koridor nüfusu", labels: ["0 m", "50 m", "100 m (ana)", "150 m", "200 m"], values: [297818, 304928, 313194, 317178, 320528] }], grafik({
  x: M, y: 1.3, w: 7.4, h: 4.8, barDir: "col", barGapWidthPct: 60, chartColors: [HEX.accent3, HEX.accent3, HEX.accent2, HEX.accent3, HEX.accent3],
  dataLabelFormatCode: "#,##0", dataLabelPosition: "outEnd", catAxisLabelFontSize: 14, valAxisMinVal: 0, valAxisMaxVal: 360000,
}));
tb(s, [
  { text: "Soru: ", options: { bold: true, color: C.text1 } },
  { text: "istasyon girişlerinin yeri bilinmiyor; giriş yarıçapı sonucu ne kadar değiştiriyor?", options: { color: C.text2, breakLine: true } },
  { text: "Yöntem: ", options: { bold: true, color: C.text1 } },
  { text: "istasyon noktasının R metre çevresindeki her yaya ağı düğümü olası bir giriş; R = 0–200 m.", options: { color: C.text2, breakLine: true } },
  { text: "Sonuç: ", options: { bold: true, color: C.text1 } },
  { text: "50–150 m arasında koridor nüfusu ±%2,5 değişiyor; ana senaryo 100 m.", options: { color: C.text2 } },
], { x: 8.4, y: 1.4, w: W - M - 8.4, h: 4.6, fontSize: 15, paraSpaceAfter: 10 });
dipnot(s, "Kaynak: analiz.giris_duyarlilik (scripts/08_giris_duyarlilik.bat, sql/05b).");
notlar(s, { soyle: "İstasyon girişlerinin yeri henüz belli olmadığı için, istasyon noktasının çevresinde 0 ile 200 metre arasında farklı giriş yarıçapları denedim. 15 dakikalık koridor nüfusu 298 bin ile 321 bin arasında; 50–150 metre arasında yüzde 2,5'ten az değişiyor. Yani sonuç giriş varsayımına çok duyarlı değil." });

// Y2 Kümeleme eşiği
s = yeni("ICERIK", "Yedek");
baslik(s, "Yedek: kümeleme eşiği (DBSCAN eps)");
tablo(s, [
  ["eps", "Küme (≥1.000 kişi)", "Kümelerdeki nüfus", "Yorum"],
  ["200 m", "21", "54.312", "küçük kümeler, bazı mahalleler bölünüyor"],
  ["300 m (ana)", "22", "63.958", "bir durağın ~5 dk yürüme alanı (375 m yol)"],
  ["400 m", "17", "71.145", "komşu kümeler birleşiyor"],
], { y: 1.4, w: IW, colW: [1.8, 2.6, 2.6, 5.13], sag: [1, 2], boyut: 16, rowH: 0.6 });
tb(s, "DBSCAN, birbirine eps mesafesinden yakın binaları aynı kümeye toplar. Öncelikli kümeler (Barış, Darıca batısı, Hürriyet) üç eşikte de çıkıyor; değişen, kümelerin sınırı ve sayısı.", { x: M, y: 4.3, w: IW, h: 1.2, fontSize: 15, color: C.text2 });
dipnot(s, "Kaynak: sql/09_besleyici.sql; ADIM_GUNLUGU.md, Aşama 4.5.");
notlar(s, { soyle: "Zayıf bağlantılı binaları DBSCAN ile kümeledim; eşik 300 metre. 200 ve 400 metre de denendi: küme sayısı 17 ile 22 arasında değişiyor, ama öncelikli kümeler her üç eşikte de çıkıyor." });

// Y3 Senaryo varyantları
s = yeni("ICERIK", "Yedek");
baslik(s, "Yedek: senaryo sonuçları, iki uç");
tablo(s, [
  ["Senaryo", "Bugün (dk)", "Metroyla (dk)", "45 dk'da varabilen: bugün → metroyla"],
  ["Darıca Sahil (pazar)", "45–76", "26–36", "85–183 bin → 524–658 bin"],
  ["Farabi DH (mesai)", "33–49", "22–30", "343–466 bin → 588–709 bin"],
  ["Gebze Gar", "27–39", "20–28", "493–584 bin → 629–721 bin"],
  ["Gebze merkez (sabah)", "27–35", "21–29", "541–664 bin → 664–732 bin"],
  ["Stadyum (cumartesi akşam)", "28–44", "21–31", "349–557 bin → 621–724 bin"],
  ["Fatih DH", "23–30", "20–28", "634–713 bin → 668–737 bin"],
  ["OSB işe giriş*", "69–84", "26–34", "52 bin → 530–669 bin"],
], { y: 1.3, w: IW, colW: [3.6, 1.8, 1.9, 4.83], sag: [1, 2], boyut: 14, rowH: 0.5 });
tb(s, "Bugün: tarifeye bakan yolcu ile rastgele gelen yolcu. Metroyla: iyimser (19 dk + 5 dk aralık) ile kötümser (22 dk + 10 dk). * OSB: yalnızca toplu taşımayla gidenler; çalışanların çoğu servisle gidiyor.", { x: M, y: 5.55, w: IW, h: 0.9, fontSize: 13, color: C.text2 });
dipnot(s, "Kaynak: analiz.senaryo_ozet (sql/11).");
notlar(s, { soyle: "Belirsiz parametreleri tek bir değerle değil, iki uçla hesapladım: bekleme için tarifeye bakan ve rastgele gelen yolcu; metro için iyimser ve kötümser süre ve sefer aralığı. Sunumda hep temkinli ucu kullandım." });

// Y4 Moovit kalibrasyonu ve veri düzeltmeleri
s = yeni("ICERIK", "Yedek");
baslik(s, "Yedek: otobüs hızı kalibrasyonu ve veri düzeltmeleri");
tb(s, "Otobüs hızı (Moovit)", { x: M, y: 1.3, w: 5.8, h: 0.4, fontSize: 18, bold: true, color: C.text1 });
tb(s, [
  { text: "14 hat-yön: Moovit'teki durak sayısı bizim e-komobil verimizle tutanlar kullanıldı.", options: { bullet: { indent: 14 }, breakLine: true } },
  { text: "Ortalama hız 15,3–16,9 km/sa; modelde 16 km/sa.", options: { bullet: { indent: 14 }, breakLine: true } },
  { text: "Durak sayısı tutmayan 26 değer kalibrasyona girmedi (medyan 16,6 km/sa, tutarlı).", options: { bullet: { indent: 14 }, breakLine: true } },
  { text: "Moovit süreleri tarife tahmini olabilir: hatlar arası hız aralığı çok dar.", options: { bullet: { indent: 14 } } },
], { x: M, y: 1.8, w: 5.8, h: 4.2, fontSize: 14, color: C.text2, paraSpaceAfter: 8 });
tb(s, "e-komobil veri hataları", { x: 7.0, y: 1.3, w: W - M - 7.0, h: 0.4, fontSize: 18, bold: true, color: C.text1 });
tb(s, [
  { text: "504 hattı: bir durak komşularından 8,6 km uzakta görünüyor; konum düzeltildi.", options: { bullet: { indent: 14 }, breakLine: true } },
  { text: "421 ve 423 hatlarında 3 durak yanlış sırada listelenmiş; dizilimden çıkarıldı.", options: { bullet: { indent: 14 }, breakLine: true } },
  { text: "Ham veri değiştirilmedi; her düzeltme gerekçesiyle CSV dosyasında.", options: { bullet: { indent: 14 } } },
], { x: 7.0, y: 1.8, w: W - M - 7.0, h: 4.2, fontSize: 14, color: C.text2, paraSpaceAfter: 8 });
dipnot(s, "Kaynak: veri/elle/moovit_kalibrasyon.csv; veri/duzeltme/durak_konum_duzeltme.csv, hat_durak_dislama.csv.");
notlar(s, { soyle: "Otobüs hızını Moovit'teki hat sürelerinden kalibre ettim; yalnızca durak sayısı bizim verimizle tutan 14 hat-yönü kullandım. e-komobil verisinde birkaç hata buldum; ham veriyi değiştirmeden, gerekçeli düzeltme dosyalarıyla düzelttim." });

// Y5 18 yaş altı
s = yeni("ICERIK", "Yedek");
baslik(s, "Yedek: 18 yaş altı nüfusun erişimi");
s.addChart(pres.charts.BAR, [
  { name: "Toplam nüfus", labels: ["15 dk yürüme", "Sık otobüs"], values: [38.5, 48.9] },
  { name: "18 yaş altı", labels: ["15 dk yürüme", "Sık otobüs"], values: [36.4, 51.3] },
], grafik({
  x: M, y: 1.3, w: 7.2, h: 4.8, barDir: "col", barGrouping: "clustered", barGapWidthPct: 60, chartColors: [HEX.accent3, HEX.accent2],
  dataLabelFormatCode: "\"%\"0.0", dataLabelPosition: "outEnd", catAxisLabelFontSize: 15, showLegend: true, legendPos: "t", valAxisMinVal: 0, valAxisMaxVal: 60,
}));
tb(s, "18 yaş altı nüfus otomobil kullanamaz; toplu taşımaya bağımlıdır. Gençler istasyon çevresinde biraz daha az yaşıyor, ama sık otobüsle bağlantıları biraz daha iyi. Senaryo süre kazançları iki grupta neredeyse aynı (fark ≤0,5 dk).", { x: 8.2, y: 1.4, w: W - M - 8.2, h: 4.6, fontSize: 15, color: C.text2 });
dipnot(s, "Kaynak: TÜİK ADNKS 2025 mahalle yaş grupları; analiz.yapi_metro_baglanti ve analiz.senaryo_yapi, nufus_18_alti ağırlığıyla.");
notlar(s, { soyle: "Bir hakkaniyet kontrolü olarak 18 yaş altı nüfusa ayrıca baktım. Fark küçük: istasyona yürüyebilen pay gençlerde yüzde 36, toplamda yüzde 38,5; sık otobüs bağlantısı ise gençlerde biraz daha iyi." });

// Y6 Kaynakça
s = yeni("ICERIK", "Yedek");
baslik(s, "Kaynaklar");
const kaynak = [
  "Ulaştırma ve Altyapı Bakanlığı (2025). Gebze OSB–Darıca Sahil Metrosu proje bilgileri (15,4 km, 11 istasyon).",
  "Kocaeli Büyükşehir Belediyesi (2024). Kocaeli Sürdürülebilir Kentsel Ulaşım Planı (SKUP) Özet Raporu. Egis & Boğaziçi Proje.",
  "Çevre ve Şehircilik Bakanlığı (2018). Gebze Yavuzselim, Hürriyet, Ulus ve Mevlana Mahallelerine İlişkin 1/25.000 Nazım İmar Planı Değişikliği Plan Açıklama Raporu.",
  "TÜİK (2025). Adrese Dayalı Nüfus Kayıt Sistemi, mahalle nüfusları ve yaş grupları.",
  "OpenStreetMap katkıcıları (2026). © OpenStreetMap, ODbL. Geofabrik Türkiye özütü.",
  "Overture Maps Foundation (2026). Buildings ve Places, sürüm 2026-11-18.0 (Microsoft ML bina ayak izleri dahil).",
  "e-komobil, Kocaeli Büyükşehir Belediyesi (Aralık 2026). Hat, durak ve sefer saatleri (elle kaydedildi).",
  "Moovit (Aralık 2026). Hat yolculuk süreleri (kalibrasyon).",
  "DEFRA / EST (2025) otomobil emisyon katsayısı; VCA (2024) dizel CO₂ katsayısı; ETKB (2022) elektrik emisyon faktörü.",
  "Yazılım: PostgreSQL 17, PostGIS, pgRouting, GDAL, QGIS 4.2, Leaflet 1.9, Python.",
];
tb(s, kaynak.map((t, j) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: j < kaynak.length - 1 } })), { x: M, y: 1.3, w: IW, h: 5.5, fontSize: 13.5, color: C.text1, paraSpaceAfter: 6 });
notlar(s, { soyle: "Kullanılan veri kaynakları ve yazılımlar. Her veri setinin tarihi ve lisansı veritabanındaki meta.veri_envanteri tablosunda da kayıtlı." });
