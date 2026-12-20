// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useId, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { TabList } from './Tabs.tsx'
import { tabPanel } from './tabPanel.ts'

afterEach(cleanup)

type K = 'a' | 'b' | 'c'
function Harness() {
  const id = useId()
  const [tab, setTab] = useState<K>('a')
  const tabs = [
    { key: 'a' as const, label: 'Alba' },
    { key: 'b' as const, label: 'Bosco' },
    { key: 'c' as const, label: 'Cripta' },
  ]
  return (
    <>
      <TabList id={id} tabs={tabs} active={tab} onSelect={setTab} label="Luoghi di prova" />
      <div {...tabPanel(id, tab)}>Contenuto {tab}</div>
    </>
  )
}

const focused = () => document.activeElement?.textContent

describe('TabList', () => {
  it('solo la scheda attiva nel Tab; frecce con ritorno, Home e Fine selezionano subito', async () => {
    render(<Harness />)
    const user = userEvent.setup()
    await user.tab()
    expect(focused()).toBe('Alba')
    await user.keyboard('{ArrowLeft}')
    expect(focused()).toBe('Cripta')
    expect(screen.getByRole('tab', { name: 'Cripta' }).getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('Alba')
    await user.keyboard('{End}')
    expect(focused()).toBe('Cripta')
    await user.keyboard('{Home}{ArrowRight}')
    expect(focused()).toBe('Bosco')
    expect(screen.getByRole('tabpanel', { name: 'Bosco' }).textContent).toBe('Contenuto b')
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, 0, -1])
    // dalla scheda il Tab va al contenuto, non alle altre schede
    await user.tab()
    expect(screen.getByRole('tablist', { name: 'Luoghi di prova' }).contains(document.activeElement)).toBe(false)
  })
})
