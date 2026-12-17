# Shared helpers for Yojana Saathi (PowerShell 5.1+, no installs needed).
# The ONLY model call anywhere in this project is Invoke-ParamEmbed -> BharatGen Param 2 Embedding.

$ErrorActionPreference = 'Stop'
$Global:Root = Split-Path -Parent $PSScriptRoot        # .../src
$Global:Repo = Split-Path -Parent $Global:Root         # repo root

function Read-DotEnv {
    $envFile = Join-Path $Global:Repo '.env'
    $cfg = @{}
    if (Test-Path $envFile) {
        foreach ($line in Get-Content $envFile -Encoding UTF8) {
            if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)\s*$') { $cfg[$Matches[1]] = $Matches[2].Trim() }
        }
    }
    foreach ($k in 'PARAM_API_URL', 'PARAM_API_KEY', 'PARAM_MODEL') {
        $v = [Environment]::GetEnvironmentVariable($k)
        if ($v) { $cfg[$k] = $v }
    }
    if (-not $cfg['PARAM_MODEL']) { $cfg['PARAM_MODEL'] = 'param2-embedding' }
    if (-not $cfg['PARAM_API_URL'] -or -not $cfg['PARAM_API_KEY']) { throw 'Set PARAM_API_URL and PARAM_API_KEY in .env' }
    return $cfg
}

# Fast vector math in C# (PowerShell loops are too slow for 2048-d vectors).
if (-not ('VecMath' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
public static class VecMath {
    public static double[] Normalize(double[] v) {
        double s = 0; foreach (var x in v) s += x * x;
        s = Math.Sqrt(s); if (s == 0) s = 1;
        var o = new double[v.Length];
        for (int i = 0; i < v.Length; i++) o[i] = v[i] / s;
        return o;
    }
    public static double Dot(double[] a, double[] b) {
        double s = 0; for (int i = 0; i < a.Length; i++) s += a[i] * b[i]; return s;
    }
    // int8 quantisation with a per-vector scale -> base64 (keeps the index ~8x smaller than JSON floats)
    public static string Quantize(double[] v, out double scale) {
        double m = 0; foreach (var x in v) m = Math.Max(m, Math.Abs(x));
        if (m == 0) m = 1;
        scale = m / 127.0;
        var b = new byte[v.Length];
        for (int i = 0; i < v.Length; i++) {
            int q = (int)Math.Round(v[i] / scale);
            if (q > 127) q = 127; if (q < -127) q = -127;
            b[i] = unchecked((byte)(sbyte)q);
        }
        return Convert.ToBase64String(b);
    }
    public static double[] Dequantize(string b64, double scale) {
        var b = Convert.FromBase64String(b64);
        var o = new double[b.Length];
        for (int i = 0; i < b.Length; i++) o[i] = ((sbyte)b[i]) * scale;
        return o;
    }
}
'@
}

function Invoke-ParamEmbed {
    # Embeds a list of strings with Param 2 Embedding. Returns array of double[] (L2-normalised).
    param([string[]]$Texts, [int]$BatchSize = 48)
    $cfg = Read-DotEnv
    $out = New-Object System.Collections.Generic.List[object]
    for ($i = 0; $i -lt $Texts.Count; $i += $BatchSize) {
        $batch = @($Texts[$i..([Math]::Min($i + $BatchSize, $Texts.Count) - 1)])
        $body = [Text.Encoding]::UTF8.GetBytes((@{ model = $cfg.PARAM_MODEL; input = $batch } | ConvertTo-Json -Depth 3))
        $tries = 0
        while ($true) {
            try {
                $r = Invoke-RestMethod -Uri $cfg.PARAM_API_URL -Method Post -Headers @{ Authorization = "Bearer $($cfg.PARAM_API_KEY)" } `
                    -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 180
                break
            } catch {
                $tries++
                if ($tries -ge 4) { throw }
                Write-Host "  retry $tries after error: $($_.Exception.Message)"
                Start-Sleep -Seconds (3 * $tries)
            }
        }
        foreach ($d in ($r.data | Sort-Object index)) {
            $out.Add([VecMath]::Normalize([double[]]$d.embedding))
        }
        Write-Host ("  embedded {0}/{1}" -f [Math]::Min($i + $BatchSize, $Texts.Count), $Texts.Count)
    }
    return , $out.ToArray()
}
