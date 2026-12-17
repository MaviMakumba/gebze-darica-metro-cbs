@echo off
REM 08_giris_duyarlilik.bat — Aşama 4.3 duyarlılık testi: istasyon giriş alanı yarıçapı
REM Giriş yerleri bilinmediği için istasyon merkezinin R metre içindeki her yaya düğümü olası giriş sayılır
REM (sql/05 madde 0). R = 0, 50, 100, 150, 200 m için erişim (sql/05) ve etki (sql/07) yeniden hesaplanır;
REM sonuçlar analiz.giris_duyarlilik tablosuna yazılır. Sonunda ana senaryo (R = 100 m) ve sql/08 yeniden kurulur.
REM Süre: yaklaşık 5 dk. Şifre: %%APPDATA%%\postgresql\pgpass.conf

cd /d "%~dp0.."
set PSQL="C:\Program Files\PostgreSQL\17\bin\psql.exe" -h localhost -U postgres -w -d cbs_metro -v ON_ERROR_STOP=1 -q
set PGCLIENTENCODING=UTF8

for %%R in (0 50 150 200 100) do (
  echo === giris yaricapi %%R m
  %PSQL% -v giris_yaricap=%%R -f sql\05_erisim_alani.sql > nul || exit /b 1
  %PSQL% -f sql\07_etki.sql > nul || exit /b 1
  %PSQL% -v giris_yaricap=%%R -f sql\05b_giris_duyarlilik_kaydet.sql || exit /b 1
)
REM Döngü 100 m ile bittiği için erişim ve etki tabloları ana senaryoda kalır; 4.5 bunlara dayanır.
%PSQL% -f sql\08_otobus_metro.sql > nul || exit /b 1
echo Tamam.
