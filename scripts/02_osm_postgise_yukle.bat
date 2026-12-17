@echo off
REM 02_osm_postgise_yukle.bat — Aşama 1.1 / 2.2
REM Kesilmiş OSM GeoPackage'ını PostGIS'te "ham" şemasına yükler (WGS84, değiştirilmeden).
REM Şifre %APPDATA%\postgresql\pgpass.conf dosyasından okunur.

call "C:\Program Files\QGIS 4.2.3\bin\o4w_env.bat"
cd /d "%~dp0.."

set PG="PG:host=localhost port=5432 dbname=cbs_metro user=postgres"
for %%L in (points lines multilinestrings multipolygons other_relations) do (
  ogr2ogr -f PostgreSQL %PG% veri\islenmis\osm_darica_gebze.gpkg %%L ^
    -nln ham.osm_%%L -lco GEOMETRY_NAME=geom -lco FID=gid -overwrite
)
