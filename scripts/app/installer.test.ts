import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it.skipIf(process.platform !== 'win32')('installer Windows reale: installazione isolata e copia fallita conservano la versione precedente', () => {
  const destination = mkdtempSync(join(tmpdir(), 'cuore-installer-'))
  const script = join(import.meta.dirname, 'installa.ps1')
  try {
    const installed = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-Destinazione', destination, '-SoloFile'], { encoding: 'utf8', windowsHide: true })
    expect(installed.status, installed.stderr).toBe(0)
    expect(existsSync(join(destination, 'app', 'sw.js'))).toBe(true)
    expect(existsSync(join(destination, 'Cuore della Tavola.cmd'))).toBe(true)
    writeFileSync(join(destination, 'app', 'index.html'), 'VERSIONE_STABILE_DA_CONSERVARE')
    const quote = (text: string) => `'${text.replace(/'/g, "''")}'`
    const command = `function Copy-Item { [CmdletBinding()] param([string]$LiteralPath, [string]$Destination, [switch]$Recurse, [switch]$Force) if ($Destination.StartsWith($env:CUORE_TEST_DESTINATION, [StringComparison]::OrdinalIgnoreCase)) { throw 'Errore di copia simulato dal test' }; Microsoft.PowerShell.Management\\Copy-Item @PSBoundParameters }; & ${quote(script)} -Destinazione ${quote(destination)} -SoloFile`
    const failed = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], { encoding: 'utf8', windowsHide: true, env: { ...process.env, CUORE_TEST_DESTINATION: destination } })
    expect(failed.status).not.toBe(0)
    expect(failed.stderr).toContain('Errore di copia simulato dal test')
    expect(readFileSync(join(destination, 'app', 'index.html'), 'utf8')).toBe('VERSIONE_STABILE_DA_CONSERVARE')
  } finally {
    rmSync(destination, { recursive: true, force: true })
  }
}, 90_000)
