"""Rapor grafikleri (statik PNG, 300 dpi) -> rapor/gorsel/g*.png

Çalıştırma (matplotlib QGIS'in Python'unda var):
    "C:\\Program Files\\QGIS 4.2.3\\bin\\python-qgis.bat" rapor/grafikler.py

Değerler veritabanından (cbs_metro) okunur; psql ve pgpass gerekir.
Renkler: mavi 1F5FBF / turuncu D9622B (dataviz validate_palette ile denetlendi),
gri yalnızca karşılaştırma bağlamı (değer etiketleriyle birlikte).
"""
import os
import subprocess

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

KOK = os.path.dirname(os.path.abspath(__file__))
CIKTI = os.path.join(KOK, "gorsel")
os.makedirs(CIKTI, exist_ok=True)

MAVI, TURUNCU, GRI = "#1F5FBF", "#D9622B", "#A3ABB5"
METIN, IKINCIL, IZGARA = "#1B2430", "#4A5568", "#E3E7EC"
plt.rcParams.update({
    "font.family": "Segoe UI", "font.size": 9, "text.color": METIN,
    "axes.edgecolor": IZGARA, "axes.labelcolor": IKINCIL,
    "xtick.color": IKINCIL, "ytick.color": METIN,
})
GENISLIK = 16 / 2.54  # 16 cm metin genişliği


def sorgu(sql):
    env = dict(os.environ, PGCLIENTENCODING="UTF8")
    out = subprocess.run(["psql", "-h", "localhost", "-U", "postgres", "-w", "-d", "cbs_metro",
                          "-At", "-F", "|", "-c", sql], capture_output=True, env=env, check=True)
    return [r.split("|") for r in out.stdout.decode("utf-8").strip().splitlines()]


def sayi(x):
    return f"{x:,.0f}".replace(",", ".")


def yuzde(x):
    return f"%{x:.1f}".replace(".", ",")


def sade(ax):
    for k in ("top", "right", "left"):
        ax.spines[k].set_visible(False)
    ax.tick_params(axis="y", length=0)
    ax.xaxis.grid(True, color=IZGARA, linewidth=0.6)
    ax.set_axisbelow(True)


def kaydet(fig, ad):
    fig.savefig(os.path.join(CIKTI, ad), dpi=300, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    print("  ", ad)


def g1_rayli():
    r = sorgu("select durum, nufus_15dk, pay from analiz.rayli_erisim_karsilastirma order by sira")
    etiket = {"bugün: Marmaray": "Bugün: Marmaray (5 istasyon)", "yalnız M1": "Yalnız M1 metro (11 istasyon)",
              "M1 + Marmaray": "Metro açılınca: M1 + Marmaray"}
    ad = [etiket.get(x[0], x[0]) for x in r]
    n = [float(x[1]) for x in r]
    p = [float(x[2]) for x in r]
    fig, ax = plt.subplots(figsize=(GENISLIK, 1.9))
    renk = [GRI, MAVI, MAVI]
    ax.barh(ad, n, height=0.55, color=renk)
    for i, (v, pp) in enumerate(zip(n, p)):
        ax.text(v + 5000, i, f"{sayi(v)} kişi  ({yuzde(pp)})", va="center", fontsize=9, color=METIN)
    ax.set_xlim(0, 450000)
    ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: sayi(v)))
    ax.set_xlabel("Raylı sistem istasyonuna 15 dk yürüme mesafesinde yaşayan nüfus")
    sade(ax)
    kaydet(fig, "g1_rayli_erisim.png")


def g2_daire():
    r = sorgu("""select i.sira, a.istasyon_adi, e.nufus, t.nufus
        from ulasim.metro_istasyon i
        join analiz.istasyon_aktarma a on a.istasyon_sira=i.sira
        join analiz.istasyon_etki e on e.istasyon_sira=i.sira and e.dakika=10
        join analiz.istasyon_etki_tampon t on t.istasyon_sira=i.sira and t.mesafe_m=800
        where i.sira < 11 order by i.sira desc""")
    kisa = {"Darıca Cumhuriyet Meydanı": "Darıca Cumhuriyet M.", "Farabi Devlet Hastanesi": "Farabi DH",
            "Fatih Devlet Hastanesi": "Fatih DH"}
    ad = [kisa.get(x[1], x[1]) for x in r]
    ag = [float(x[2]) for x in r]
    da = [float(x[3]) for x in r]
    fig, ax = plt.subplots(figsize=(GENISLIK, 4.3))
    y = range(len(ad))
    h = 0.36
    ax.barh([i + h / 2 + 0.01 for i in y], da, height=h, color=GRI, label="800 m kuş uçuşu daire")
    ax.barh([i - h / 2 - 0.01 for i in y], ag, height=h, color=MAVI, label="Yol ağında 10 dk yürüme alanı")
    for i in y:
        ax.text(da[i] + 700, i + h / 2, f"{da[i] / ag[i]:.2f} kat".replace(".", ","), va="center",
                fontsize=8, color=IKINCIL)
    ax.set_yticks(list(y), ad)
    ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: sayi(v)))
    ax.set_xlim(0, 56000)
    ax.set_xlabel("Nüfus (kişi)")
    ax.legend(loc="lower left", frameon=False, fontsize=8.5, ncol=2, bbox_to_anchor=(0, 1.0), borderaxespad=0.2)
    sade(ax)
    kaydet(fig, "g2_daire_ag.png")


def g3_baglanti():
    r = sorgu("select left(baglanti, 1), sum(nufus) from analiz.yapi_metro_baglanti group by 1")
    d = {x[0]: float(x[1]) for x in r}
    g3_ciz(d, [("1", "Yürüyerek (≤15 dk)", MAVI), ("2", "Sık otobüsle (≤15 dk aralık)", MAVI),
               ("3", "Orta sıklıkta otobüs (16–30 dk)", GRI), ("4", "Seyrek otobüs (>30 dk)", TURUNCU),
               ("5", "Durak var, hat metroya gitmiyor", TURUNCU), ("6", "5 dk içinde durak yok", TURUNCU)])


def g3_ciz(d, sira_etiket):
    top = sum(d.values())
    ad = [e for _, e, _ in sira_etiket][::-1]
    n = [d[k] for k, _, _ in sira_etiket][::-1]
    renk = [c for _, _, c in sira_etiket][::-1]
    fig, ax = plt.subplots(figsize=(GENISLIK, 2.7))
    ax.barh(ad, n, height=0.6, color=renk)
    for i, v in enumerate(n):
        ax.text(v + 4000, i, f"{yuzde(100 * v / top)}  ·  {sayi(v)} kişi", va="center", fontsize=8.5)
    ax.set_xlim(0, 520000)
    ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: sayi(v)))
    ax.set_xlabel("Nüfus (kişi); her bina için metroya en iyi bağlantı")
    sade(ax)
    kaydet(fig, "g3_baglanti_turu.png")


def g4_ilce():
    veri = [("Gebze → Darıca Sahil (pazar)", 18, 87), ("Darıca → Stadyum", 38, 89), ("Gebze → Farabi DH", 53, 91)]
    fig, ax = plt.subplots(figsize=(GENISLIK, 2.3))
    y = range(len(veri))[::-1]
    h = 0.36
    for i, (a, b, m) in zip(y, veri):
        ax.barh(i + h / 2 + 0.01, b, height=h, color=GRI, label="Bugün" if i == 2 else None)
        ax.barh(i - h / 2 - 0.01, m, height=h, color=MAVI, label="Metroyla" if i == 2 else None)
        ax.text(b + 1, i + h / 2, f"%{b}", va="center", fontsize=8.5)
        ax.text(m + 1, i - h / 2, f"%{m}", va="center", fontsize=8.5)
    ax.set_yticks(list(y), [v[0] for v in veri])
    ax.set_xlim(0, 105)
    ax.set_xlabel("Başlangıç ilçesinin nüfusundan 45 dk içinde varabilenlerin payı (%)")
    ax.legend(loc="lower left", frameon=False, fontsize=8.5, ncol=2, bbox_to_anchor=(0, 1.0), borderaxespad=0.2)
    sade(ax)
    kaydet(fig, "g4_ilceler_arasi.png")


if __name__ == "__main__":
    g1_rayli()
    g2_daire()
    g3_baglanti()
    g4_ilce()
