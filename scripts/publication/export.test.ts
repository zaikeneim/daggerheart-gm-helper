import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { exportSources, publicSourcePath } from './export.mjs'

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'cuore-export-'))
  const result = spawnSync('git', ['init', '-q'], { cwd: root, windowsHide: true })
  if (result.status !== 0) throw new Error('git init di prova fallito')
  mkdirSync(join(root, 'src'))
  for (const [file, text] of Object.entries({ 'README.md': 'Prova', 'RIGHTS.md': 'Permessi da verificare', 'package.json': '{}', 'src/example.ts': 'export const value = 1' })) writeFileSync(join(root, file), text)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

it('esporta modifiche e file nuovi senza Git, agenti o documenti interni', () => {
  mkdirSync(join(root, '.claude')); writeFileSync(join(root, '.claude', 'private.json'), '{}')
  mkdirSync(join(root, 'docs', 'plans'), { recursive: true }); writeFileSync(join(root, 'docs', 'plans', 'interno.md'), 'privato')
  const output = join(root, 'release', 'sorgenti')
  expect(exportSources(root, output).files).toBe(4)
  expect(readFileSync(join(output, 'src', 'example.ts'), 'utf8')).toContain('value = 1')
  expect(existsSync(join(output, '.git'))).toBe(false)
  expect(existsSync(join(output, '.claude'))).toBe(false)
  expect(existsSync(join(output, 'docs', 'plans'))).toBe(false)
  expect(readFileSync(join(output, 'PUBLICATION_STATUS.md'), 'utf8')).toContain('non ancora autorizzata')
  expect(() => exportSources(root, output)).toThrow('esiste già')
})

it('blocca credenziali e non lascia copie parziali', () => {
  writeFileSync(join(root, 'src', 'example.ts'), ['ghp_', 'x'.repeat(36)].join(''))
  const output = join(root, 'release', 'sorgenti')
  expect(() => exportSources(root, output)).toThrow('Possibile credenziale')
  expect(existsSync(output)).toBe(false)
})

it('esporta i modelli OCR autorizzati e rifiuta un archivio sostituito allo stesso percorso', () => {
  const model = 'public/ocr/tessdata-fast-4.1.0/ita.traineddata.gz'
  const original = readFileSync(new URL(`../../${model}`, import.meta.url))
  mkdirSync(join(root, 'public', 'ocr', 'tessdata-fast-4.1.0'), { recursive: true })
  writeFileSync(join(root, model), original)
  const output = join(root, 'release', 'modello')
  exportSources(root, output)
  expect(readFileSync(join(output, model))).toEqual(original)
  writeFileSync(join(root, model), 'archivio privato')
  expect(() => exportSources(root, join(root, 'release', 'sostituito'))).toThrow('Modello OCR diverso dall’originale')
  expect(publicSourcePath('public/ocr/tessdata-fast-4.1.0/privato.gz')).toBe(false)
})

it('esporta esattamente i byte validati anche se il sorgente cambia dopo la lettura', () => {
  const output = join(root, 'release', 'sorgenti')
  const probe = `import fs from 'node:fs'; import {syncBuiltinESMExports} from 'node:module'; import {join} from 'node:path'; const target=join(process.argv[2],'src','example.ts'); const read=fs.readFileSync; fs.readFileSync=(...args)=>{const value=read(...args); if(String(args[0])===target)fs.writeFileSync(target,['ghp_','x'.repeat(36)].join(''));return value;}; syncBuiltinESMExports(); const {exportSources}=await import(process.argv[1]);exportSources(process.argv[2],process.argv[3]);`
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', probe, new URL('./export.mjs', import.meta.url).href, root, output], { encoding: 'utf8', windowsHide: true })
  expect(result.status, result.stderr).toBe(0)
  expect(readFileSync(join(output, 'src', 'example.ts'), 'utf8')).toBe('export const value = 1')
  expect(readFileSync(join(root, 'src', 'example.ts'), 'utf8')).toContain('ghp_')
})

it('nega destinazioni esterne e link in sorgenti o destinazione', () => {
  expect(() => exportSources(root, join(root, '..', 'external'))).toThrow('sottocartella')
  const outside = mkdtempSync(join(tmpdir(), 'cuore-outside-'))
  try {
    symlinkSync(outside, join(root, 'release'), 'junction')
    expect(() => exportSources(root, join(root, 'release', 'copy'))).toThrow('link simbolici')
    rmSync(join(root, 'release'), { recursive: true, force: true })
    symlinkSync(outside, join(root, 'src', 'linked'), 'junction')
    writeFileSync(join(outside, 'example.ts'), 'non copiare')
    expect(() => exportSources(root, join(root, 'release', 'copy'))).toThrow('Link non esportabile')
  } finally {
    rmSync(join(root, 'src', 'linked'), { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

it.each(['.env', 'src/manuale.pdf', '.git/config', '.claude/launch.json', 'docs/audits/interno.md', 'public/registrazione.wav', 'public/backup.json', 'src/key.pem'])('esclude %s', (path) => expect(publicSourcePath(path)).toBe(false))
