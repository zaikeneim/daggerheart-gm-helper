// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { HistoryMarkdown } from './HistoryMarkdown.tsx'

afterEach(cleanup)

describe('HistoryMarkdown', () => {
  it('renders headings, paragraphs, emphasis, lists, quotes and literal fenced code', () => {
    const { container } = render(<HistoryMarkdown text={'# Diario\n\nPrima **forte**, *piano*, __saldo__, _lieve_ e `1 < 2`.\nSeconda riga.\n\n- Uno\n- Due\n\n3. Terzo\n4. Quarto\n\n> ## Ricordo\n> Testo **citato**.\n\n```html\n<script>window.bad = true</script>\n**letterale**\n```'} />)
    expect(container.querySelector('h1')?.textContent).toBe('Diario')
    expect([...container.querySelectorAll('strong')].map((node) => node.textContent)).toEqual(['forte', 'saldo', 'citato'])
    expect([...container.querySelectorAll('em')].map((node) => node.textContent)).toEqual(['piano', 'lieve'])
    expect(container.querySelector('p')?.textContent).toContain('\nSeconda riga.')
    expect(container.querySelectorAll('ul > li')).toHaveLength(2)
    expect(container.querySelector('ol')?.getAttribute('start')).toBe('3')
    expect(container.querySelector('blockquote h2')?.textContent).toBe('Ricordo')
    expect(container.querySelector('pre code')?.textContent).toBe('<script>window.bad = true</script>\n**letterale**')
    expect(container.querySelector('script')).toBeNull()
  })

  it('allows explicit web, mail and safe fragment links without treating HTML as markup', () => {
    const { container } = render(<HistoryMarkdown text={'[Web](https://example.test/a(b)) [HTTP](http://example.test/) [Posta](mailto:gm@example.test) [Sezione](#capitolo-2) [**Etichetta**](HTTPS://example.test/)\n\n<img src="https://tracker.test/spy" onerror="alert(1)"> <script>alert(2)</script>'} />)
    expect([...container.querySelectorAll('a')].map((node) => node.getAttribute('href'))).toEqual(['https://example.test/a(b)', 'http://example.test/', 'mailto:gm@example.test', '#capitolo-2', 'HTTPS://example.test/'])
    expect(container.querySelector('a strong')?.textContent).toBe('Etichetta')
    expect(container.querySelectorAll('img, script')).toHaveLength(0)
    expect(container.textContent).toContain('<img src="https://tracker.test/spy" onerror="alert(1)">')
  })

  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<svg/onload=alert(1)>',
    'vbscript:msgbox(1)', '//tracker.test/spy', '/internal', '#/impostazioni',
    'java\tscript:alert(1)', 'https://example.test/\nscript', 'https://example.test/ x',
    'javascript&#58;alert(1)', 'https://',
  ])('keeps disallowed link destination inert: %s', (destination) => {
    const { container } = render(<HistoryMarkdown text={`[Apri](${destination})`} />)
    expect(container.querySelector('a')).toBeNull()
    expect(container.textContent).toContain('Apri')
    expect(container.querySelectorAll('script, iframe, img, svg')).toHaveLength(0)
  })

  it('never embeds Markdown images or raw executable attributes in server output', () => {
    const text = '![Mappa](https://tracker.test/map.png)\n\n<svg onload="alert(1)"></svg>\n\n[Attacco](javascript:alert(1))'
    const html = renderToStaticMarkup(<HistoryMarkdown text={text} />)
    expect(html).not.toContain('<img')
    expect(html).not.toContain('<svg')
    expect(html).not.toContain('href="javascript:')
    expect(html).toContain('![Mappa](https://tracker.test/map.png)')
    expect(html).toContain('&lt;svg onload=&quot;alert(1)&quot;&gt;')
  })

  it('preserves code, escaped formatting, ordinary underscores, CRLF and unclosed fences', () => {
    const { container } = render(<HistoryMarkdown text={'Valore_nome \\*letterale\\* e `**codice**`\r\n\r\n~~~\r\n# non titolo\r\n[no](https://example.test)'} />)
    expect(container.querySelector('p')?.textContent).toBe('Valore_nome *letterale* e **codice**')
    expect(container.querySelector('em')).toBeNull()
    expect(container.querySelector('pre code')?.textContent).toBe('# non titolo\n[no](https://example.test)')
    expect(container.querySelector('a')).toBeNull()
  })

  it('bounds deeply nested quotes and keeps an empty document empty', () => {
    const nested = renderToStaticMarkup(<HistoryMarkdown text={`${'> '.repeat(100)}Fine`} />)
    expect(nested.match(/<blockquote>/g)?.length).toBe(8)
    expect(nested).toContain('Fine')
    expect(renderToStaticMarkup(<HistoryMarkdown text={'\n\t\n'} />)).toBe('<div class="history-markdown rich"></div>')
  })

  it('renders pipe tables with alignment, inline formatting and keyboard scrolling', () => {
    const text = 'Probabilità del rito\n| Potenza | Solo | Gruppo |\n|:--|--:|:--:|\n| **Minore** | 91,7% | `92,5%` |\n| Media \\| Grande | 77,8% | 80,2% |\n\n---\n\n### Risultati'
    const { container, getByRole } = render(<HistoryMarkdown text={text} />)
    const table = getByRole('table')
    expect(table.querySelectorAll('thead th')).toHaveLength(3)
    expect(table.querySelector('th')?.getAttribute('scope')).toBe('col')
    expect(table.querySelectorAll('th')[1].style.textAlign).toBe('right')
    expect(table.querySelectorAll('th')[2].style.textAlign).toBe('center')
    expect(table.querySelector('td strong')?.textContent).toBe('Minore')
    expect(table.querySelector('td code')?.textContent).toBe('92,5%')
    expect(table.querySelectorAll('tbody tr')[1].querySelector('td')?.textContent).toBe('Media | Grande')
    expect(table.parentElement?.tabIndex).toBe(0)
    expect(table.parentElement?.classList.contains('table-wrap')).toBe(true)
    expect(container.querySelector('hr')).not.toBeNull()
    expect(getByRole('heading', { name: 'Risultati' })).not.toBeNull()
  })

  it('keeps malformed tables and fenced pipes literal, with inert cell contents', () => {
    const text = '| Un testo | con barre |\n| non è un separatore |\n\n```\n| A | B |\n|--|--|\n```\n\n| Nome | Testo |\n|--|--|\n| <img src="https://tracker.test/a"> | [Apri](javascript:alert(1)) |'
    const { container, getByRole } = render(<HistoryMarkdown text={text} />)
    expect(container.querySelectorAll('table')).toHaveLength(1)
    expect(container.querySelector('p')?.textContent).toContain('| non è un separatore |')
    expect(container.querySelector('pre code')?.textContent).toContain('|--|--|')
    expect(getByRole('table').textContent).toContain('<img src="https://tracker.test/a">')
    expect(container.querySelectorAll('img, script, a')).toHaveLength(0)
  })
})
