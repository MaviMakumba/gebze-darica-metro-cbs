# Sunumu PowerPoint ile PNG'ye çevirir (görsel kontrol için): powershell -File goruntule.ps1 [-Dosya ad.pptx] [-Pdf]
# Kullanıcının açık PowerPoint penceresine dokunmaz: yalnız kendi açtığı sunumu kapatır, başka sunum açıksa uygulamayı kapatmaz.
param([string]$Dosya = "metro_gelirken.pptx", [switch]$Pdf)
$dir = $PSScriptRoot
$f = Join-Path $dir $Dosya
$out = Join-Path $dir "png"
New-Item -ItemType Directory -Force $out | Out-Null
Get-ChildItem $out -Filter *.png | Remove-Item -Force
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open($f, $true, $false, $false)
$i = 1
foreach ($sl in $p.Slides) { $sl.Export((Join-Path $out ("s{0:D2}.png" -f $i)), "PNG", 1600, 900); $i++ }
if ($Pdf) { $p.SaveAs((Join-Path $dir ([IO.Path]::ChangeExtension($Dosya, ".pdf"))), 32) }
$p.Close()
if ($app.Presentations.Count -eq 0) { $app.Quit() }
Write-Output "$($i - 1) slayt"
