/* Gebze–Darıca metrosu WebGIS — veri: sql/14_webgis_geojson.sql (window.VERI). */
(function () {
  "use strict";
  const V = window.VERI;
  const tr = (x, b = 0) => Number(x).toLocaleString("tr-TR", { minimumFractionDigits: b, maximumFractionDigits: b });
  const bin = (x) => (x >= 1000 ? tr(x / 1000, 1) + " bin" : tr(x));

  // ---- Göstergeler: renkler paftalarla aynı (dataviz validatörüyle denetlendi) -------------------------
  const MAVI5 = ["#ebebeb", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"];
  const ENDEKS5 = ["#e3effc", "#b6d5f8", "#6aabf1", "#2370cd", "#0e3d7e"];
  const KIRMIZI5 = ["#ebebeb", "#ee9481", "#e0634d", "#b8322a", "#7f1d1d"];
  const IKON = {
    yurume: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4" r="2" fill="currentColor"/><path d="M10 22l2-7 3 3v6M9 12l1-4 4 1 3 3M10 8l-3 3v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    otobus: '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 11h16M7 21v-3M17 21v-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8" cy="15" r="1" fill="currentColor"/><circle cx="16" cy="15" r="1" fill="currentColor"/></svg>',
  };
  const ROZET = {
    yurume: { tur: "yurume", metin: IKON.yurume + "Yalnızca yürüme (otobüs hariç)" },
    otobus: { tur: "otobus", metin: IKON.otobus + "Otobüs → metro, tek aktarma" },
    karma: { tur: "karma", metin: IKON.yurume + IKON.otobus + "Yürüme + otobüs → metro" },
  };
  const gunAd = { hafta_ici: "hafta içi", cumartesi: "cumartesi", pazar: "pazar" };
  const saat = (s) => s.slice(0, 2);

  const GOSTERGE = {
    yurume: {
      ad: "Metroya yürüyebilen nüfus payı (15 dk)", rozet: "yurume", deger: (p) => p.yurume_pct, birim: (v) => "%" + tr(v, 1),
      siniflar: [[-1, 0.0001, "Erişim yok"], [0.0001, 25, "%25'ten az"], [25, 50, "%25 – 50"], [50, 75, "%50 – 75"], [75, 1e9, "%75 ve üzeri"]],
      renk: MAVI5,
      aciklama: "Mahalle nüfusunun, en yakın istasyona gerçek yol ağı üzerinden en çok 15 dakikada yürüyebilen payı. Otobüs hesaba girmez: metronun saf etki alanı.",
      ozet: "Çalışma alanında <b>313.194 kişi (%38,5)</b> 15 dakikada istasyona yürüyebiliyor.",
    },
    zayif: {
      ad: "Metroya bağlantısı zayıf nüfus payı", rozet: "otobus", deger: (p) => p.zayif_pct, birim: (v) => "%" + tr(v, 1),
      siniflar: [[-1, 5, "%5'ten az"], [5, 15, "%5 – 15"], [15, 30, "%15 – 30"], [30, 60, "%30 – 60"], [60, 1e9, "%60 ve üzeri"]],
      renk: KIRMIZI5,
      aciklama: "Metroya ne 15 dakikada yürüyebilen ne de en çok 30 dakika aralıklı bir otobüsle bağlanabilen nüfusun payı: seyrek hat, metroya gitmeyen hat ya da 5 dakika içinde durak yok.",
      ozet: "Toplamda nüfusun <b>%9,8'i</b> zayıf bağlı; <b>%87'si</b> metroya yürüyerek ya da sık otobüsle bağlanıyor.",
    },
    endeks: {
      ad: "Metro etki endeksi (0–100)", rozet: "karma", deger: (p) => p.endeks, birim: (v) => tr(v, 1),
      siniflar: [[-1, 20, "0 – 20 (en az)"], [20, 40, "20 – 40"], [40, 60, "40 – 60"], [60, 80, "60 – 80"], [80, 1e9, "80 – 100 (en çok)"]],
      renk: ENDEKS5,
      aciklama: "Üç göstergenin eşit ağırlıklı birleşimi: yürüme payı, 8 senaryonun ortalama süre kazancı ve zayıf bağlantı payının tersi. Sıralama ağırlığa duyarlı; mahalle kartında 66 ağırlıktaki en iyi ve en kötü sıra yazılı.",
      ozet: "Kırsal mahalleler her ağırlıkta en altta; Gebze merkez–Yenikent ve Darıca sahil mahalleleri çoğu ağırlıkta ilk 10'da.",
    },
  };
  const OSB_SIRA = 11;   // OSB hedefli senaryolar: servis notu (15.12 kararı)
  V.senaryo.forEach((s) => {
    GOSTERGE["k" + s.id] = {
      ad: s.ad, senaryo: s, rozet: "otobus", deger: (p) => p.kazanc[s.id], birim: (v) => tr(v, 1) + " dk",
      siniflar: [[-1e9, 2, "2 dk'dan az"], [2, 5, "2 – 5 dk"], [5, 10, "5 – 10 dk"], [10, 20, "10 – 20 dk"], [20, 1e9, "20 dk ve üzeri"]],
      renk: MAVI5,
      aciklama: `Bu yolculukta (${gunAd[s.gun] || s.gun} ${saat(s.bas)}–${saat(s.bit)}) metronun kapıdan kapıya süreyi mahalle ortalamasında kaç dakika kısalttığı. Bugün: yürüme ya da aktarmasız tek otobüs. Metroyla: yürüme ya da tek otobüs, ardından metro. Otobüs + otobüs aktarması hesapta yok. Temkinli: metro 22 dk, 10 dk aralık.`,
      ozet: `Nüfus ağırlıklı ortalama: bugün <b>${tr(s.bugun)} dk</b> → metroyla <b>${tr(s.metro)} dk</b>. Bugün aktarmasız gidemeyen ${bin(s.aktarmasiz_gidemeyen)} kişi ortalamaya katılmadı.`
        + (s.hedef === OSB_SIRA ? `<br><b>Not:</b> OSB'ye gidenlerin çoğu personel servisi ya da otomobil kullanıyor (Kocaeli SKUP). Bu süre, servisi olmayan ve toplu taşımayla giden biri için; asıl öneri servislerin metro istasyonlarına bağlanması.` : ""),
    };
  });

  // Senaryoda "Bugün" / "Metroyla" görünümü: kapıdan kapıya ortalama süre (koyu = uzun)
  const SURE_RENK = ["#f3a061", "#e87a2c", "#c9580c", "#953b06", "#5a2303"];
  const SURE_SINIF = [[-1, 15, "15 dk'dan kısa"], [15, 30, "15 – 30 dk"], [30, 45, "30 – 45 dk"], [45, 60, "45 – 60 dk"], [60, 1e9, "60 dk ve üzeri"]];
  const sureOnbellek = {};
  function sureGosterge(s, tur) {
    const k = s.id + tur;
    if (!sureOnbellek[k]) sureOnbellek[k] = {
      ad: s.ad, senaryo: s, tur, rozet: "otobus", bosEtiket: tur === "bugun" ? "Bugün aktarmasız gidilemiyor" : "Metroya da bağlanamıyor (yürüme ya da tek otobüsle)",
      deger: (p) => (p[tur] || {})[s.id], birim: (v) => (v == null ? (tur === "bugun" ? "bugün aktarmasız gidilemiyor" : "metroya bağlanamıyor") : tr(v) + " dk"),
      siniflar: SURE_SINIF, renk: SURE_RENK,
      aciklama: tur === "bugun"
        ? "Bugün: mahalleden hedefe kapıdan kapıya ortalama süre (yürüme ya da aktarmasız tek otobüs). Taralı mahallelerden bugün hedefe aktarmasız gidilemiyor."
        : "Metroyla: yürüme ya da tek otobüs, ardından metro; hangisi kısaysa. Mahallenin tüm nüfusunun ortalaması: bugün aktarmasız gidemeyenler de dahil. Temkinli: metro 22 dk, 10 dk aralık.",
      ozet: GOSTERGE["k" + s.id].ozet,
    };
    return sureOnbellek[k];
  }
  let gorunum = "kazanc";
  const G = () => { const g = GOSTERGE[aktif]; return g.senaryo && gorunum !== "kazanc" ? sureGosterge(g.senaryo, gorunum) : g; };

  // ---- Harita ---------------------------------------------------------------------------------------
  const harita = L.map("harita", { zoomSnap: 0.25, minZoom: 10, maxZoom: 17, attributionControl: true });
  harita.attributionControl.setPrefix(false);
  harita.attributionControl.addAttribution("© OpenStreetMap katkıcıları · TÜİK · e-komobil");
  [["kara", 200], ["mahalle", 400], ["ilce", 410], ["cizgi", 420], ["kume", 425], ["metro", 450], ["istasyon", 460], ["hedef", 465], ["etiket", 470]]
    .forEach(([ad, z]) => { harita.createPane(ad).style.zIndex = z; });
  harita.getPane("ilce").style.pointerEvents = "none";
  harita.getPane("etiket").style.pointerEvents = "none";

  const kara = L.geoJSON(V.ilce, { pane: "kara", interactive: false, style: { fillColor: "#f4f2ee", fillOpacity: 1, color: "#f4f2ee", weight: 0 } }).addTo(harita);
  // Sokak altlığı: Esri açık gri (anahtar gerektirmez; CARTO artık API anahtarı istiyor)
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/";
  const sokak = L.layerGroup([
    L.tileLayer(ESRI + "World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, pane: "kara", attribution: "Altlık © Esri, HERE, Garmin, OSM" }),
    L.tileLayer(ESRI + "World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, pane: "etiket" }),
  ]);

  let aktif = "yurume";
  let soluk = false;
  const sinifi = (g, v) => g.siniflar.findIndex(([a, b]) => v >= a && v < b);
  const renkBul = (g, v) => (v == null ? "url(#tarama)" : g.renk[Math.max(0, sinifi(g, v))]);

  const mahalle = L.geoJSON(V.mahalle, {
    pane: "mahalle",
    style: (f) => mahalleStil(f),
    onEachFeature: (f, l) => {
      l.bindTooltip(() => `<b>${f.properties.ad}</b> (${f.properties.ilce}) · ${G().birim(G().deger(f.properties))}`,
        { sticky: true, className: "ipucu", direction: "top", offset: [0, -8] });
      l.bindPopup(() => mahalleKart(f.properties), { maxWidth: 300 });
      l.on("mouseover", () => l.setStyle({ color: "#222", weight: 2.5 }));
      l.on("mouseout", () => mahalle.resetStyle(l));
    },
  }).addTo(harita);
  function mahalleStil(f) {
    const g = G();
    return { fillColor: renkBul(g, g.deger(f.properties)), fillOpacity: soluk ? 0.35 : 0.92, color: "#ffffff", weight: 0.8 };
  }

  L.geoJSON(V.ilce, { pane: "ilce", interactive: false, style: { fill: false, color: "#6e6e6e", weight: 1.6 } }).addTo(harita);
  const ilceMerkez = { "Darıca": [40.79, 29.375], "Gebze": [40.825, 29.505], "Çayırova": [40.835, 29.405] };
  Object.entries(ilceMerkez).forEach(([ad, ll]) =>
    L.tooltip({ permanent: true, direction: "center", className: "ilce-etiket", pane: "etiket" }).setLatLng(ll).setContent(ad.toLocaleUpperCase("tr-TR")).addTo(harita));

  const metroKatman = L.geoJSON(V.metro_hat, {
    pane: "metro", interactive: false,
    style: (f) => ({ color: "#2b2b2b", weight: 4.5, dashArray: f.properties.durum === "planlanan" ? "10 8" : null, lineCap: "round" }),
  }).addTo(harita);

  const istasyonlar = {};
  let hedefIsaret = null;
  L.geoJSON(V.istasyon, {
    pane: "istasyon",
    pointToLayer: (f, ll) => L.circleMarker(ll, { pane: "istasyon", radius: 6, fillColor: "#fff", fillOpacity: 1, color: "#2b2b2b", weight: 2.5 }),
    onEachFeature: (f, l) => {
      const p = f.properties;
      istasyonlar[p.sira] = l;
      l.bindTooltip(p.ad, { permanent: true, direction: "right", offset: [7, 0], className: "ist-etiket", pane: "etiket" });
      l.bindPopup(istasyonKart(p), { maxWidth: 300 });
      l.on("mouseover", () => semaVurgu(p.sira, true));
      l.on("mouseout", () => semaVurgu(p.sira, false));
    },
  }).addTo(harita);

  // İstasyon etiketleri uzak yakınlıkta kalabalık: 11.75 altında gizle
  function etiketGoster() {
    const g = harita.getZoom() >= 11.75;
    Object.values(istasyonlar).forEach((l) => { const t = l.getTooltip(); if (t) t.getElement() && (t.getElement().style.display = g ? "" : "none"); });
  }
  harita.on("zoomend", etiketGoster);

  // ---- Bindirme katmanları --------------------------------------------------------------------------
  const yurume = L.geoJSON(V.yurume, {
    pane: "cizgi", interactive: false,
    style: (f) => ({ fill: false, color: "#222", weight: f.properties.dakika === 5 ? 2.4 : 1.8,
      dashArray: { 5: null, 10: "6 4", 15: "2 4" }[f.properties.dakika] }),
  });
  const OTOBUS = { 1: ["#1757ac", 3.2], 2: ["#f47230", 2.6] };
  const otobus = L.geoJSON(V.otobus_hat, {
    pane: "cizgi",
    style: (f) => { const o = OTOBUS[f.properties.sinif]; return o ? { color: o[0], weight: o[1], opacity: 0.95 } : { color: "#b9b5ad", weight: 1.2, opacity: 0.9 }; },
    onEachFeature: (f, l) => {
      const p = f.properties;
      l.bindTooltip(`<b>${p.hat_kodu}</b> ${p.hat_adi || ""}`, { sticky: true, className: "ipucu" });
      l.bindPopup(`<div class="kart"><h3>Hat ${p.hat_kodu} (yön ${p.yon})</h3><p class="alt">${p.hat_adi || ""}</p><table>
        <tr><td>Sınıf</td><td>${p.sinif_ad.replace(/^\d\s*/, "")}</td></tr>
        <tr><td>Metro koridorunda (300 m)</td><td>%${tr(p.paralel_pct)}</td></tr>
        <tr><td>Aktarma yapılabilen istasyon</td><td>${p.istasyon_sayisi}</td></tr>
        <tr><td>Sabah 07–09 seferi</td><td>${p.sabah_sefer ?? "–"}</td></tr></table></div>`);
    },
  });
  const KUME = { "yeni besleyici güzergâh / durak": "#f47230", "mevcut hatların sıklığını artır": "#257de0", "yaya bağlantısı / durak yeri": "#00b894", "kırsal: çağrılı / dolmuş hizmet": "#5a5a5a" };
  const rotaBul = {};
  V.besleyici_rota.features.forEach((f) => { rotaBul[f.properties.kume_no] = f.properties; });
  const kume = L.layerGroup([
    L.geoJSON(V.besleyici_rota, { pane: "kume", interactive: false, style: (f) => ({ color: KUME[f.properties.oneri] || "#555", weight: 2.6, dashArray: "7 5" }) }),
    L.geoJSON(V.besleme_kume, {
      pane: "kume",
      style: (f) => { const r = KUME[f.properties.oneri] || "#555"; return { color: r, weight: 2, fillColor: r, fillOpacity: 0.3 }; },
      onEachFeature: (f, l) => {
        const p = f.properties, r = rotaBul[p.kume_no];
        l.bindTooltip(String(p.kume_no), { permanent: true, direction: "center", className: "kume-etiket" });
        l.bindPopup(`<div class="kart"><h3>Küme ${p.kume_no}</h3><p class="alt">${p.mahalleler}</p><table>
          <tr><td>Nüfus</td><td>${tr(p.nufus)}</td></tr><tr><td>Öneri</td><td>${p.oneri}</td></tr>
          ${r ? `<tr><td>En yakın istasyon</td><td>${r.istasyon_adi}</td></tr><tr><td>Güzergâh uzunluğu</td><td>${tr(r.uzunluk_km, 1)} km</td></tr>` : ""}
          </table></div>`);
      },
    }),
  ]);

  // ---- Kartlar ---------------------------------------------------------------------------------------
  function mahalleKart(p) {
    const satirlar = V.senaryo.map((s) =>
      `<tr class="${aktif === "k" + s.id ? "secili" : ""}"><td>${s.ad}</td><td>${tr(p.kazanc[s.id], 1)} dk</td></tr>`).join("");
    return `<div class="kart"><h3>${p.ad}</h3><p class="alt">${p.ilce} · ${tr(p.nufus)} kişi (2025)</p><table>
      <tr class="${aktif === "yurume" ? "secili" : ""}"><td>15 dk yürüme payı</td><td>%${tr(p.yurume_pct, 1)}</td></tr>
      <tr class="${aktif === "zayif" ? "secili" : ""}"><td>Zayıf bağlantı payı</td><td>%${tr(p.zayif_pct, 1)}</td></tr>
      <tr class="${aktif === "endeks" ? "secili" : ""}"><td>Etki endeksi (0–100)</td><td>${tr(p.endeks, 1)}</td></tr>
      <tr><td>Sıra (eşit ağırlık)</td><td>${p.sira} / 63</td></tr>
      <tr><td>66 ağırlıkta sıra aralığı</td><td>${p.en_iyi_sira}–${p.en_kotu_sira}</td></tr>
      <tr class="ara"><td>Süre kazancı (temkinli)</td><td></td></tr>${satirlar}</table></div>`;
  }
  function istasyonKart(p) {
    return `<div class="kart"><h3>${p.ad}</h3><p class="alt">${p.sira}. istasyon${p.aktarma ? " · aktarma: " + p.aktarma : ""}</p><table>
      <tr><td>10 dk yürüme nüfusu</td><td>${tr(p.nufus_10dk)}</td></tr>
      <tr><td>15 dk yürüme nüfusu</td><td>${tr(p.nufus_15dk)}</td></tr>
      <tr><td>15 dk içindeki işyeri / hizmet</td><td>${tr(p.isyeri_15dk)}</td></tr>
      <tr><td>Aktarma yapılabilen otobüs hattı</td><td>${p.hat_sayisi ?? "–"}</td></tr>
      <tr><td>Sabah saatlik otobüs seferi</td><td>${p.sabah_sefer_saat ?? "–"}</td></tr></table></div>`;
  }

  // ---- Panel -----------------------------------------------------------------------------------------
  const sec = document.getElementById("gosterge");
  sec.innerHTML = `<option value="yurume">${GOSTERGE.yurume.ad}</option><option value="zayif">${GOSTERGE.zayif.ad}</option>
    <option value="endeks">${GOSTERGE.endeks.ad}</option><optgroup label="Süre kazancı: senaryolar">${V.senaryo.map((s) => `<option value="k${s.id}">${s.ad}</option>`).join("")}</optgroup>`;
  sec.addEventListener("change", () => gostergeSec(sec.value));

  // Metro hat şeması
  const sema = document.getElementById("hat-semasi");
  const ist = V.istasyon.features.map((f) => f.properties).sort((a, b) => a.sira - b.sira);
  const enCok = Math.max(...ist.map((p) => p.nufus_15dk || 0));
  sema.innerHTML = ist.map((p) => `<li data-sira="${p.sira}"><button type="button">
      <span class="nokta"></span><span class="ad"><span>${p.ad}</span><span>${bin(p.nufus_15dk || 0)}</span></span>
      <span class="cubuk"><b style="width:${(100 * (p.nufus_15dk || 0) / enCok).toFixed(1)}%"></b></span></button></li>`).join("");
  sema.querySelectorAll("li").forEach((li) => {
    const s = +li.dataset.sira, b = li.querySelector("button");
    b.addEventListener("click", () => { harita.setView(istasyonlar[s].getLatLng(), 14.5); istasyonlar[s].openPopup(); });
    b.addEventListener("mouseenter", () => istasyonVurgu(s, true));
    b.addEventListener("mouseleave", () => istasyonVurgu(s, false));
  });
  function semaVurgu(s, acik) { const li = sema.querySelector(`li[data-sira="${s}"]`); if (li) li.classList.toggle("etkin", acik); }
  function istasyonVurgu(s, acik) { istasyonlar[s].setStyle(acik ? { radius: 9, weight: 3.5, color: "#1757ac" } : { radius: 6, weight: 2.5, color: "#2b2b2b" }); }

  // Sıralama listesi (tablo görünümü)
  let hepsi = false;
  const liste = document.getElementById("siralama");
  const tumunu = document.getElementById("tumunu");
  tumunu.addEventListener("click", () => { hepsi = !hepsi; tumunu.setAttribute("aria-expanded", hepsi); siralamaCiz(); });
  function siralamaCiz() {
    const g = G();
    const sv = (l) => { const v = g.deger(l.feature.properties); return v == null ? 1e9 : v; };
    const katmanlar = mahalle.getLayers().slice().sort((a, b) => sv(b) - sv(a));
    const goster = hepsi ? katmanlar : katmanlar.slice(0, 10);
    const bas = g.tur ? "En uzun süren " : aktif === "zayif" ? "En zayıf bağlı " : "En yüksek ";
    document.getElementById("sira-not").textContent = bas + (hepsi ? "63 mahalle" : "10 mahalle") + "; tıklayınca haritada açılır.";
    liste.innerHTML = "";
    goster.forEach((l) => {
      const p = l.feature.properties, li = document.createElement("li"), b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<span>${p.ad} <span class="ilce">${p.ilce}</span></span><span class="deger">${g.birim(g.deger(p))}</span>`;
      b.addEventListener("click", () => { harita.fitBounds(l.getBounds(), { maxZoom: 14.5, padding: [30, 30] }); l.openPopup(); });
      b.addEventListener("mouseenter", () => l.setStyle({ color: "#222", weight: 2.5 }));
      b.addEventListener("mouseleave", () => mahalle.resetStyle(l));
      li.appendChild(b); liste.appendChild(li);
    });
    tumunu.textContent = hepsi ? "İlk 10'u göster" : "Tüm 63 mahalleyi göster";
  }

  function gostergeSec(anahtar, yeniGorunum) {
    if (anahtar !== aktif) gorunum = "kazanc";
    if (yeniGorunum) gorunum = yeniGorunum;
    aktif = anahtar;
    sec.value = anahtar;
    adresYaz();
    const sen = GOSTERGE[anahtar].senaryo;
    document.getElementById("gorunum").hidden = !sen;
    document.getElementById("oynat").hidden = !sen;
    document.querySelectorAll("#gorunum button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === gorunum));
    const g = G(), r = ROZET[g.rozet];
    const rz = document.getElementById("rozet");
    rz.dataset.tur = r.tur; rz.innerHTML = r.metin;
    document.getElementById("aciklama").textContent = g.aciklama;
    document.getElementById("ozet").innerHTML = g.ozet;
    document.getElementById("lejant").innerHTML = g.siniflar.map((s, i) => `<div><i style="background:${g.renk[i]}"></i>${s[2]}</div>`).join("")
      + (g.bosEtiket ? `<div><i class="tarama"></i>${g.bosEtiket}</div>` : "");
    durumYaz();
    mahalle.setStyle(mahalleStil);
    // Senaryoda hedef istasyon: haritada turuncu yıldız, şemada "hedef"
    if (hedefIsaret) { harita.removeLayer(hedefIsaret); hedefIsaret = null; }
    sema.querySelectorAll("li").forEach((li) => li.classList.remove("hedef"));
    if (g.senaryo) {
      const s = g.senaryo.hedef;
      hedefIsaret = L.marker(istasyonlar[s].getLatLng(), {
        pane: "hedef", interactive: false, keyboard: false,
        icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15],
          html: '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z" fill="#f47230" stroke="#fff" stroke-width="1.5"/></svg>' }),
      }).addTo(harita);
      sema.querySelector(`li[data-sira="${s}"]`).classList.add("hedef");
    }
    siralamaCiz();
  }

  // Katman seçimleri
  function solukluk() {
    soluk = harita.hasLayer(otobus) || harita.hasLayer(kume);
    mahalle.setStyle(mahalleStil);
  }
  // Otobüs hatları ve kümeler aynı turuncuyu farklı anlamda kullanır: ikisi birlikte açılmaz.
  const KARSIT = { "k-otobus": "k-kume", "k-kume": "k-otobus" };
  [["k-yurume", yurume, "lj-yurume"], ["k-otobus", otobus, "lj-otobus"], ["k-kume", kume, "lj-kume"]].forEach(([id, katman, lj]) => {
    document.getElementById(id).addEventListener("change", (e) => {
      const karsit = KARSIT[id] && document.getElementById(KARSIT[id]);
      if (e.target.checked && karsit && karsit.checked) { karsit.checked = false; karsit.dispatchEvent(new Event("change")); }
      e.target.checked ? katman.addTo(harita) : harita.removeLayer(katman);
      document.getElementById(lj).hidden = !e.target.checked;
      solukluk();
      adresYaz();
    });
  });
  document.getElementById("k-altlik").addEventListener("change", (e) => {
    if (e.target.checked) { sokak.addTo(harita); harita.removeLayer(kara); } else { harita.removeLayer(sokak); kara.addTo(harita); }
  });

  // ---- Noktayı sorgula: 100 m ızgara (sql/15), ağ üzerinden yürüme süresi + binaların bağlantısı ----------
  const IZ = V.izgara, hucre = new Map();
  IZ.h.forEach((r) => hucre.set(r[0] + "," + r[1], r));
  const BAG = {
    1: ["#1757ac", "Yürüyerek (15 dk içinde)"], 2: ["#6aabf1", "Sık otobüs (en çok 15 dk aralık)"],
    3: ["#9a9a9a", "Orta sıklıkta otobüs (16–30 dk aralık)"], 4: ["#e8735f", "Seyrek otobüs (30 dk'dan seyrek)"],
    5: ["#e8735f", "Durak var ama hat metroya gitmiyor"], 6: ["#9e1b2b", "5 dk içinde otobüs durağı yok"],
  };
  const istAd = {}; ist.forEach((p) => { istAd[p.sira] = p.ad; });
  const sorguDugme = document.getElementById("sorgu-dugme"), sorguSonuc = document.getElementById("sorgu-sonuc");
  let sorguModu = false, sorguIsaret = null, vurguluIst = null;
  function sorguAc(acik) {
    sorguModu = acik;
    sorguDugme.setAttribute("aria-pressed", acik);
    sorguDugme.textContent = acik ? "Seçimi bitir" : "Haritada nokta seç";
    harita.getContainer().classList.toggle("harita-sorgu", acik);
    harita.closePopup();
    if (!acik && sorguIsaret) { harita.removeLayer(sorguIsaret); sorguIsaret = null; sorguSonuc.hidden = true; }
    if (!acik && vurguluIst) { istasyonVurgu(vurguluIst, false); vurguluIst = null; }
  }
  sorguDugme.addEventListener("click", () => sorguAc(!sorguModu));
  function sorgula(ll, mahalleAd) {
    const r = hucre.get(Math.floor(ll.lng / IZ.di) + "," + Math.floor(ll.lat / IZ.dj));
    if (sorguIsaret) harita.removeLayer(sorguIsaret);
    sorguIsaret = L.circleMarker(ll, { pane: "hedef", radius: 7, color: "#fff", weight: 2.5, fillColor: "#a63f06", fillOpacity: 1 }).addTo(harita);
    if (vurguluIst) istasyonVurgu(vurguluIst, false);
    let html = mahalleAd ? `<p><b>${mahalleAd}</b></p>` : "";
    if (!r) {
      vurguluIst = null;
      html += `<div class="buyuk">30 dk'dan uzak <small>yürüyerek</small></div>
        <p>Bu noktadan hiçbir istasyona yol ağı üzerinden 30 dakikada yürünemiyor ya da yakında yürünebilir yol yok.</p>`;
    } else {
      const [, , dk, s, bag, sefer] = r;
      vurguluIst = s; istasyonVurgu(s, true);
      html += `<div class="buyuk">${dk} dk <small>yürüyerek → ${istAd[s]}</small></div>
        <span class="etiket-esik ${dk <= 15 ? "icinde" : "disinda"}">${dk <= 15 ? "15 dakikalık etki alanının içinde" : "15 dakikalık etki alanının dışında"}</span>`;
      if (bag) {
        const b = BAG[bag];
        html += `<div class="bag"><i style="background:${b[0]}"></i><span>Bu 100 m'lik alandaki binaların en iyi bağlantısı: <b>${b[1]}</b>${sefer && bag > 1 && bag < 5 ? ` (sabah 07–09 arası ${sefer} sefer)` : ""}</span></div>`;
        if (bag === 1 && dk > 15) html += `<p class="not">Süre alanın ortasından ölçüldü; alandaki binaların bir kısmı 15 dakikanın içinde kalıyor.</p>`;
      } else {
        html += `<p class="not">Bu alanda konut binası yok; yalnızca yürüme süresi verildi.</p>`;
      }
    }
    html += `<p class="not">Yöntem: OSM yaya ağı, 1,25 m/sn, istasyon girişine 100 m yaklaşım; süre 100 m'lik alanın ortasından.</p>`;
    sorguSonuc.innerHTML = html; sorguSonuc.hidden = false;
  }
  harita.on("click", (e) => { if (sorguModu) sorgula(e.latlng, null); });
  mahalle.eachLayer((l) => l.on("click", (e) => {
    if (!sorguModu) return;
    L.DomEvent.stopPropagation(e); harita.closePopup(); sorgula(e.latlng, l.feature.properties.ad + " (" + l.feature.properties.ilce + ")");
  }));
  mahalle.on("popupopen", () => { if (sorguModu) harita.closePopup(); });

  // Adres çubuğu durumu (#g=k1&k=otobus,kume): sunumda doğrudan görünüme bağlantı vermek için
  const KATMAN = { yurume: "k-yurume", otobus: "k-otobus", kume: "k-kume", sokak: "k-altlik" };
  function adresYaz() {
    const k = Object.entries(KATMAN).filter(([, id]) => document.getElementById(id).checked).map(([a]) => a);
    history.replaceState(null, "", "#g=" + aktif + (GOSTERGE[aktif].senaryo && gorunum !== "kazanc" ? "&v=" + gorunum : "") + (k.length ? "&k=" + k.join(",") : ""));
  }
  function adresOku() {
    const q = new URLSearchParams(location.hash.slice(1));
    (q.get("k") || "").split(",").filter((a) => KATMAN[a]).forEach((a) => {
      const kutu = document.getElementById(KATMAN[a]); kutu.checked = true; kutu.dispatchEvent(new Event("change"));
    });
    if (["bugun", "metro"].includes(q.get("v"))) gorunumBaslangic = q.get("v");
    return GOSTERGE[q.get("g")] ? q.get("g") : "yurume";
  }

  // Görünüm düğmeleri ve oynatma
  document.querySelectorAll("#gorunum button").forEach((b) => b.addEventListener("click", () => gostergeSec(aktif, b.dataset.g)));
  const azHareket = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const oynat = document.getElementById("oynat");
  oynat.addEventListener("click", () => {
    oynat.disabled = true;
    gostergeSec(aktif, "bugun");
    setTimeout(() => { gostergeSec(aktif, "metro"); oynat.disabled = false; }, azHareket ? 0 : 1800);
  });

  // Durum kartı (harita sağ üst): göstergenin ana sayısı
  const DurumKart = L.Control.extend({ options: { position: "topright" },
    onAdd() { const d = L.DomUtil.create("div", "durum-kart"); d.setAttribute("aria-live", "polite"); L.DomEvent.disableClickPropagation(d); return d; } });
  const durumKart = new DurumKart().addTo(harita).getContainer();
  function durumYaz() {
    const g = GOSTERGE[aktif], s = g.senaryo;
    let ust, sayi, alt, tur = gorunum;
    if (!s) {
      tur = "";
    } else if (gorunum === "kazanc") { ust = s.ad; sayi = `${tr(s.bugun)} → ${tr(s.metro)} dk`; alt = s.hedef === OSB_SIRA ? "toplu taşımayla gidenler için; çoğunluk servisle gidiyor" : "nüfus ağırlıklı ortalama, bugün → metroyla"; }
    else if (gorunum === "bugun") { ust = s.ad; sayi = `${tr(s.bugun)} dk`; alt = "bugün, kapıdan kapıya ortalama"; }
    else { ust = s.ad; sayi = `${tr(s.metro)} dk`; alt = `metroyla; bugün gidebilenler için ${tr(s.bugun - s.metro)} dk daha kısa`; }
    if (!s) {
      const d = { yurume: ["Yalnızca yürüme", "313 bin kişi", "istasyona 15 dakikada yürüyebilir (%38,5)"],
        zayif: ["Otobüs → metro", "%9,8", "nüfus metroya zayıf bağlı; %87'si yürüyerek ya da sık otobüsle bağlanıyor"],
        endeks: ["Etki endeksi", "8 mahalle", "66 ağırlığın çoğunda ilk 10'da"] }[aktif];
      [ust, sayi, alt] = d;
    }
    durumKart.dataset.tur = tur;
    durumKart.innerHTML = `<div class="ust">${ust}</div><div class="sayi">${sayi}</div><div class="alt">${alt}</div>`;
  }

  // Tam ekran (sınıfta projektör için)
  if (document.documentElement.requestFullscreen) {
    const TamEkran = L.Control.extend({ options: { position: "topleft" }, onAdd() {
      const d = L.DomUtil.create("div", "leaflet-bar tam-ekran");
      d.innerHTML = '<a href="#" role="button" title="Tam ekran" aria-label="Tam ekran"><svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align:-3px" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="#333" stroke-width="2.4" stroke-linecap="round"/></svg></a>';
      d.firstChild.addEventListener("click", (e) => { e.preventDefault();
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); });
      return d; } });
    new TamEkran().addTo(harita);
  }

  // Açılış: hat belirir, istasyonlar Darıca Sahil'den OSB'ye sırayla halka dalgasıyla yanar
  function acilis() {
    if (azHareket) return;
    metroKatman.eachLayer((l) => { const p = l._path; p.style.opacity = 0; p.style.transition = "opacity 0.9s ease"; });
    ist.forEach((p) => { const l = istasyonlar[p.sira]; l._path.style.opacity = 0; const t = l.getTooltip().getElement(); if (t) t.style.opacity = 0; });
    requestAnimationFrame(() => metroKatman.eachLayer((l) => { l._path.style.opacity = 1; }));
    ist.forEach((p, i) => setTimeout(() => {
      const l = istasyonlar[p.sira], t = l.getTooltip().getElement();
      l._path.style.transition = "opacity .35s ease"; l._path.style.opacity = 1;
      if (t) { t.style.transition = "opacity .35s ease"; t.style.opacity = 1; }
      const d = L.marker(l.getLatLng(), { pane: "hedef", interactive: false, keyboard: false,
        icon: L.divIcon({ className: "", html: '<div class="dalga"></div>', iconSize: [28, 28], iconAnchor: [14, 14] }) }).addTo(harita);
      setTimeout(() => harita.removeLayer(d), 1200);
    }, 700 + i * 160));
  }

  // Başlangıç: metro koridoru
  const koridor = L.latLngBounds(Object.values(istasyonlar).map((l) => l.getLatLng())).pad(0.18);
  harita.fitBounds(koridor, { paddingTopRight: [240, 70] });   // sağ üstteki durum kartı OSB'yi örtmesin
  L.control.scale({ imperial: false, position: "bottomleft" }).addTo(harita);
  let gorunumBaslangic = null;
  const ilkGosterge = adresOku();
  gostergeSec(ilkGosterge, gorunumBaslangic);
  etiketGoster();
  acilis();
})();
