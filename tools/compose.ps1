# Join chosen shots from the owner's videos into one phone-ready H.264 MP4, with Windows' own video editor
# (Windows.Media.Editing; there is no ffmpeg on this machine). The film is silent.
# Usage: powershell -File tools\compose.ps1 -Clips "..\videos\a.mov|2.42|38.98;..\videos\b.mov|10|14.5" -Dst assets\video\x.mp4
param(
  [Parameter(Mandatory = $true)][string]$Clips,      # path|start|end;path|start|end  (seconds in the source)
  [Parameter(Mandatory = $true)][string]$Dst,
  [int]$Width = 720, [int]$Height = 1280, [int]$Fps = 25, [int]$Bitrate = 1700000
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Editing.MediaComposition, Windows.Media.Editing, ContentType = WindowsRuntime]
$null = [Windows.Media.Editing.MediaClip, Windows.Media.Editing, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.TranscodeFailureReason, Windows.Media.Transcoding, ContentType = WindowsRuntime]

$ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$asOp = $ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$asOpP = $ext | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperationWithProgress`2' } | Select-Object -First 1
function Wait-Op($op, [Type]$type) { $t = $asOp.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
function Wait-OpP($op, [Type]$type, [Type]$prog) { $t = $asOpP.MakeGenericMethod($type, $prog).Invoke($null, @($op)); $t.Wait(); $t.Result }

$dir = Split-Path -Parent $Dst
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
$dir = (Resolve-Path $dir).Path
$name = Split-Path -Leaf $Dst

$comp = New-Object Windows.Media.Editing.MediaComposition
$files = @{}
foreach ($c in $Clips.Split(';')) {
  $path, $start, $end = $c.Split('|')
  $path = (Resolve-Path $path).Path
  if (-not $files.ContainsKey($path)) { $files[$path] = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile]) }
  $clip = Wait-Op ([Windows.Media.Editing.MediaClip]::CreateFromFileAsync($files[$path])) ([Windows.Media.Editing.MediaClip])
  $clip.TrimTimeFromStart = [TimeSpan]::FromSeconds([double]$start)
  $clip.TrimTimeFromEnd = $clip.OriginalDuration - [TimeSpan]::FromSeconds([double]$end)
  $clip.Volume = 0
  # PowerShell sees the clip list as a bare COM object, so its Add is called through the interface
  [System.Collections.Generic.ICollection[Windows.Media.Editing.MediaClip]].GetMethod('Add').Invoke($comp.Clips, @($clip))
}

$folder = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($dir)) ([Windows.Storage.StorageFolder])
$out = Wait-Op ($folder.CreateFileAsync($name, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
$p = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp4([Windows.Media.MediaProperties.VideoEncodingQuality]::HD720p)
$p.Video.Width = $Width; $p.Video.Height = $Height; $p.Video.Bitrate = $Bitrate
$p.Video.FrameRate.Numerator = $Fps; $p.Video.FrameRate.Denominator = 1
$p.Video.PixelAspectRatio.Numerator = 1; $p.Video.PixelAspectRatio.Denominator = 1
$p.Audio = $null
$r = Wait-OpP ($comp.RenderToFileAsync($out, [Windows.Media.Editing.MediaTrimmingPreference]::Precise, $p)) ([Windows.Media.Transcoding.TranscodeFailureReason]) ([double])
if ("$r" -ne 'None') { throw "render failed: $r" }
$f = Get-Item (Join-Path $dir $name)
"{0}  {1:N2} MB  {2:N2} s" -f $f.FullName, ($f.Length / 1MB), $comp.Duration.TotalSeconds
