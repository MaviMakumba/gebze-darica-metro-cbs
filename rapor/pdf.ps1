# Raporun içindekiler tablosunu ve alanlarını Word ile günceller, .docx'i kaydeder ve PDF'e çevirir.
# Kullanım: powershell -ExecutionPolicy Bypass -File rapor\pdf.ps1 [-Dosya metro_gelirken_rapor.docx]
param([string]$Dosya = "metro_gelirken_rapor.docx")
$ErrorActionPreference = "Stop"
$yol = Join-Path $PSScriptRoot $Dosya
$pdf = [System.IO.Path]::ChangeExtension($yol, ".pdf")
$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0
try {
    $d = $w.Documents.Open($yol, $false, $false)
    foreach ($t in $d.TablesOfContents) { $t.Update() }
    $d.Fields.Update() | Out-Null
    foreach ($t in $d.TablesOfContents) { $t.Update() }   # sayfa numaraları ilk güncellemeden sonra kayabilir
    $d.Save()
    $d.ExportAsFixedFormat($pdf, 17)   # 17 = wdExportFormatPDF
    "sayfa: " + $d.ComputeStatistics(2)
    $d.Close($false)
} finally {
    # yalnızca başka açık belge yoksa Word'ü kapat (kullanıcının açık penceresi korunur)
    if ($w.Documents.Count -eq 0) { $w.Quit() }
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($w) | Out-Null
}
"PDF: $pdf"
