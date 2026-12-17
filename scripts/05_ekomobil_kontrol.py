"""05_ekomobil_kontrol.py — Aşama 1.4 kontrol ve temizlik

Kaydedilmiş e-komobil sayfalarını (veri/ham/ekomobil/sayfalar/**) denetler:
  * her hat + yön için durak sayısı ve hafta içi sefer sayısını raporlar,
  * eksikleri listeler (durak listesi boş, saat tablosu yüklenmemiş, yönü hiç olmayan hat),
  * --temizle verilirse: tarayıcının oluşturduğu *_files klasörlerini ve aynı hat+yön için
    saatli (daha eksiksiz) bir kaydı bulunan saatsiz/eksik kayıtları siler.

Çalıştırma:
  python -I scripts/05_ekomobil_kontrol.py            (yalnızca rapor)
  python -I scripts/05_ekomobil_kontrol.py --temizle  (rapor + temizlik)
"""
import shutil
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import importlib

ayiklayici = importlib.import_module("04_ekomobil_ayikla")
SAYFALAR = ayiklayici.SAYFALAR


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    temizle = "--temizle" in sys.argv

    if temizle:
        for klasor in [p for p in SAYFALAR.rglob("*_files") if p.is_dir()]:
            shutil.rmtree(klasor)
            print(f"silindi (tarayıcı klasörü): {klasor.relative_to(SAYFALAR)}")

    kayitlar = defaultdict(list)  # (hat, yon) -> [(dosya, durak_sayisi, hafta_ici_sefer)]
    for d in sorted(p for p in SAYFALAR.rglob("*.htm*") if "_files" not in str(p.parent)):
        hat, yon, _ad, duraklar, saatler = ayiklayici.ayikla(d)
        hi = sum(1 for s in saatler if s[0] == "hafta_ici")
        kayitlar[(hat, yon)].append((d, len(duraklar), hi))

    if temizle:
        for anahtar, liste in kayitlar.items():
            # en iyi kayıt: önce saati olan, sonra en çok durağı olan
            en_iyi = max(liste, key=lambda k: (k[2] > 0, k[1], k[2]))
            if en_iyi[1] == 0:
                continue
            kalan = []
            for k in liste:
                gereksiz = k is not en_iyi and k[1] <= en_iyi[1] and k[2] <= en_iyi[2]
                if gereksiz:
                    k[0].unlink()
                    print(f"silindi (daha eksiksiz kaydı var): {k[0].relative_to(SAYFALAR)}")
                else:
                    kalan.append(k)
            kayitlar[anahtar] = kalan

    print("\nhat | yön | durak | hafta içi sefer | durum")
    hatlar = sorted({h for h, _ in kayitlar})
    eksik = 0
    for hat in hatlar:
        for yon in (0, 1):
            liste = kayitlar.get((hat, yon), [])
            durak = max((k[1] for k in liste), default=0)
            sefer = max((k[2] for k in liste), default=0)
            if not liste:
                durum = "EKSİK: bu yön hiç kaydedilmemiş"
            elif durak == 0:
                durum = "EKSİK: durak listesi yüklenmeden kaydedilmiş"
            elif sefer == 0:
                durum = "EKSİK: saat tablosu yüklenmeden kaydedilmiş"
            else:
                durum = "tamam"
            eksik += durum != "tamam"
            print(f"{hat} | {yon} | {durak} | {sefer} | {durum}")
    print(f"\n{len(hatlar)} hat, {eksik} eksik hat-yön.")


if __name__ == "__main__":
    main()
