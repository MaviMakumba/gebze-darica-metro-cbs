@echo off
REM 07_overture_bina.bat — Aşama 4.2 (yapılaşma verisi)
REM OSM binası yoğun mahallelerde çok eksik olduğu için Overture Maps bina katmanı
REM (OSM + Microsoft/Google makine öğrenmesi binaları) indirilip PostGIS'e "ham" olarak yüklenir.
REM Gerekli: pip install overturemaps   (indirme ~20 MB, ~20 sn)
REM Kutu (WGS84) = nufus.calisma_alani kapsamı: Darıca + Gebze + Çayırova
REM Sürüm sabitlendi: aynı komut her zaman aynı veriyi verir.

call "C:\Program Files\QGIS 4.2.3\bin\o4w_env.bat"
cd /d "%~dp0.."

set SURUM=2026-11-18.0
set DOSYA=veri\ham\overture\binalar_2026-11-18.parquet
if not exist %DOSYA% (
  overturemaps download --bbox=29.333,40.752,29.753,41.044 -f geoparquet -t building -r %SURUM% -o %DOSYA%
)

set PG="PG:host=localhost port=5432 dbname=cbs_metro user=postgres"
ogr2ogr -f PostgreSQL %PG% %DOSYA% -nln ham.overture_bina -lco GEOMETRY_NAME=geom -lco FID=gid ^
  -nlt PROMOTE_TO_MULTI -overwrite ^
  -select id,sources,subtype,class,height,num_floors,is_underground
