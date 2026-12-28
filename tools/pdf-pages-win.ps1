# Turn PDF pages into PNG images on Windows 10/11 with nothing installed.
# Uses the built-in Windows.Data.Pdf API. Works in Windows PowerShell 5.1 only (not PowerShell 7).
# Keep this file ASCII-only: Windows PowerShell 5.1 reads scripts without a BOM as ANSI.
#
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode info   -Pdf <pdf>
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode render -Pdf <pdf> -OutDir <dir> [-First 1] [-Last 0] [-LongEdge 1568]
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode zoom   -Pdf <pdf> -OutFile <file.png> -Page <n> -Left <0-1> -Top <0-1> -Right <0-1> -Bottom <0-1> [-LongEdge 1568]
#
# info   prints the page count.
# render writes <OutDir>/p001.png ... for pages First..Last (numbered from 1). Existing images are kept.
# zoom   writes one enlarged part of a page. Left/Top/Right/Bottom are fractions of the page from its top-left corner.
# Each prints one line of JSON, in ASCII only (other characters are written as \uXXXX).
# This API cannot extract text, so no .txt files are written: the text is read from the images.

param(
  [Parameter(Mandatory)][ValidateSet('info','render','zoom')][string]$Mode,
  [Parameter(Mandatory)][string]$Pdf,
  [string]$OutDir,
  [string]$OutFile,
  [int]$First = 1,
  [int]$Last = 0,
  [int]$Page = 0,
  [double]$Left = 0,
  [double]$Top = 0,
  [double]$Right = 1,
  [double]$Bottom = 1,
  [int]$LongEdge = 1568
)

$ErrorActionPreference = 'Stop'

function Format-JsonText([string]$text) {
  $clean = $text -replace '\\','/' -replace '"',"'" -replace '[\x00-\x1f]',' '
  [regex]::Replace($clean, '[^\x20-\x7e]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
}

function Fail([string]$message) {
  Write-Output ('{"error":"' + (Format-JsonText $message) + '"}')
  exit 2
}

if ($PSVersionTable.PSEdition -eq 'Core') { Fail 'Run this with powershell.exe (Windows PowerShell 5.1), not pwsh.' }

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
  $null = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $null = [Windows.Foundation.Rect, Windows.Foundation, ContentType = WindowsRuntime]
} catch {
  Fail ('Windows PDF support could not be loaded: ' + $_.Exception.GetBaseException().Message)
}

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$asTaskOperation = $asTask | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asTaskAction = $asTask | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1

function Wait-Operation($operation, [Type]$resultType) {
  $task = $asTaskOperation.MakeGenericMethod($resultType).Invoke($null, @($operation))
  $null = $task.Wait(-1)
  $task.Result
}

function Wait-Action($action) {
  $task = $asTaskAction.Invoke($null, @($action))
  $null = $task.Wait(-1)
}

function Save-Page($pdfPage, $options, [string]$file) {
  $rendered = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  Wait-Action ($pdfPage.RenderToStreamAsync($rendered, $options))
  $rendered.Seek(0)
  $reader = [System.IO.WindowsRuntimeStreamExtensions]::AsStream($rendered)
  # Written under another name and renamed when it is whole: a run that is ended half-way leaves no cut-off image
  # under the final name, which the next run would keep. Create empties a .part file that an earlier run left.
  $part = $file + '.part'
  $output = [IO.File]::Create($part)
  try { $reader.CopyTo($output) } finally { $output.Dispose(); $reader.Dispose() }
  if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }
  [IO.File]::Move($part, $file)
}

$paths = $ExecutionContext.SessionState.Path
$source = $paths.GetUnresolvedProviderPathFromPSPath($Pdf)
if (-not [IO.File]::Exists($source)) { Fail ('Cannot find the PDF: ' + $Pdf) }

try {
  $bytes = [IO.File]::ReadAllBytes($source)
  $memory = New-Object IO.MemoryStream(, $bytes)
  $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($memory)
  $document = Wait-Operation ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($stream)) ([Windows.Data.Pdf.PdfDocument])
} catch {
  Fail ('Cannot open the PDF (password protected, damaged or too large): ' + $_.Exception.GetBaseException().Message)
}

$pageCount = [int]$document.PageCount

if ($Mode -eq 'info') {
  Write-Output ('{"pages":' + $pageCount + ',"textLayer":"unknown"}')
  exit 0
}

if ($Mode -eq 'zoom') {
  if (-not $OutFile) { Fail 'zoom needs -OutFile.' }
  if ($Page -lt 1 -or $Page -gt $pageCount) { Fail ('Page ' + $Page + ' is outside 1..' + $pageCount) }
  foreach ($value in @($Left, $Top, $Right, $Bottom)) { if ($value -lt 0 -or $value -gt 1) { Fail 'Left, Top, Right and Bottom must be fractions between 0 and 1.' } }
  if (($Right - $Left) -lt 0.02 -or ($Bottom - $Top) -lt 0.02) { Fail 'Right must be greater than Left and Bottom greater than Top.' }
  $file = $paths.GetUnresolvedProviderPathFromPSPath($OutFile)
  $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
  try {
    $pdfPage = $document.GetPage([uint32]($Page - 1))
    $width = [double]$pdfPage.Size.Width
    $height = [double]$pdfPage.Size.Height
    $partWidth = ($Right - $Left) * $width
    $partHeight = ($Bottom - $Top) * $height
    $scale = $LongEdge / [math]::Max($partWidth, $partHeight)
    $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $options.SourceRect = New-Object Windows.Foundation.Rect(($Left * $width), ($Top * $height), $partWidth, $partHeight)
    $options.DestinationWidth = [uint32][math]::Max(1, [math]::Round($partWidth * $scale))
    $options.DestinationHeight = [uint32][math]::Max(1, [math]::Round($partHeight * $scale))
    Save-Page $pdfPage $options $file
  } catch {
    try { if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) } } catch { }
    Fail ('Could not write the enlarged part: ' + $_.Exception.GetBaseException().Message)
  }
  Write-Output ('{"page":' + $Page + ',"written":1}')
  exit 0
}

if (-not $OutDir) { Fail 'render needs -OutDir.' }
$target = $paths.GetUnresolvedProviderPathFromPSPath($OutDir)
$null = [IO.Directory]::CreateDirectory($target)

if ($First -lt 1) { $First = 1 }
if ($Last -lt 1 -or $Last -gt $pageCount) { $Last = $pageCount }
$digits = 3
if ($pageCount -gt 999) { $digits = 4 }

$written = 0
$alreadyThere = 0
$failed = @()
$firstError = ''

for ($number = $First; $number -le $Last; $number++) {
  $file = [IO.Path]::Combine($target, ('p{0}.png' -f $number.ToString().PadLeft($digits, '0')))
  if ([IO.File]::Exists($file)) { $alreadyThere++; continue }
  try {
    $pdfPage = $document.GetPage([uint32]($number - 1))
    $width = [double]$pdfPage.Size.Width
    $height = [double]$pdfPage.Size.Height
    $scale = $LongEdge / [math]::Max($width, $height)
    $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $options.DestinationWidth = [uint32][math]::Max(1, [math]::Round($width * $scale))
    $options.DestinationHeight = [uint32][math]::Max(1, [math]::Round($height * $scale))
    Save-Page $pdfPage $options $file
    try { $pdfPage.Dispose() } catch { }
    $written++
  } catch {
    $failed += $number
    if (-not $firstError) { $firstError = [string]$_.Exception.GetBaseException().Message }
    try { if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) } } catch { }
  }
}

Write-Output ('{"pages":' + $pageCount + ',"from":' + $First + ',"to":' + $Last + ',"longEdgePx":' + $LongEdge + ',"written":' + $written + ',"alreadyThere":' + $alreadyThere + ',"failed":[' + ($failed -join ',') + '],"firstError":"' + (Format-JsonText $firstError) + '"}')
exit 0
