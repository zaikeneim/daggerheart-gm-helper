import ts from 'typescript'
import { describe, expect, it } from 'vitest'

/**
 * confirm(), alert() e prompt() del browser bloccano la pagina, non seguono il tema e non si
 * leggono bene con lo screen reader: l'app usa confirmDialog, promptDialog e notify.
 */
const NATIVE = new Set(['confirm', 'alert', 'prompt'])

const FILES = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true })

function nativeCalls(path: string, code: string): number[] {
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  // una funzione del file con lo stesso nome (es. confirm() di un modulo) non è il dialogo del browser
  const local = new Set<string>()
  const collect = (node: ts.Node) => {
    if ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name && ts.isIdentifier(node.name)) local.add(node.name.text)
    ts.forEachChild(node, collect)
  }
  collect(source)
  const lines: number[] = []
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression
      const name = ts.isIdentifier(callee)
        ? !local.has(callee.text) && callee.text
        : ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === 'window' && callee.name.text
      if (name && NATIVE.has(name)) lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return lines
}

describe('dialoghi del browser', () => {
  it('nessun confirm, alert o prompt nativo nel codice dell’app', () => {
    const found = Object.entries(FILES).flatMap(([path, code]) => nativeCalls(path, code).map((line) => `${path}:${line}`))
    expect(found).toEqual([])
  })

  it('riconosce le chiamate da evitare e ignora le funzioni locali', () => {
    expect(nativeCalls('a.ts', "if (confirm('x')) alert('y'); window.prompt('z')")).toEqual([1, 1, 1])
    expect(nativeCalls('b.ts', 'function confirm() {}\nconfirm()')).toEqual([])
  })
})
