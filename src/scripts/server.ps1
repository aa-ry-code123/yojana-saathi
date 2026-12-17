# Local server: serves web/ and proxies POST /api/embed to Param 2 Embedding (keeps the API key off the browser).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\server.ps1   ->  http://localhost:8787
param([int]$Port = 8787)
. "$PSScriptRoot\lib.ps1"

$webRoot = Join-Path $Root 'web'
$cfg = Read-DotEnv
$queryCache = @{}
$mime = @{ '.html' = 'text/html; charset=utf-8'; '.js' = 'application/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8';
    '.json' = 'application/json; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'; '.md' = 'text/plain; charset=utf-8' }

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Yojana Saathi running at http://localhost:$Port  (Ctrl+C to stop)"

function Send-Bytes($ctx, [byte[]]$bytes, [string]$type, [int]$status = 200) {
    $ctx.Response.StatusCode = $status
    $ctx.Response.ContentType = $type
    $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.OutputStream.Close()
}
function Send-Json($ctx, $obj, [int]$status = 200) {
    Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Depth 4 -Compress))) 'application/json; charset=utf-8' $status
}

try {
    while ($listener.IsListening) {
        $ctx = $listener.GetContext()
        $req = $ctx.Request
        $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
        try {
            if ($path -eq '/api/embed' -and $req.HttpMethod -eq 'POST') {
                $reader = New-Object IO.StreamReader($req.InputStream, [Text.Encoding]::UTF8)
                $body = $reader.ReadToEnd() | ConvertFrom-Json
                $text = ([string]$body.input).Trim()
                if (-not $text -or $text.Length -gt 1000) { Send-Json $ctx @{ error = 'input must be 1-1000 characters' } 400; continue }
                $sw = [Diagnostics.Stopwatch]::StartNew()
                $cached = $queryCache.ContainsKey($text)
                if (-not $cached) {
                    # >>> MODEL CALL: Param 2 Embedding (the only model used by the product) <<<
                    $payload = [Text.Encoding]::UTF8.GetBytes((@{ model = $cfg.PARAM_MODEL; input = @($text) } | ConvertTo-Json))
                    $r = Invoke-RestMethod -Uri $cfg.PARAM_API_URL -Method Post -Headers @{ Authorization = "Bearer $($cfg.PARAM_API_KEY)" } `
                        -ContentType 'application/json; charset=utf-8' -Body $payload -TimeoutSec 60
                    $queryCache[$text] = [VecMath]::Normalize([double[]]$r.data[0].embedding)
                }
                $vec = $queryCache[$text]
                $sb = New-Object Text.StringBuilder
                [void]$sb.Append('{"model":"').Append($cfg.PARAM_MODEL).Append('","cached":').Append($cached.ToString().ToLower()).Append(',"ms":').Append($sw.ElapsedMilliseconds).Append(',"embedding":[')
                for ($i = 0; $i -lt $vec.Length; $i++) { if ($i) { [void]$sb.Append(',') }; [void]$sb.Append($vec[$i].ToString('G6', [Globalization.CultureInfo]::InvariantCulture)) }
                [void]$sb.Append(']}')
                Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes($sb.ToString())) 'application/json; charset=utf-8'
                Write-Host ("[embed] {0}ms cached={1} :: {2}" -f $sw.ElapsedMilliseconds, $cached, $text.Substring(0, [Math]::Min(60, $text.Length)))
                continue
            }
            if ($path -eq '/') { $path = '/index.html' }
            $file = [IO.Path]::GetFullPath((Join-Path $webRoot $path.TrimStart('/')))
            if (-not $file.StartsWith($webRoot) -or -not (Test-Path $file -PathType Leaf)) { Send-Bytes $ctx ([Text.Encoding]::UTF8.GetBytes('Not found')) 'text/plain' 404; continue }
            $ext = [IO.Path]::GetExtension($file).ToLower()
            $type = $mime[$ext]; if (-not $type) { $type = 'application/octet-stream' }
            Send-Bytes $ctx ([IO.File]::ReadAllBytes($file)) $type
        } catch {
            Write-Host "error: $($_.Exception.Message)"
            try { Send-Json $ctx @{ error = $_.Exception.Message } 500 } catch {}
        }
    }
} finally { $listener.Stop() }
