import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const ROOT_FILES = new Set(['README.md', 'RIGHTS.md', 'NOTICE.md', 'LICENSE', 'package.json', 'package-lock.json', 'index.html', 'vite.config.ts', 'vitest.config.ts', 'playwright.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'tsconfig.e2e.json', '.gitignore', '.oxlintrc.json', 'Installa Cuore della Tavola.cmd', 'Avvia Cuore della Tavola.cmd'])
const USER_DOCS = new Set(['docs/background-questions.md', 'docs/mixed-heritage-choices.md', 'docs/permission-request.md', 'docs/installazione.md'])
const SECRET = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bAKIA[A-Z0-9]{16}\b|\bsk-(?:proj-)?[A-Za-z0-9_-]{40,}\b/
const OCR_MODELS = new Map([
  ['public/ocr/tessdata-fast-4.1.0/eng.traineddata.gz', 'b130d16b69e3888bc099133991a50a5b50e1da0e3ff6ca31a5496fab0fb386c3'],
  ['public/ocr/tessdata-fast-4.1.0/ita.traineddata.gz', '3457bc424f0e02ffc01f4f82832613bffb1458b6d2ebdd87cfaa7741e4cf7670'],
])

export function publicSourcePath(path) {
  if (path.split('/').some((part) => ['.git', '.agents', '.codex', '.claude', '.gitnexus', 'node_modules', 'dist', 'tmp', 'release'].includes(part))) return false
  if (OCR_MODELS.has(path)) return true
  if (/\.(pdf|docx?|zip|tar|gz|mp3|mp4|wav|pem|key|p12|pfx)$/i.test(path) || /(^|\/)\.env($|\.)/.test(path) || /\.local($|\.)/.test(path)) return false
  if (ROOT_FILES.has(path) || USER_DOCS.has(path)) return true
  return ['src/', 'build/', 'scripts/app/', 'scripts/publication/', 'e2e/', '.github/workflows/'].some((prefix) => path.startsWith(prefix)) || /^public\/(favicon\.svg|icon-(192|512)\.png|cuore-della-tavola\.ico|manifest\.webmanifest|ocr-LICENSE\.txt)$/.test(path)
}

/** Esporta solo il worktree autorizzato, senza Git né storia; non cambia l'indice e non pubblica. */
export function exportSources(projectRoot, output) {
  const root = realpathSync(projectRoot), destination = resolve(output)
  const within = relative(root, destination)
  if (within === '' || within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) throw new Error('La copia deve essere in una sottocartella del progetto, per esempio release/sorgenti.')
  if (existsSync(destination)) throw new Error('La destinazione esiste già: non sovrascrivo una copia da revisionare.')
  let ancestor = root
  for (const part of within.split(sep).slice(0, -1)) {
    ancestor = join(ancestor, part)
    if (existsSync(ancestor) && lstatSync(ancestor).isSymbolicLink()) throw new Error('La destinazione non può attraversare link simbolici.')
  }
  const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', windowsHide: true })
  if (git.error || git.status !== 0) throw new Error('Inventario Git non leggibile.')
  const files = [...new Set(git.stdout.split('\0').filter((file) => file && publicSourcePath(file)))].sort()
  for (const required of ['package.json', 'RIGHTS.md', 'README.md']) if (!files.includes(required)) throw new Error(`Manca ${required}.`)
  mkdirSync(dirname(destination), { recursive: true })
  const staging = mkdtempSync(join(dirname(destination), '.cuore-source-'))
  try {
    for (const file of files) {
      const source = join(root, file)
      let segment = root
      for (const part of file.split('/')) { segment = join(segment, part); if (lstatSync(segment).isSymbolicLink()) throw new Error(`Link non esportabile: ${file}`) }
      if (!lstatSync(source).isFile()) throw new Error(`Risorsa non ordinaria: ${file}`)
      const bytes = readFileSync(source)
      const expectedModelHash = OCR_MODELS.get(file)
      if (expectedModelHash) {
        if (createHash('sha256').update(bytes).digest('hex') !== expectedModelHash) throw new Error(`Modello OCR diverso dall’originale: ${file}`)
      } else {
        if (SECRET.test(bytes.toString('utf8'))) throw new Error(`Possibile credenziale: ${file}. Nessuna copia pubblicabile generata.`)
        if (!['.png', '.ico'].includes(extname(file)) && /[A-Z]:\\Users\\[^\\\s]+\\/i.test(bytes.toString('utf8'))) throw new Error(`Percorso personale da revisionare: ${file}`)
      }
      mkdirSync(dirname(join(staging, file)), { recursive: true })
      writeFileSync(join(staging, file), bytes)
    }
    writeFileSync(join(staging, 'README.md'), '# Cuore della Tavola\n\nStrumento desktop indipendente per il GM, con personaggi, campagne, calendario, scontri e schermo giocatori.\n\nPrima di distribuire sorgenti o pacchetti: leggere [RIGHTS.md](RIGHTS.md) e [NOTICE.md](NOTICE.md). Questa copia tecnica non è un’autorizzazione del titolare dei diritti di gioco.\n\nInstallazione Windows, macOS e Linux: [guida](docs/installazione.md). Da sorgenti: Node.js 24 LTS+, `npm ci`, `npm run app:installa`; completare l’installazione PWA dal browser.\n\nVerifiche: `npm test`, `npm run lint`, `npm run build`, `npm run e2e`. I test browser usano Chromium sui runner; su Windows il valore predefinito locale è Edge.\n\nI pacchetti con runtime si preparano con `npm run app:pacchetto`. I dati delle campagne restano nel browser; non aggiungere manuali, backup o contenuti importati al repository.\n')
    writeFileSync(join(staging, 'PUBLICATION_STATUS.md'), '# Pubblicazione non ancora autorizzata\n\nCopia tecnica senza cronologia e dati locali. Leggere RIGHTS.md. Restano da risolvere la licenza del codice originale e il permesso per il formato software/contenuti di gioco. Non pubblicare questa copia come già approvata.\n')
    renameSync(staging, destination)
  } catch (error) {
    if (dirname(staging) === dirname(destination)) rmSync(staging, { recursive: true, force: true })
    throw error
  }
  return { directory: destination, files: files.length }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ options: { out: { type: 'string', default: 'release/sorgenti-da-revisionare' } } })
    console.log(exportSources(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), values.out))
  } catch (error) { console.error(error.message); process.exitCode = 1 }
}
