# Metro gelirken: Gebze–Darıca metrosu (M1) için erişim ve otobüs bağlantısı analizi

**Gebze OSB–Darıca Sahil metrosu henüz açılmadı. Açıldığında kim istasyona yürüyebilecek, kim otobüse muhtaç kalacak ve yolculuklar ne kadar kısalacak?**
Bu depo, bu soruları Darıca, Gebze ve Çayırova için bina düzeyinde yanıtlayan bir Coğrafi Bilgi Sistemleri (CBS) dönem projesidir.

🗺️ **Canlı web haritası:** https://mavimakumba.github.io/gebze-darica-metro-webgis/
📄 **Rapor:** [`rapor/metro_gelirken_rapor.pdf`](rapor/metro_gelirken_rapor.pdf) · **Sunum:** [`sunum/metro_gelirken.pdf`](sunum/metro_gelirken.pdf)

![WebGIS: Darıca Sahil senaryosu, mahalle bazında süre kazancı](sunum/gorsel/webgis_k4.png)

---

## Başlıca bulgular

| | |
|---|---|
| **86 bin → 356 bin** | Bir raylı sistem istasyonuna 15 dakikada yürüyebilen nüfus. Bugün yalnızca kıyıdaki Marmaray var (%10,5). M1 istasyonlarının 15 dakikalık yürüme alanında tek başına **313.194 kişi (%38,5)** yaşıyor. |
| **800 m daire yöntemi yanıltıyor** | Klasik 800 m'lik daire, yol ağında gerçekten 10 dakikada yürünebilen alana göre istasyona bağlı olarak **1,2–2,1 kat** fazla nüfus sayıyor. |
| **%87** | Nüfusun %87'si metroya yürüyerek ya da tek ve sık bir otobüsle bağlanabiliyor; **79.498 kişinin** bağlantısı zayıf. |
| **6 paralel + 23 uzun ortak hat** | 6 otobüs hattı (416, 417, 418, 419, 422, 507) metroyla aynı güzergâhı izliyor. 23 hattın ise uzun bir kesimi metroyla ortak. |
| **22 öneri kümesi** | Bağlantısı zayıf **63.958 kişi** 22 kümeye ayrıldı. Her küme için yeni besleyici hat, sefer artışı, yaya bağlantısı ya da çağrılı hizmet önerildi. |
| **45 → 30 dk** | Örnek: hafta sonu Darıca Sahil'e kapıdan kapıya ortalama süre, temkinli varsayımlarla. |

> OSB yolculukları manşette yer almıyor, çünkü Gebze OSB çalışanlarının çoğu personel servisi ya da otomobil kullanıyor (Kocaeli SKUP). Toplu taşıma süre kazancı bu grup için yanıltıcı olurdu. Bunun yerine servislerin metro istasyonlarına bağlanması öneriliyor (SKUP Tedbir 10.2.1).

## Yöntem

1. **Nüfusun binalara dağıtılması (dasimetrik yöntem):** TÜİK 2025 mahalle nüfusu (63 mahalle, 812.804 kişi), Overture bina verisinden seçilen yaklaşık 72.700 konut adayı binaya taban alanına göre dağıtıldı.
2. **Ağ üzerinde yürüme erişimi:** OpenStreetMap yaya ağı pgRouting ile yönlendirilebilir hale getirildi (1,25 m/sn). Her istasyon için 5, 10 ve 15 dakikalık yürüme alanları hesaplandı. Sonuçlar 400, 800 ve 1200 m'lik dairelerle karşılaştırıldı.
3. **Otobüs–metro bağlantısı:** e-komobil tarifelerinden 67 hat, 1.905 durak ve 12.737 sefer ayrıştırıldı. Her bina için 5 dakikada yürünebilen durak, metro istasyonuna giden hat ve sabah sefer sıklığı hesaplandı.
4. **Hat sınıflandırması:** Her otobüs hattı, metroyla örtüşmesine göre paralel, uzun ortak kesimli ya da diğer olarak sınıflandırıldı.
5. **Besleyici öneriler:** Zayıf bağlantılı binalar PostGIS `ST_ClusterDBSCAN` ile kümelendi (eps 300 m, 200–400 m duyarlılık testiyle). Her kümeye kural tabanlı bir öneri atandı.
6. **Senaryo süreleri:** 8 gerçek yolculuk senaryosu (hastane, Gebze Gar, stadyum, sahil…) için bugünkü ve metroyla süreler kapıdan kapıya hesaplandı. Otobüs hızı Moovit ile 16 km/sa olarak kalibre edildi.
7. **Etki endeksi ve CO₂:** Mahalle etki endeksi 66 farklı ağırlıkla denendi. Otobüs-km azalmasına dayalı CO₂ hesabı ise aralık olarak verildi.

**Duyarlılık ve kontroller:** İstasyon girişi yarıçapı için 0–200 m senaryoları denendi. Kümeleme eşiği ve endeks ağırlıkları değiştirilerek sınandı. Bina verisi saha sayımı ve plan raporlarıyla karşılaştırıldı. Sınırlılıklar raporun ilgili bölümünde ayrıca yazılı.

## Haritalar

| | |
|---|---|
| ![Yürüme erişimi](harita/02_yurume_erisim.png) | ![Metroya bağlantı türü](harita/05_metroya_baglanti.png) |
| ![Besleyici hat önerileri](harita/06_besleyici_oneri.png) | ![Senaryo süre kazancı](harita/07_senaryo_kazanc.png) |

Sekiz haritanın tamamı `harita/` klasöründe PNG ve PDF olarak bulunuyor.

## Araçlar

PostgreSQL 17 · PostGIS 3.7 · pgRouting 4.0 · QGIS 4.2 · GDAL/ogr2ogr · Python (PyQGIS, matplotlib) · Leaflet 1.9 · Node.js (pptxgenjs, docx)

## Depo yapısı

```
sql/        Analiz zinciri (00–16), PostGIS + pgRouting; koordinat sistemi TUREF/TM30 (EPSG:5254)
scripts/    Veri indirme/yükleme (.bat), e-komobil sayfa ayrıştırıcı, QGIS projesi ve harita üretimi
veri/       TÜİK tabloları, ayrıştırılmış otobüs verisi, elle düzeltmeler, Moovit kalibrasyonu
harita/     8 harita (PNG + PDF)
qgis/       QGIS projesi (cbs_metro.qgz)
webgis/     Sunucusuz Leaflet uygulaması (GitHub Pages'te yayında)
rapor/      Rapor üretici (olustur.js) + docx/pdf
sunum/      Sunum üretici (olustur.js, slaytlar_2.js) + pptx/pdf
```

## Yeniden üretim

Veritabanı şifresi hiçbir dosyada yer almaz; PostgreSQL'in `pgpass.conf` dosyasından okunur.

```
sql/00 → scripts/01, 02, 03 (.bat) → sql/01 → scripts/04 (.py) → sql/02 → sql/03 → sql/04 → sql/05
→ scripts/07 (.bat) → sql/06 → sql/07 → sql/08 → sql/09 → scripts/09 + sql/10 → sql/11 → sql/12 → sql/13
→ sql/14, sql/15 (WebGIS verisi) → sql/16
harita:  python-qgis.bat scripts/10_paftalar.py
rapor:   cd rapor && npm install && node olustur.js
sunum:   cd sunum && npm install && node olustur.js
```

Büyük ham veriler (OSM `.pbf`, Overture binaları) depoya konmadı; betikler bunları sabit sürümle yeniden indirir.
e-komobil sayfaları robots.txt kuralına uyularak tarayıcıyla elle kaydedildi. Sitenin kendisine ait bu sayfa kopyaları depoda yer almıyor; yalnızca onlardan ayrıştırılmış durak ve sefer tabloları var (`veri/ham/ekomobil/*.csv`).

## Veri kaynakları

- **OpenStreetMap** katkıcıları: yol ağı, sınırlar, metro hattı, tesisler (ODbL)
- **Overture Maps Foundation:** binalar ve yerler
- **TÜİK** Adrese Dayalı Nüfus Kayıt Sistemi 2025: mahalle nüfusu ve yaş grupları
- **e-komobil** (Kocaeli Büyükşehir Belediyesi): otobüs hatları, duraklar ve sefer saatleri
- **Kocaeli SKUP** Özet Raporu (2024), Ulaştırma ve Altyapı Bakanlığı M1 proje bilgileri, Moovit (hız kalibrasyonu)

---

**Eren Kartal** · Sakarya Üniversitesi · Coğrafi Bilgi Sistemleri dönem projesi, Aralık 2026
