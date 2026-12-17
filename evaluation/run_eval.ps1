# Evaluates retrieval quality on evaluation/queries.json and writes evaluation/RESULTS.md.
# Compares Param 2 Embedding against a non-AI keyword-overlap baseline.
# Usage: powershell -ExecutionPolicy Bypass -File evaluation\run_eval.ps1
$here = $PSScriptRoot
. (Join-Path (Split-Path -Parent $here) 'src\scripts\lib.ps1')

$index = [IO.File]::ReadAllText((Join-Path $Root 'web\data\index.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
$queries = [IO.File]::ReadAllText((Join-Path $here 'queries.json'), [Text.Encoding]::UTF8) | ConvertFrom-Json
$schemes = $index.schemes
$ids = @($schemes | ForEach-Object { $_.id })
$chunkVecs = @($index.chunks | ForEach-Object { , [VecMath]::Normalize([VecMath]::Dequantize($_.v, [double]$_.sc)) })
$chunkS = @($index.chunks | ForEach-Object { [int]$_.s })
$chunkLang = @($index.chunks | ForEach-Object { $_.lang })
Write-Host "Index: $($schemes.Count) schemes, $($chunkVecs.Count) passages. Queries: $($queries.Count)"

# Query embeddings (cached to avoid re-paying on re-runs)
$qcachePath = Join-Path $here 'query_vectors.json'
$qcache = @{}
if (Test-Path $qcachePath) { ([IO.File]::ReadAllText($qcachePath, [Text.Encoding]::UTF8) | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $qcache[$_.Name] = $_.Value } }
$need = @($queries | Where-Object { -not $qcache.ContainsKey($_.q) } | ForEach-Object { $_.q })
if ($need.Count) {
    $vs = Invoke-ParamEmbed -Texts ([string[]]$need)
    for ($i = 0; $i -lt $need.Count; $i++) { $sc = 0.0; $b = [VecMath]::Quantize($vs[$i], [ref]$sc); $qcache[$need[$i]] = [pscustomobject]@{ v = $b; sc = $sc } }
    ([pscustomobject]$qcache | ConvertTo-Json -Depth 3 -Compress) | ForEach-Object { [IO.File]::WriteAllText($qcachePath, $_, (New-Object Text.UTF8Encoding $false)) }
}

# Keyword baseline: token overlap between query and each passage (no model).
function Get-Tokens([string]$t) { @(([regex]::Split($t.ToLower(), '[^\p{L}\p{M}\p{N}]+')) | Where-Object { $_.Length -ge 2 }) }
$chunkTok = @($index.chunks | ForEach-Object { $si = [int]$_.s; $txt = $schemes[$si].texts.($_.lang); , (New-Object 'System.Collections.Generic.HashSet[string]' (, [string[]](Get-Tokens ("$($schemes[$si].name) $txt")))) })

function Get-Ranking($scores) {
    # scores: array per passage -> best per scheme -> sorted list of [schemeIdx, score, lang]
    $best = @{}
    for ($c = 0; $c -lt $scores.Count; $c++) {
        $s = $chunkS[$c]
        if (-not $best.ContainsKey($s) -or $scores[$c] -gt $best[$s][1]) { $best[$s] = @($s, $scores[$c], $chunkLang[$c]) }
    }
    return @($best.Values | Sort-Object { - $_[1] })
}

$rows = @()
foreach ($q in $queries) {
    $e = $qcache[$q.q]
    $qv = [VecMath]::Normalize([VecMath]::Dequantize($e.v, [double]$e.sc))
    $emb = Get-Ranking (@(for ($c = 0; $c -lt $chunkVecs.Count; $c++) { [VecMath]::Dot($qv, $chunkVecs[$c]) }))
    $qt = Get-Tokens $q.q
    $kw = Get-Ranking (@(for ($c = 0; $c -lt $chunkTok.Count; $c++) { $n = 0; foreach ($t in $qt) { if ($chunkTok[$c].Contains($t)) { $n++ } }; $n + (1e-6 * (-$c)) }))
    # expected entries are scheme ids or name fragments (case-insensitive) -> resolve to ids
    $exp = @(foreach ($e in @($q.expected)) { foreach ($s in $schemes) { if ($s.id -eq $e -or $s.name -match [regex]::Escape($e) -or $s.id -match [regex]::Escape($e.ToLower())) { $s.id } } }) | Select-Object -Unique
    $exp = @($exp)
    if (@($q.expected).Count -gt 0 -and $exp.Count -eq 0) { Write-Host "  (skip: no scheme in index for $($q.expected -join '/'))"; continue }
    $rank = { param($r) for ($i = 0; $i -lt $r.Count; $i++) { if ($exp -contains $ids[$r[$i][0]]) { return $i + 1 } }; return 0 }
    $re = & $rank $emb; $rk = & $rank $kw
    $expLangs = @($exp | ForEach-Object { $id = $_; ($schemes | Where-Object { $_.id -eq $id }).texts.PSObject.Properties.Name })
    $rows += [pscustomobject]@{
        q = $q.q; lang = $q.lang; expected = ($exp -join ','); oos = ($exp.Count -eq 0)
        cross = ($exp.Count -gt 0 -and -not ($expLangs -contains $q.lang))
        rEmb = $re; rKw = $rk; top1 = $ids[$emb[0][0]]; top1Sim = [Math]::Round($emb[0][1], 3); top1Lang = $emb[0][2]
    }
}

function Get-Metrics($set, $field) {
    $n = $set.Count; if (-not $n) { return $null }
    $h1 = @($set | Where-Object { $_.$field -eq 1 }).Count / $n
    $h3 = @($set | Where-Object { $_.$field -ge 1 -and $_.$field -le 3 }).Count / $n
    $h5 = @($set | Where-Object { $_.$field -ge 1 -and $_.$field -le 5 }).Count / $n
    $mrr = ($set | ForEach-Object { if ($_.$field -ge 1) { 1.0 / $_.$field } else { 0 } } | Measure-Object -Sum).Sum / $n
    [pscustomobject]@{ n = $n; hit1 = $h1; hit3 = $h3; hit5 = $h5; mrr = $mrr }
}
$inScope = @($rows | Where-Object { -not $_.oos })
$fmt = { param($m) '{0} | {1:P0} | {2:P0} | {3:P0} | {4:N3}' -f $m.n, $m.hit1, $m.hit3, $m.hit5, $m.mrr }

$md = New-Object Text.StringBuilder
[void]$md.AppendLine('# Yojana Saathi: retrieval evaluation')
[void]$md.AppendLine('')
[void]$md.AppendLine("Generated $(Get-Date -Format 'yyyy-MM-dd HH:mm') by ``evaluation/run_eval.ps1``. Index: $($schemes.Count) schemes, $($chunkVecs.Count) passages. Queries: $($inScope.Count) in-scope + $(@($rows | Where-Object oos).Count) out-of-scope.")
[void]$md.AppendLine('')
[void]$md.AppendLine('A query counts as a hit when any of its expected schemes is in the top K. **Cross-lingual** means the query language does not appear in any of the expected scheme''s passages, so the match had to cross a language boundary.')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Method | Subset | N | Hit@1 | Hit@3 | Hit@5 | MRR |')
[void]$md.AppendLine('|---|---|---|---|---|---|---|')
foreach ($pair in @(@('Param 2 Embedding', 'rEmb'), @('Keyword overlap (no AI)', 'rKw'))) {
    foreach ($sub in @(@('All in-scope', $inScope), @('Cross-lingual only', @($inScope | Where-Object cross)), @('Same-language', @($inScope | Where-Object { -not $_.cross })))) {
        $m = Get-Metrics $sub[1] $pair[1]
        if ($m) { [void]$md.AppendLine("| $($pair[0]) | $($sub[0]) | $(& $fmt $m) |") }
    }
}
[void]$md.AppendLine('')
[void]$md.AppendLine('## Param 2 Embedding by query language')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Query language | N | Hit@1 | Hit@3 | Hit@5 | MRR |')
[void]$md.AppendLine('|---|---|---|---|---|---|')
foreach ($g in ($inScope | Group-Object lang | Sort-Object Name)) { [void]$md.AppendLine("| $($g.Name) | $(& $fmt (Get-Metrics $g.Group 'rEmb')) |") }
[void]$md.AppendLine('')
$okSims = @($inScope | Where-Object { $_.rEmb -eq 1 } | ForEach-Object { $_.top1Sim })
$badSims = @($inScope | Where-Object { $_.rEmb -ne 1 } | ForEach-Object { $_.top1Sim })
$oosSims = @($rows | Where-Object oos | ForEach-Object { $_.top1Sim })
function Get-Stat($a) { if (-not $a.Count) { return 'n/a' }; $m = $a | Measure-Object -Average -Minimum -Maximum; '{0:N3} avg (min {1:N3}, max {2:N3})' -f $m.Average, $m.Minimum, $m.Maximum }
[void]$md.AppendLine('## Confidence calibration (top-1 cosine similarity)')
[void]$md.AppendLine('')
[void]$md.AppendLine("- Correct top-1: $(Get-Stat $okSims)")
[void]$md.AppendLine("- Wrong top-1: $(Get-Stat $badSims)")
[void]$md.AppendLine("- Out-of-scope queries: $(Get-Stat $oosSims)")
[void]$md.AppendLine('')
[void]$md.AppendLine('## Per-query results (Param 2 Embedding)')
[void]$md.AppendLine('')
[void]$md.AppendLine('| Query | Lang | Expected | Rank | Top-1 (sim, passage lang) | Keyword rank |')
[void]$md.AppendLine('|---|---|---|---|---|---|')
foreach ($r in $rows) {
    $rk = if ($r.oos) { 'OOS' } elseif ($r.rEmb) { $r.rEmb } else { '>all' }
    $kr = if ($r.oos) { '' } elseif ($r.rKw) { $r.rKw } else { '-' }
    [void]$md.AppendLine("| $($r.q -replace '\|','/') | $($r.lang)$(if($r.cross){(' ' + [char]0x2194)}) | $($r.expected) | $rk | $($r.top1) ($($r.top1Sim), $($r.top1Lang)) | $kr |")
}
[IO.File]::WriteAllText((Join-Path $here 'RESULTS.md'), $md.ToString(), (New-Object Text.UTF8Encoding $false))
$all = Get-Metrics $inScope 'rEmb'; $kwm = Get-Metrics $inScope 'rKw'; $xl = Get-Metrics @($inScope | Where-Object cross) 'rEmb'
Write-Host ('Param2: Hit@1 {0:P0} Hit@5 {1:P0} MRR {2:N3} | cross-lingual Hit@5 {3:P0} | keyword Hit@1 {4:P0} Hit@5 {5:P0}' -f $all.hit1, $all.hit5, $all.mrr, $xl.hit5, $kwm.hit1, $kwm.hit5)
Write-Host "Correct sims: $(Get-Stat $okSims) | wrong: $(Get-Stat $badSims) | OOS: $(Get-Stat $oosSims)"
