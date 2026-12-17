"""04_ekomobil_ayikla.py — Aşama 1.4

Kullanıcının e-komobil.com'da tarayıcıyla açıp "Web sayfası, Tamamı" olarak kaydettiği hat
sayfalarından (veri/ham/ekomobil/sayfalar/*.html) durak listesini ve hareket saatlerini çıkarır.
Siteye hiçbir istek atmaz; yalnızca yerel dosyaları okur.

Çıktılar (UTF-8, virgüllü):
  veri/ham/ekomobil/hat_duraklari.csv  -> hat_kodu, yon, sira, durak_adi, durak_id, enlem, boylam, hat_adi, kaynak_dosya
  veri/ham/ekomobil/hat_seferleri.csv  -> hat_kodu, yon, gun_tipi, sefer_no, kalkis_saati, not_renk, not_aciklama, kaynak_dosya

Çalıştırma:  python -I scripts/04_ekomobil_ayikla.py
"""
import csv
import html
import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parent.parent
SAYFALAR = KOK / "veri" / "ham" / "ekomobil" / "sayfalar"
CIKTI_DURAK = KOK / "veri" / "ham" / "ekomobil" / "hat_duraklari.csv"
# Sayfada hat adı alanı boş kaydedildiyse kullanılacak yedek adlar.
# 501: ilk kaydedilen 501 sayfasının başlığından (14.12.2026); dönüş adı ters sıra.
HAT_ADI_YEDEK = {
    ("501", 0): "BAYRAMOĞLU-DARICA-İSTASYON-FATİH D.H.-M.PAŞA CAMİ",
    ("501", 1): "M.PAŞA CAMİ-FATİH D.H.-İSTASYON-DARICA-BAYRAMOĞLU",
}
CIKTI_SEFER = KOK / "veri" / "ham" / "ekomobil" / "hat_seferleri.csv"


def gorunur_metin(ham_html: str) -> list[str]:
    """Script/style bloklarını atıp sayfadaki görünür metni satır satır döndürür."""
    govde = re.sub(r"<(script|style)\b.*?</\1>", "", ham_html, flags=re.S | re.I)
    metin = re.sub(r"<[^>]+>", "\n", govde)
    return [html.unescape(s).strip() for s in metin.split("\n") if s.strip()]


def ayikla(dosya: Path):
    ham = dosya.read_text(encoding="utf-8", errors="replace")
    satirlar = gorunur_metin(ham)
    tum = " | ".join(satirlar)

    m = re.search(r"Hat (\S+) - (Gidiş|Dönüş)\b", tum)
    if not m:
        raise ValueError(f"{dosya.name}: hat kodu/yön bulunamadı")
    hat_kodu, yon_adi = m.group(1), m.group(2)
    yon = 0 if yon_adi == "Gidiş" else 1
    # Hat adı: "Hat 501 - <AD>" kalıbının "Gidiş/Dönüş Yönü" olmayan ilk örneği
    m_gz = re.search(r"bu hat, \| ([^|]+?) \| güzergahında", tum)
    hat_adi = m_gz.group(1).strip() if m_gz else ""
    for m_ad in re.finditer(rf"Hat {re.escape(hat_kodu)} - ([^|]+?) \|", tum):
        aday = m_ad.group(1).strip()
        if not hat_adi and not re.match(r"(Gidiş|Dönüş)( Yönü)?$", aday):
            hat_adi = aday
            break

    # Durak listesi: her durak satırı <li class="modern-stop-item"> içinde; sıra numarası
    # <span class="stop-number"> ve gizli <input value="ID+AD+ENLEM+BOYLAM"> alanında duruyor.
    duraklar = []
    for li in re.finditer(r'<li class="modern-stop-item[^"]*".*?</li>', ham, flags=re.S):
        blok = li.group(0)
        no = re.search(r'class="stop-number">(\d+)<', blok)
        gizli = re.search(r'<input type="hidden" value="([^"]+)"', blok)
        if not (no and gizli):
            continue
        parca = html.unescape(gizli.group(1)).split("+")
        durak_id, enlem, boylam = parca[0], parca[-2], parca[-1]
        ad = "+".join(parca[1:-2])  # durak adında "+" geçerse bozulmasın
        duraklar.append((int(no.group(1)), ad.strip(), durak_id.strip(), float(enlem), float(boylam)))

    # Hareket saatleri tablosu (#panel4content): her satır <td scope="row">N</td> + 3 hücre
    # (Hafta içi, Cumartesi, Pazar). Hücrenin data-color değeri, sayfadaki
    # window.scheduleColorLegend sözlüğünde o seferin notunu (kısa sefer vb.) gösterir.
    saatler = []
    lejant = {}
    m_lej = re.search(r"scheduleColorLegend\s*=\s*(\{[^}]*\})", ham)
    if m_lej:
        lejant = {k.lower(): v for k, v in json.loads(m_lej.group(1)).items()}
    panel = ham.find('id="panel4content"')
    if panel >= 0:
        gunler = ("hafta_ici", "cumartesi", "pazar")
        for tr in re.finditer(r"<tr>\s*<td scope=\"row\"><strong>(\d+)</strong></td>(.*?)</tr>",
                              ham[panel:], flags=re.S):
            hucreler = re.findall(r"<td([^>]*)>(.*?)</td>", tr.group(2), flags=re.S)
            for gun, (nitelik, icerik) in zip(gunler, hucreler):
                m_renk = re.search(r'data-color="([0-9A-Fa-f]*)"', nitelik)
                renk = m_renk.group(1) if m_renk else ""
                m_saat = re.search(r"\b([01]\d|2[0-3]):([0-5]\d)\b", icerik)
                if m_saat:
                    saatler.append((gun, int(tr.group(1)), m_saat.group(0), renk.lower(), lejant.get(renk.lower(), "")))

    hat_adi = hat_adi or HAT_ADI_YEDEK.get((hat_kodu, yon), "")
    return hat_kodu, yon, hat_adi, duraklar, saatler


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    dosyalar = sorted(p for p in SAYFALAR.rglob("*.htm*") if "_files" not in p.parent.name)
    if not dosyalar:
        print(f"Kayıtlı sayfa yok: {SAYFALAR}")
        return
    durak_satirlari, sefer_satirlari = [], []
    for d in dosyalar:
        hat, yon, ad, duraklar, saatler = ayikla(d)
        sira_ok = [s for s, *_ in duraklar] == list(range(1, len(duraklar) + 1))
        print(f"{d.relative_to(SAYFALAR)}: hat {hat}, yön {yon}, {len(duraklar)} durak"
              f"{'' if sira_ok else ' (UYARI: sıra numaraları kesintili)'}, {len(saatler)} kalkış saati")
        durak_satirlari += [(hat, yon, s, a, i, la, lo, ad, d.name) for s, a, i, la, lo in duraklar]
        sefer_satirlari += [(hat, yon) + t + (d.name,) for t in saatler]

    # Aynı hat+yön iki kez kaydedildiyse (ör. bir de saatler açıkken) tekrarları at
    tekil = {}
    for r in durak_satirlari:
        tekil.setdefault(r[:3], r)
    durak_satirlari = sorted(tekil.values(), key=lambda r: (r[0], r[1], r[2]))
    sefer_satirlari = sorted({r[:4]: r for r in sefer_satirlari}.values(), key=lambda r: (r[0], r[1], r[2], r[3]))

    with CIKTI_DURAK.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["hat_kodu", "yon", "sira", "durak_adi", "durak_id", "enlem", "boylam", "hat_adi", "kaynak_dosya"])
        w.writerows(durak_satirlari)
    with CIKTI_SEFER.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["hat_kodu", "yon", "gun_tipi", "sefer_no", "kalkis_saati", "not_renk", "not_aciklama", "kaynak_dosya"])
        w.writerows(sefer_satirlari)
    print(f"-> {CIKTI_DURAK.name}: {len(durak_satirlari)} satır, {CIKTI_SEFER.name}: {len(sefer_satirlari)} satır")


if __name__ == "__main__":
    main()
