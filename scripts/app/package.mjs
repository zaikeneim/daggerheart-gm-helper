import { cpSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { dependencyNotices } from './notices.mjs'

export function launchers(platform) {
  if (platform === 'win32') return { 'Avvia Cuore della Tavola.cmd': '@echo off\r\n"%~dp0runtime\\node.exe" "%~dp0server.mjs" --open\r\nif errorlevel 1 pause\r\n' }
  if (!['darwin', 'linux'].includes(platform)) throw new Error('Piattaforma non supportata.')
  return { [platform === 'darwin' ? 'Avvia Cuore della Tavola.command' : 'Avvia Cuore della Tavola.sh']: '#!/bin/sh\nset -eu\napp_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\nexec "$app_dir/runtime/node" "$app_dir/server.mjs" --open\n' }
}

/** Rifiuta risorse estranee o link: un PDF privato copiato per errore in public non deve finire nel rilascio. */
export function verifyDistribution(folder) {
  if (lstatSync(folder).isSymbolicLink() || !lstatSync(folder).isDirectory()) throw new Error('Link o radice della distribuzione non valida.')
  const allowed = new Set(['.html', '.js', '.mjs', '.css', '.png', '.svg', '.ico', '.webmanifest', '.woff2', '.wasm', '.txt', '.md'])
  const walk = (path) => {
    for (const name of readdirSync(path)) {
      const file = join(path, name), info = lstatSync(file)
      if (info.isSymbolicLink()) throw new Error(`Link non distribuibile: ${relative(folder, file)}`)
      if (info.isDirectory()) walk(file)
      else {
        const path = relative(folder, file).replaceAll('\\', '/')
        const ocrModel = /^ocr\/tessdata-fast-4\.1\.0\/(?:eng|ita)\.traineddata\.gz$/.test(path)
        if (!info.isFile() || name.startsWith('.') || (!allowed.has(extname(name).toLowerCase()) && !ocrModel)) throw new Error(`File non previsto nella distribuzione: ${path}`)
      }
    }
  }
  walk(folder)
  for (const required of ['index.html', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) if (!existsSync(join(folder, required))) throw new Error(`Build incompleta: ${required}`)
}

export async function nodeLicense() {
  const url = `https://raw.githubusercontent.com/nodejs/node/${process.version}/LICENSE`
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`Licenza del runtime non disponibile: ${response.status} ${url}`)
  const text = await response.text()
  if (!text.includes('Node.js') || !text.includes('Permission is hereby granted')) throw new Error('Licenza Node.js non riconosciuta.')
  return text
}

/** Pacchetto nativo della macchina di build; nessuna compilazione incrociata simulata. */
export async function createBundle({ projectRoot, output, runtimeLicense }) {
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Serve Node.js 24 LTS o successivo.')
  const dist = join(projectRoot, 'dist')
  verifyDistribution(dist)
  const destination = resolve(output)
  if (existsSync(destination) || existsSync(`${destination}.tar.gz`)) throw new Error('Destinazione già esistente: scegli un percorso nuovo per conservare il pacchetto precedente.')
  mkdirSync(dirname(destination), { recursive: true })
  const staging = mkdtempSync(join(dirname(destination), '.cuore-package-'))
  try {
    cpSync(dist, join(staging, 'app'), { recursive: true })
    cpSync(join(projectRoot, 'scripts/app/server.mjs'), join(staging, 'server.mjs'))
    mkdirSync(join(staging, 'runtime'))
    const binary = join(staging, 'runtime', process.platform === 'win32' ? 'node.exe' : 'node')
    cpSync(process.execPath, binary)
    chmodSync(binary, 0o755)
    writeFileSync(join(staging, 'runtime', 'LICENSE.txt'), runtimeLicense ?? await nodeLicense())
    writeFileSync(join(staging, 'app', 'THIRD_PARTY_NOTICES.txt'), dependencyNotices(projectRoot))
    for (const name of ['RIGHTS.md', 'NOTICE.md', 'LICENSE']) if (existsSync(join(projectRoot, name))) cpSync(join(projectRoot, name), join(staging, name))
    if (!existsSync(join(staging, 'RIGHTS.md'))) throw new Error('Manca la documentazione sui diritti.')
    for (const [name, text] of Object.entries(launchers(process.platform))) { writeFileSync(join(staging, name), text); chmodSync(join(staging, name), 0o755) }
    writeFileSync(join(staging, 'BUILD.json'), JSON.stringify({ application: 'Cuore della Tavola', node: process.version, platform: process.platform, arch: process.arch, license: 'Vedi RIGHTS.md; pubblicazione soggetta alla verifica del formato.' }, null, 2))
    writeFileSync(join(staging, 'LEGGIMI.txt'), 'Cuore della Tavola\n\n1. Estrai tutta la cartella; non separare runtime, app e server.\n2. Avvia lo script per il tuo sistema. Su Linux: sh "Avvia Cuore della Tavola.sh". Su macOS: apri il file .command (se necessario, chmod +x sul file).\n3. In un profilo normale Chrome/Edge scegli Installa app; in Safari 17+ su macOS 14 Sonoma o successivo: File > Aggiungi al Dock.\n\nI dati restano nel browser, su http://localhost:47821/. Cambiare browser richiede backup completo e ripristino. La disinstallazione della PWA non è un comando di cancellazione delle campagne.\nAggiornamento: chiudi il vecchio server con Ctrl+C, avvia il nuovo pacchetto e accetta Aggiorna.\n\nPrima di pubblicare o ridistribuire: leggi RIGHTS.md. Questo pacchetto non costituisce autorizzazione del titolare dei diritti di gioco.\n')
    renameSync(staging, destination)
  } catch (error) {
    if (dirname(staging) === dirname(destination)) rmSync(staging, { recursive: true, force: true })
    throw error
  }
  return destination
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { out: { type: 'string', default: `release/cuore-della-tavola-${process.platform}-${process.arch}` } } })
    const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
    const destination = await createBundle({ projectRoot, output: values.out })
    const archive = `${destination}.tar.gz`
    const result = spawnSync('tar', ['-czf', archive, '-C', dirname(destination), basename(destination)], { stdio: 'inherit', windowsHide: true })
    if (result.error || result.status !== 0) throw new Error('Archivio non creato: serve tar. La cartella verificabile è conservata.')
    console.log(archive)
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
