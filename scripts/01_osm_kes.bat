@echo off
REM 01_osm_kes.bat — Aşama 1.1
REM Türkiye OSM dosyasından Darıca–Gebze çalışma alanını keser, GeoPackage'a yazar.
REM Çalışma alanı kutusu (WGS84): boylam 29.28–29.62, enlem 40.73–40.95
REM   (Darıca + Gebze ilçeleri, Dilovası sınırına kadar; metro hattının tamamını kapsar)

call "C:\Program Files\QGIS 4.2.3\bin\o4w_env.bat"
cd /d "%~dp0.."

set OSM_CONFIG_FILE=%~dp0osmconf_proje.ini
ogr2ogr -f GPKG veri\islenmis\osm_darica_gebze.gpkg veri\ham\osm\turkey-latest.osm.pbf ^
  -spat 29.28 40.73 29.62 40.95 -overwrite -progress
