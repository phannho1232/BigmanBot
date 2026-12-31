param(
  [ValidateSet("start", "stop", "restart", "pair", "status", "autostart-on", "autostart-off", "desktop-shortcut")]
  [string]$Action = "start",
  [int]$Port = 8799,
  [switch]$NoBrowser
)

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$DataDir = if ($env:OMB_DATA_DIR) { $env:OMB_DATA_DIR } else { Join-Path $HOME ".openmausbot" }
$LogsDir = Join-Path $DataDir "logs"
$OutLog = Join-Path $LogsDir "bigman-web.out.log"
$ErrLog = Join-Path $LogsDir "bigman-web.err.log"
if ($Action -in "status", "autostart-on", "autostart-off") {
  $StartupVbs = Join-Path ([Environment]::GetFolderPath("Startup")) "BigmanBot.vbs"
}
$LauncherVbs = Join-Path $RepoRoot "scripts\launch-bigman.vbs"

function Resolve-Node24 {
  $fnmRoot = Join-Path $env:APPDATA "fnm\node-versions"
  if (Test-Path $fnmRoot) {
    $candidates = Get-ChildItem -Path $fnmRoot -Directory -Filter "v24.*" -ErrorAction SilentlyContinue |
      Sort-Object Name -Descending
    foreach ($dir in $candidates) {
      $exe = Join-Path $dir.FullName "installation\node.exe"
      if (Test-Path $exe) { return $exe }
    }
  }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  throw "Node.js 24+ not found."
}

function Get-ServerHealth {
  try {
    return Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 2
  } catch {
    return $null
  }
}

function Get-BigmanListener {
  $owners = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)
  if (!$owners.Count) { return }
  $refusal = "Port $Port is in use. Cannot verify this BigmanBot instance. No process was stopped."
  if ($owners.Count -ne 1 -or $owners[0] -le 4) { throw $refusal }
  $process = Get-Process -Id $owners[0] -ErrorAction Stop
  $null = $process.Handle
  $child = Get-CimInstance Win32_Process -Filter "ProcessId = $($process.Id)"
  if (!$child -or $child.Name -ne "node.exe" -or !$child.ExecutablePath -or $child.ParentProcessId -le 4) { throw $refusal }
  $parent = Get-CimInstance Win32_Process -Filter "ProcessId = $($child.ParentProcessId)"
  $node = [regex]::Escape($child.ExecutablePath)
  $server = [regex]::Escape((Join-Path $RepoRoot "dist-server\index.js"))
  $cli = [regex]::Escape((Join-Path $RepoRoot "dist-server\openmausbot.js"))
  if (!$parent -or $parent.ExecutablePath -ne $child.ExecutablePath -or $parent.CreationDate -gt $child.CreationDate -or
      $child.CommandLine -notmatch ('^"?' + $node + '"?\s+"?' + $server + '"?\s*$') -or
      $parent.CommandLine -notmatch ('^"?' + $node + '"?\s+"?' + $cli + '"?\s+serve\s+--port\s+' + $Port + '\s+--no-pair\s+--local\s*$') -or
      $process.HasExited) { throw $refusal }
  return $process
}

function Stop-BigmanServer {
  $process = Get-BigmanListener
  if (!$process) { return }
  $process.Kill()
  if (!$process.WaitForExit(8000)) { throw "Bigman Bot did not stop on port $Port." }
}

function Open-BigmanBrowser([string]$NodeExe, [string]$CliJs) {
  $url = "http://127.0.0.1:$Port/"
  try {
    $pairOut = (& $NodeExe $CliJs pair --port $Port --label "Windows PC" 2>$null) -join "`n"
    if ($pairOut -match "code=([A-Za-z0-9_-]+)") {
      $code = $Matches[1]
      $url = "http://127.0.0.1:$Port/#code=$code"
      Write-Output "Pairing code: $code"
      Write-Output "Open link:    $url"
    }
  } catch {}
  Start-Process "explorer.exe" -ArgumentList $url | Out-Null
}

function Start-BigmanServer {
  $nodeExe = Resolve-Node24
  $nodeDir = Split-Path -Parent $nodeExe
  $env:PATH = "$nodeDir;$env:PATH"

  $cliJs = Join-Path $RepoRoot "dist-server\openmausbot.js"
  $uiHtml = Join-Path $RepoRoot "dist\index.html"
  if (-not ((Test-Path $cliJs) -and (Test-Path $uiHtml))) {
    throw "Production build missing ($cliJs or $uiHtml). Run 'pnpm build && pnpm build:server' first."
  }

  $listener = Get-BigmanListener
  if ($listener) {
    $health = Get-ServerHealth
    if (!$health -or $health.static -ne $true) { throw "Bigman Bot on port $Port is not ready." }
    if (-not $NoBrowser) { Open-BigmanBrowser -NodeExe $nodeExe -CliJs $cliJs }
    Write-Output "Bigman Bot is running at http://127.0.0.1:$Port/"
    return
  }

  New-Item -ItemType Directory -Force -Path $LogsDir | Out-Null
  $cmdLine = "cmd.exe /d /s /c ""set PATH=$nodeDir;%PATH% && ""$nodeExe"" ""$cliJs"" serve --port $Port --no-pair --local >> ""$OutLog"" 2>> ""$ErrLog"""""
  $startup = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }
  $created = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = $cmdLine
    CurrentDirectory = $RepoRoot
    ProcessStartupInformation = $startup
  } -ErrorAction SilentlyContinue
  if (-not $created -or $created.ReturnValue -ne 0) {
    Start-Process -FilePath $nodeExe `
      -ArgumentList @($cliJs, "serve", "--port", "$Port", "--no-pair", "--local") `
      -WorkingDirectory $RepoRoot `
      -WindowStyle Hidden `
      -RedirectStandardOutput $OutLog `
      -RedirectStandardError $ErrLog | Out-Null
  }

  $deadline = (Get-Date).AddSeconds(20)
  $ready = $false
  while ((Get-Date) -lt $deadline) {
    $check = Get-ServerHealth
    if ($check -and $check.static -eq $true -and (Get-BigmanListener)) {
      $ready = $true
      break
    }
    Start-Sleep -Milliseconds 250
  }
  if (-not $ready) {
    throw "Bigman Bot did not become ready on port $Port. Check logs at $ErrLog"
  }

  if (-not $NoBrowser) {
    Open-BigmanBrowser -NodeExe $nodeExe -CliJs $cliJs
  }
  Write-Output "Bigman Bot started in background at http://127.0.0.1:$Port/"
}

switch ($Action) {
  "start" {
    Start-BigmanServer
  }
  "stop" {
    Stop-BigmanServer
    Write-Output "Bigman Bot stopped."
  }
  "restart" {
    Stop-BigmanServer
    Start-BigmanServer
  }
  "pair" {
    $nodeExe = Resolve-Node24
    $cliJs = Join-Path $RepoRoot "dist-server\openmausbot.js"
    Open-BigmanBrowser -NodeExe $nodeExe -CliJs $cliJs
  }
  "status" {
    $h = Get-ServerHealth
    $auto = Test-Path $StartupVbs
    if ($h) {
      Write-Output "Status: RUNNING (PID $($h.pid), static=$($h.static)) at http://127.0.0.1:$Port/ | AutoStart=$auto"
    } else {
      Write-Output "Status: STOPPED | AutoStart=$auto"
    }
  }
  "autostart-on" {
    $scriptPath = Join-Path $RepoRoot "scripts\windows-local.ps1"
    $vbs = "CreateObject(""WScript.Shell"").Run ""powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """"$scriptPath"""" start -NoBrowser"", 0, False"
    Set-Content -Path $StartupVbs -Value $vbs -Encoding ASCII
    Write-Output "Enabled Windows login auto-start: $StartupVbs"
  }
  "autostart-off" {
    if (Test-Path $StartupVbs) { Remove-Item -Force $StartupVbs }
    Write-Output "Disabled Windows login auto-start."
  }
  "desktop-shortcut" {
    $DesktopLnk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Bigman Bot.lnk"
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($DesktopLnk)
    $sc.TargetPath = "wscript.exe"
    $sc.Arguments = """$LauncherVbs"""
    $sc.WorkingDirectory = $RepoRoot
    $sc.Description = "Mo Bigman Bot (Chay ngam Web UI)"
    $ico = Join-Path $RepoRoot "build\icon.ico"
    if (Test-Path $ico) { $sc.IconLocation = $ico }
    $sc.Save()
    Write-Output "Created Desktop shortcut: $DesktopLnk"
  }
}
