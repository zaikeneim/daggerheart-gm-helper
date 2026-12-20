import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/** Termini non ufficiali e il termine dell'edizione italiana da usare al loro posto */
const BANNED: [RegExp, string][] = [
  [/\bcountdowns?\b/i, 'conto alla rovescia'],
  [/\bcaveau\b/i, 'riserva'],
]

// i parser leggono testi in inglese e nelle edizioni del manuale, il dizionario inglese usa i termini inglesi: restano fuori dal controllo
const FILES = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./import/**', '!./i18n/en/**', '!./**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true })

function isModuleSpecifier(node: ts.Node): boolean {
  const parent = node.parent
  return (
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    (ts.isCallExpression(parent) && parent.expression.kind === ts.SyntaxKind.ImportKeyword) ||
    ts.isLiteralTypeNode(parent)
  )
}

/** Testi che possono finire sullo schermo: testo JSX, stringhe e parti di template */
function visibleTexts(path: string, code: string): { text: string; line: number }[] {
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: { text: string; line: number }[] = []
  const visit = (node: ts.Node) => {
    // Il secondo argomento del registro è il nome inglese usato per la ricerca bilingue.
    if (path.endsWith('/gameGlyphs.ts') && node.parent && ts.isCallExpression(node.parent)
      && node.parent.expression.getText(source) === 'glyph' && node.parent.arguments[1] === node) return
    let text: string | undefined
    if (ts.isJsxText(node)) text = node.text
    else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !isModuleSpecifier(node)) text = node.text
    else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) text = node.text
    // chiavi interne ("countdown", "ps-countdown"): una sola parola minuscola non è testo per l'utente
    if (text && text.trim() && !/^[a-z][\w-]*$/.test(text.trim())) {
      out.push({ text: text.trim(), line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1 })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return out
}

describe('termini dell’edizione italiana', () => {
  it('legge i testi di tutti i componenti', () => {
    expect(Object.keys(FILES).length).toBeGreaterThan(100)
    const texts = Object.entries(FILES).flatMap(([path, code]) => visibleTexts(path, code))
    expect(texts.some((t) => t.text.includes('Conti alla rovescia'))).toBe(true)
  })

  it('i testi visibili non usano termini non ufficiali', () => {
    const problems: string[] = []
    for (const [path, code] of Object.entries(FILES)) {
      for (const { text, line } of visibleTexts(path, code)) {
        for (const [re, official] of BANNED) {
          if (re.test(text)) problems.push(`${path}:${line} «${text.slice(0, 80)}» → usa «${official}»`)
        }
      }
    }
    expect(problems).toEqual([])
  })
})
