import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

/** Testi di licenza delle dipendenze browser di produzione; i moduli Node opzionali non vengono distribuiti. */
export function dependencyNotices(projectRoot) {
  const root = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'))
  const seen = new Set()
  const notices = []
  const visit = (name, from) => {
    let manifest
    try { manifest = createRequire(join(from, 'package.json')).resolve(`${name}/package.json`) }
    catch (error) { throw new Error(`Manifest non leggibile per ${name}: ${error.message}`) }
    const folder = dirname(manifest)
    if (seen.has(folder)) return
    seen.add(folder)
    const metadata = JSON.parse(readFileSync(manifest, 'utf8'))
    const files = readdirSync(folder).filter((file) => /^(licen[sc]e|notice|copying)(\..*)?$/i.test(file))
    if (metadata.name === 'is-url' && metadata.version === '1.2.4' && !files.length) {
      const notice = readFileSync(join(projectRoot, 'public', 'ocr-LICENSE.txt'), 'utf8')
      if (!notice.includes('is-url 1.2.4 (MIT)')) throw new Error('Licenza da verificare: is-url')
      notices.push('## is-url 1.2.4 (MIT)\n\nTesto originale in ocr-LICENSE.txt nella cartella app.')
      return
    }
    if (!files.length || typeof metadata.license !== 'string') throw new Error(`Licenza da verificare: ${metadata.name}`)
    notices.push(`## ${metadata.name} ${metadata.version} (${metadata.license})\n\n${files.sort().map((file) => `${file}\n\n${readFileSync(join(folder, file), 'utf8')}`).join('\n\n')}`)
    for (const dependency of Object.keys(metadata.dependencies ?? {})) {
      // Il worker browser usa fetch nativo e il postinstall serve solo durante l’installazione npm.
      if (metadata.name === 'tesseract.js' && ['node-fetch', 'opencollective-postinstall'].includes(dependency)) continue
      visit(dependency, folder)
    }
  }
  for (const name of Object.keys(root.dependencies ?? {})) visit(name, projectRoot)
  return `# Third-party notices\n\nDipendenze browser di produzione. I modelli OCR e i relativi avvisi sono documentati in ocr-LICENSE.txt. I testi qui riportati non concedono diritti sui contenuti di gioco.\n\n${notices.sort().join('\n\n---\n\n')}\n`
}
