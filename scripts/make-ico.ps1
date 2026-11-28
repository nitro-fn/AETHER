# Generates a multi-resolution .ico from the Aether master artwork.
# Every entry is stored as a 32bpp DIB (BITMAPINFOHEADER + BGRA + AND mask) so
# the file is readable by .NET, the Win32 shell and resource editors alike.
param(
  [string]$Source = "assets/icon.png",
  [string]$Out = "build/aether.ico"
)

Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile((Resolve-Path $Source))
$side = [Math]::Min($src.Width, $src.Height)

# The master art is 1536x1024 with the mark sitting left of the frame centre.
# Crop a square centred on the mark so the glyph stays balanced at 16px.
$cx = [int]($src.Width * 0.433)
$cy = [int]($src.Height * 0.485)
$x = [Math]::Max(0, [Math]::Min($src.Width - $side, $cx - [int]($side / 2)))
$y = [Math]::Max(0, [Math]::Min($src.Height - $side, $cy - [int]($side / 2)))

$crop = New-Object System.Drawing.Bitmap $side, $side, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$gc = [System.Drawing.Graphics]::FromImage($crop)
$gc.Clear([System.Drawing.Color]::Black)
$gc.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gc.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$destRect = New-Object System.Drawing.Rectangle 0, 0, $side, $side
$srcRect = New-Object System.Drawing.Rectangle $x, $y, $side, $side
$gc.DrawImage($src, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
$gc.Dispose()

function Get-DibBytes([System.Drawing.Bitmap]$bmp) {
  $w = $bmp.Width
  $h = $bmp.Height
  $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
  $locked = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $stride = $locked.Stride
  $pixels = New-Object byte[] ($stride * $h)
  [System.Runtime.InteropServices.Marshal]::Copy($locked.Scan0, $pixels, 0, $pixels.Length)
  $bmp.UnlockBits($locked)

  $ms = New-Object System.IO.MemoryStream
  $bw = New-Object System.IO.BinaryWriter $ms
  $bw.Write([UInt32]40)                # biSize
  $bw.Write([Int32]$w)                 # biWidth
  $bw.Write([Int32]($h * 2))           # biHeight (XOR + AND)
  $bw.Write([UInt16]1)                 # biPlanes
  $bw.Write([UInt16]32)                # biBitCount
  $bw.Write([UInt32]0)                 # biCompression = BI_RGB
  $bw.Write([UInt32]($w * $h * 4))     # biSizeImage
  $bw.Write([Int32]0)                  # biXPelsPerMeter
  $bw.Write([Int32]0)                  # biYPelsPerMeter
  $bw.Write([UInt32]0)                 # biClrUsed
  $bw.Write([UInt32]0)                 # biClrImportant

  for ($row = $h - 1; $row -ge 0; $row--) {
    $bw.Write($pixels, $row * $stride, $w * 4)
  }

  $maskStride = [int]([Math]::Floor(($w + 31) / 32) * 4)
  $mask = New-Object byte[] ($maskStride * $h)
  $bw.Write($mask, 0, $mask.Length)
  $bw.Flush()
  return $ms.ToArray()
}

$sizes = @(16, 24, 32, 48, 64, 128, 256)
$entries = New-Object System.Collections.ArrayList
foreach ($size in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($crop, 0, 0, $size, $size)
  $g.Dispose()
  $bytes = Get-DibBytes $bmp
  [void]$entries.Add([pscustomobject]@{ Size = $size; Data = $bytes })
  $bmp.Dispose()
}

$dir = Split-Path -Parent $Out
if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }

$fs = [System.IO.File]::Create((Join-Path (Get-Location) $Out))
$bw = New-Object System.IO.BinaryWriter $fs
$bw.Write([UInt16]0)                 # reserved
$bw.Write([UInt16]1)                 # type: icon
$bw.Write([UInt16]$entries.Count)    # image count

$offset = 6 + (16 * $entries.Count)
foreach ($entry in $entries) {
  $size = [int]$entry.Size
  $data = [byte[]]$entry.Data
  $dim = if ($size -ge 256) { 0 } else { $size }
  $bw.Write([byte]$dim)
  $bw.Write([byte]$dim)
  $bw.Write([byte]0)                 # palette size
  $bw.Write([byte]0)                 # reserved
  $bw.Write([UInt16]1)               # planes
  $bw.Write([UInt16]32)              # bits per pixel
  $bw.Write([UInt32]$data.Length)
  $bw.Write([UInt32]$offset)
  $offset += $data.Length
}
foreach ($entry in $entries) {
  $bw.Write([byte[]]$entry.Data)
}

$bw.Flush()
$bw.Close()
$fs.Close()
$crop.Dispose()
$src.Dispose()

Write-Output ("ICO " + (Resolve-Path $Out) + " " + ((Get-Item $Out).Length) + " bytes")
