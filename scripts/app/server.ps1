<#
  Server locale di Cuore della Tavola installata.

  Serve i file dell'app su http://localhost:<Porta>/ e risponde solo a questo PC. Usa soltanto
  PowerShell e .NET di Windows: niente Node, niente cartella del progetto.

  -Apri          apre la finestra dell'app (Edge in modalità app, altrimenti il browser predefinito);
                 se il server è già acceso apre solo la finestra.
  -MinutiInattivo  si chiude da solo dopo tanti minuti senza richieste (0 = mai). L'app continua a
                 funzionare dalla cache del service worker; al prossimo avvio controlla gli aggiornamenti.

  I dati della campagna non passano di qui: restano nel browser, legati all'indirizzo
  http://localhost:<Porta>. Per questo la porta resta sempre la stessa.
#>
param(
  [int]$Porta = 47821,
  [string]$Cartella = (Join-Path $PSScriptRoot 'app'),
  [double]$MinutiInattivo = 10,
  [switch]$Apri
)

$ErrorActionPreference = 'Stop'
$indirizzo = "http://localhost:$Porta/"

function Show-Problem([string]$testo) {
  if ($Apri) {
    Add-Type -AssemblyName System.Windows.Forms
    [void][System.Windows.Forms.MessageBox]::Show($testo, 'Cuore della Tavola')
  } else {
    [Console]::Error.WriteLine($testo)
  }
}

function Open-App {
  $edge = @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA) |
    Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'Microsoft\Edge\Application\msedge.exe' } |
    Where-Object { Test-Path $_ } |
    Select-Object -First 1
  if ($edge) { Start-Process -FilePath $edge -ArgumentList "--app=$indirizzo" }
  else { Start-Process $indirizzo }
}

function Test-OwnServer {
  try {
    $risposta = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 -Uri ($indirizzo + 'manifest.webmanifest')
    # Windows PowerShell restituisce byte per i tipi che non riconosce come testo, come il manifest
    return [Text.Encoding]::UTF8.GetString($risposta.RawContentStream.ToArray()) -match 'Cuore della Tavola'
  } catch {
    return $false
  }
}

if (-not (Test-Path -LiteralPath (Join-Path $Cartella 'index.html'))) {
  Show-Problem "Mancano i file dell'app in $Cartella. Reinstalla Cuore della Tavola dalla cartella del progetto."
  exit 1
}

$radice = [IO.Path]::GetFullPath($Cartella).TrimEnd('\') + '\'
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($indirizzo)
$listener.Prefixes.Add("http://127.0.0.1:$Porta/")
try {
  $listener.Start()
} catch {
  if (Test-OwnServer) {
    if ($Apri) { Open-App }
    exit 0
  }
  Show-Problem "La porta $Porta è usata da un altro programma: Cuore della Tavola non può partire. Chiudi quel programma e riprova."
  exit 1
}

$tipi = @{
  '.html' = 'text/html; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'
  '.mjs' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.map' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.txt' = 'text/plain; charset=utf-8'
  '.svg' = 'image/svg+xml'
  '.png' = 'image/png'
  '.jpg' = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.gif' = 'image/gif'
  '.ico' = 'image/x-icon'
  '.woff' = 'font/woff'
  '.woff2' = 'font/woff2'
  '.wasm' = 'application/wasm'
}

function Send-Status($risposta, [int]$codice) {
  $risposta.StatusCode = $codice
  $risposta.ContentLength64 = 0
}

function Send-Request($contesto) {
  $risposta = $contesto.Response
  try {
    $richiesta = $contesto.Request
    if (-not [System.Net.IPAddress]::IsLoopback($richiesta.RemoteEndPoint.Address)) { Send-Status $risposta 403; return }
    if ($richiesta.HttpMethod -ne 'GET' -and $richiesta.HttpMethod -ne 'HEAD') { Send-Status $risposta 405; return }
    $relativo = [Uri]::UnescapeDataString($richiesta.Url.AbsolutePath).TrimStart('/')
    if ($relativo -eq '' -or $relativo.EndsWith('/')) { $relativo += 'index.html' }
    try {
      $percorso = [IO.Path]::GetFullPath((Join-Path $radice $relativo))
    } catch {
      Send-Status $risposta 400
      return
    }
    # niente file fuori dalla cartella dell'app, comunque sia scritto l'indirizzo
    if (-not $percorso.StartsWith($radice, [StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($percorso)) {
      Send-Status $risposta 404
      return
    }
    $tipo = $tipi[[IO.Path]::GetExtension($percorso).ToLowerInvariant()]
    if (-not $tipo) { $tipo = 'application/octet-stream' }
    $risposta.ContentType = $tipo
    $risposta.Headers.Add('X-Content-Type-Options', 'nosniff')
    # i file con l'hash nel nome non cambiano mai; il resto si ricontrolla a ogni avvio
    if ($relativo.StartsWith('assets/')) { $risposta.Headers.Add('Cache-Control', 'public, max-age=31536000, immutable') }
    else { $risposta.Headers.Add('Cache-Control', 'no-cache') }
    $byte = [IO.File]::ReadAllBytes($percorso)
    $risposta.ContentLength64 = $byte.Length
    if ($richiesta.HttpMethod -eq 'GET') { $risposta.OutputStream.Write($byte, 0, $byte.Length) }
  } catch {
    # richiesta interrotta dal browser: si passa alla successiva
  } finally {
    try { $risposta.Close() } catch { }
  }
}

if ($Apri) { Open-App }

$ultima = Get-Date
try {
  while ($true) {
    $attesa = $listener.GetContextAsync()
    while (-not $attesa.Wait(1000)) {
      if ($MinutiInattivo -gt 0 -and ((Get-Date) - $ultima).TotalMinutes -ge $MinutiInattivo) { return }
    }
    $ultima = Get-Date
    Send-Request $attesa.Result
  }
} finally {
  $listener.Close()
}
