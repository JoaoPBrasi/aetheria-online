param([Parameter(Mandatory=$true)][string]$SourceDirectory)
$ErrorActionPreference = 'Stop'
$destination = Join-Path $PSScriptRoot '../apps/client/public/maps/tiled-test'
New-Item -ItemType Directory -Force -Path $destination | Out-Null
$maps = @('estudo de mapa.tmj', 'floresta.tmj')
foreach ($file in $maps) {
  $map = Get-Content -LiteralPath (Join-Path $SourceDirectory $file) -Raw | ConvertFrom-Json
  $tilesets = @()
  $index = 0
  foreach ($source in $map.tilesets) {
    $directory = $SourceDirectory
    if ($source.source) {
      $external = [IO.Path]::GetFullPath((Join-Path $directory $source.source))
      [xml]$xml = Get-Content -LiteralPath $external -Raw
      $directory = Split-Path $external
      $t = $xml.tileset
      $set = [ordered]@{firstgid=$source.firstgid; name="tiles-$index"; tilewidth=[int]$t.tilewidth; tileheight=[int]$t.tileheight; columns=[int]$t.columns; tilecount=[int]$t.tilecount; margin=0; spacing=0; image=$t.image.source; imagewidth=[int]$t.image.width; imageheight=[int]$t.image.height}
    } else {
      $set = [ordered]@{}
      foreach ($p in $source.PSObject.Properties) { $set[$p.Name] = $p.Value }
      $set.name = "tiles-$index"
    }
    $png = [IO.Path]::ChangeExtension([IO.Path]::GetFullPath((Join-Path $directory $set.image)), '.png')
    if (!(Test-Path -LiteralPath $png)) { throw "PNG ausente: $png" }
    $imageName = "$([IO.Path]::GetFileNameWithoutExtension($file))-$index.png"
    Copy-Item -LiteralPath $png -Destination (Join-Path $destination $imageName)
    $set.image = $imageName
    $tilesets += $set
    $index++
  }
  $map.tilesets = $tilesets
  $map | ConvertTo-Json -Depth 40 | Set-Content -LiteralPath (Join-Path $destination $file) -Encoding utf8
}
Write-Output 'Dois mapas importados com tilesets incorporados e imagens PNG.'
