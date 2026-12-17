# Builds web/data/index.json from data/schemes.json using Param 2 Embedding.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\build_index.ps1
. "$PSScriptRoot\lib.ps1"
# PS 5.1 quirk: without this, arrays inside objects serialise as {"value":[...],"Count":n}
Remove-TypeData System.Array -ErrorAction SilentlyContinue

$schemesPath = Join-Path $Root 'data\schemes.json'
$cachePath = Join-Path $Root 'data\embed_cache.json'
$outDir = Join-Path $Root 'web\data'
New-Item -ItemType Directory -Force $outDir | Out-Null

$schemes = [IO.File]::ReadAllText($schemesPath, [Text.Encoding]::UTF8) | ConvertFrom-Json
Write-Host "Loaded $($schemes.Count) schemes"

# One passage per (scheme, language). The English passage also carries the structured fields.
$chunks = New-Object System.Collections.Generic.List[object]
for ($si = 0; $si -lt $schemes.Count; $si++) {
    $s = $schemes[$si]
    foreach ($p in $s.texts.PSObject.Properties) {
        $lang = $p.Name; $txt = [string]$p.Value
        if (-not $txt) { continue }
        if ($lang -eq 'en') {
            $doc = "$($s.name). $txt Benefit: $($s.benefit) Eligibility: $($s.eligibility)"
        } else {
            $doc = "$($s.name). $txt"
        }
        $chunks.Add([pscustomobject]@{ s = $si; lang = $lang; text = $doc })
    }
}
Write-Host "Passages to embed: $($chunks.Count)"

# Cache by text hash so rebuilding never re-pays for unchanged passages.
$sha = [Security.Cryptography.SHA1]::Create()
function Get-Hash([string]$t) { ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($t)) | ForEach-Object { $_.ToString('x2') }) -join '' }
$cache = @{}
if (Test-Path $cachePath) {
    $c = [IO.File]::ReadAllText($cachePath, [Text.Encoding]::UTF8) | ConvertFrom-Json
    foreach ($p in $c.PSObject.Properties) { $cache[$p.Name] = $p.Value }
}
$todo = @($chunks | Where-Object { -not $cache.ContainsKey((Get-Hash $_.text)) })
Write-Host "Cached: $($chunks.Count - $todo.Count), new: $($todo.Count)"
if ($todo.Count -gt 0) {
    $vecs = Invoke-ParamEmbed -Texts ([string[]]($todo | ForEach-Object { $_.text }))
    for ($i = 0; $i -lt $todo.Count; $i++) {
        $scale = 0.0
        $b64 = [VecMath]::Quantize($vecs[$i], [ref]$scale)
        $cache[(Get-Hash $todo[$i].text)] = [pscustomobject]@{ v = $b64; sc = $scale }
    }
    $sb = New-Object Text.StringBuilder
    [void]$sb.Append('{')
    $first = $true
    foreach ($k in $cache.Keys) {
        if (-not $first) { [void]$sb.Append(',') }; $first = $false
        [void]$sb.AppendFormat('"{0}":{{"v":"{1}","sc":{2}}}', $k, $cache[$k].v, ([double]$cache[$k].sc).ToString('R', [Globalization.CultureInfo]::InvariantCulture))
    }
    [void]$sb.Append('}')
    [IO.File]::WriteAllText($cachePath, $sb.ToString(), (New-Object Text.UTF8Encoding $false))
}

# Write the index the browser loads.
$chunkOut = foreach ($c in $chunks) {
    $e = $cache[(Get-Hash $c.text)]
    [pscustomobject]@{ s = $c.s; lang = $c.lang; v = $e.v; sc = [double]$e.sc }
}
$index = [pscustomobject]@{
    model   = (Read-DotEnv).PARAM_MODEL
    dims    = 2048
    built   = (Get-Date).ToString('s')
    schemes = $schemes
    chunks  = @($chunkOut)
}
$json = $index | ConvertTo-Json -Depth 6 -Compress
[IO.File]::WriteAllText((Join-Path $outDir 'index.json'), $json, (New-Object Text.UTF8Encoding $false))
Write-Host ("Wrote web/data/index.json ({0:N0} KB)" -f ((Get-Item (Join-Path $outDir 'index.json')).Length / 1KB))
