param([switch]$OpenBrowser)
$ErrorActionPreference = 'Stop'
$baseUrl = 'http://127.0.0.1:8765'
function Test-Guide {
    try {
        $result = Invoke-RestMethod -Uri "$baseUrl/layout.json" -TimeoutSec 2
        return ($result.width -eq 26.4 -and $result.tables.Count -eq 29)
    } catch { return $false }
}
if (-not (Test-Guide)) {
    $runtime = Join-Path $env:LOCALAPPDATA 'Python/pythoncore-3.14-64/python.exe'
    if (-not (Test-Path -LiteralPath $runtime)) {
        $runtime = (Get-Command python.exe -ErrorAction Stop).Source
    }
    $state = New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot '.local')
    $proc = Start-Process -FilePath $runtime -ArgumentList @('-u','server.py') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $state 'server.log') -RedirectStandardError (Join-Path $state 'server-errors.log')
    for ($tryIndex=0; $tryIndex -lt 20; $tryIndex++) {
        if (Test-Guide) { break }
        if ($proc.HasExited) { throw "Server startup failed. See .local/server-errors.log." }
        Start-Sleep -Milliseconds 250
    }
    if (-not (Test-Guide)) { throw 'The guide did not start on port 8765.' }
}
Write-Output "Guest guide: $baseUrl/"
Write-Output "Organiser desk: $baseUrl/organiser"
Write-Output "Private organiser key: $PSScriptRoot/.local/organiser-key.txt"
if ($OpenBrowser) {
    Start-Process -FilePath "$baseUrl/"
}
