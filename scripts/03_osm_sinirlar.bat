@echo off
REM 03_osm_sinirlar.bat — Aşama 1.2
REM İdari sınırlar için kesim kutusu daha geniş tutulur: Gebze ilçesi kuzeyde ~41.0 enlemine
REM kadar uzandığından 01'deki kutuda yarım kalıyordu.
call "C:\Program Files\QGIS 4.2.3\bin\o4w_env.bat"
cd /d "%~dp0.."
set OSM_CONFIG_FILE=%~dp0osmconf_proje.ini
ogr2ogr -f PostgreSQL "PG:host=localhost port=5432 dbname=cbs_metro user=postgres" ^
  veri\ham\osm\turkey-latest.osm.pbf multipolygons -where "boundary='administrative'" ^
  -spat 29.15 40.65 29.85 41.15 -nln ham.osm_idari_sinir -lco GEOMETRY_NAME=geom -lco FID=gid -overwrite
