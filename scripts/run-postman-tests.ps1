# ============================================
# FixFlow - Newman Postman Test Runner
# ============================================
# Automatically starts the FixFlow background server,
# executes the complete Newman test suite, and stops
# the server process cleanly upon completion.
# ============================================

Write-Host "Building FixFlow before starting the API..."
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Error "FixFlow build failed; Newman tests were not started."
    exit $LASTEXITCODE
}

$mainScript = if (Test-Path 'dist/main.js') { 'dist/main.js' } else { 'dist/src/main.js' }
if (-not (Test-Path $mainScript)) {
    Write-Error "Build completed but the server entry point was not found: $mainScript"
    exit 1
}

$proc = Start-Process -FilePath 'node' -ArgumentList $mainScript -PassThru

Write-Host "Waiting for FixFlow API to initialize on http://localhost:3000/api..."
$started = $false
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $res = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 1 -ErrorAction SilentlyContinue
        if ($res.status -eq 'ok' -or $res.data.status -eq 'ok') {
            $started = $true
            break
        }
    } catch {
        # keep waiting
    }
}

if (-not $started) {
    Write-Host "Failed to start FixFlow server on port 3000."
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    exit 1
}

Write-Host "Server is UP and healthy. Running Newman automated test collection..."

try {
    npm run test:postman
} finally {
    Write-Host "Stopping background server process (PID: $($proc.Id))..."
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    Write-Host "Server stopped cleanly."
}
