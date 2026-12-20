// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { pcStats } from '../../rules/equipment.ts'
import { stripImportedText } from '../../rules/pcSheet.ts'
import { hopeMax, newPc, useStore } from '../../store/useStore.ts'
import type { Beastform, PC } from '../../types.ts'
import { DialogHost } from '../ui/DialogHost.tsx'
import { BeastformModal } from './BeastformModal.tsx'
import { ClassQuick } from './ClassQuick.tsx'
import { ClassToolsPanel } from './ClassToolsPanel.tsx'

// forme inventate: nessun testo del manuale
const frog: Beastform = {
  id: 'imp-beastform-saltatore',
  source: 'import',
  name: 'Saltatore di Palude',
  tier: 1,
  examples: 'Rana, Rospo',
  trait: 'agility',
  traitBonus: 1,
  evasion: 2,
  attack: { range: 'Melee', trait: 'agility', damage: 'd4', damageType: 'phy' },
  advantages: ['saltare', 'nuotare'],
  features: [
    { name: 'Lingua Lunga', text: 'Afferrate un oggetto a distanza Prossima.' },
    { name: 'Delicato', text: 'Con un danno Maggiore o più grave abbandonate la forma.' },
  ],
  kind: 'standard',
}
const boar: Beastform = { ...frog, id: 'imp-beastform-cinghiale', name: 'Cinghiale Testardo', tier: 2, trait: 'strength', traitBonus: 2, evasion: 1, features: [{ name: 'Cotenna Dura', text: 'Guadagnate bonus +2 alle soglie di danno.' }] }

const druid = (): PC => ({ ...newPc(), id: 'd1', name: 'Selva', classId: 'druid', subclass: 'Custode degli Elementi', level: 1 })
const ranger = (): PC => ({ ...newPc(), id: 'r1', name: 'Orsa', classId: 'ranger', subclass: 'Ferale', level: 3 })
const current = (id: string) => useStore.getState().pcs.find((p) => p.id === id)!
/** Come nell'app: il PG arriva sempre aggiornato dallo store */
function LiveQuick({ id }: { id: string }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === id)!)
  return <ClassQuick pc={pc} />
}
function LivePanel({ id }: { id: string }) {
  const pc = useStore((s) => s.pcs.find((p) => p.id === id)!)
  return <ClassToolsPanel pc={pc} />
}

beforeEach(() => {
  useStore.getState().resetAll()
  useStore.setState({ beastforms: [frog, boar], pcs: [druid(), ranger()] })
})
afterEach(cleanup)

describe('Forma Bestiale al tavolo', () => {
  it('un costo in Stress richiede caselle libere e non trabocca in PF', () => {
    useStore.getState().updatePc('d1', { stressMarked: current('d1').stressMax })
    render(<BeastformModal pc={current('d1')} onClose={() => undefined} />)
    expect((screen.getByRole('button', { name: 'Trasformati' }) as HTMLButtonElement).disabled).toBe(true)
    expect(current('d1').hpMarked).toBe(0)
    expect(current('d1').beastform).toBeUndefined()
  })

  it('la Forma Bestiale acquisita tramite multiclasse non concede il privilegio della Speranza', () => {
    const p = { ...newPc(), id: 'm1', level: 5, multiclass: { classId: 'druid' as const, subclass: 'Custode degli Elementi', spellcastTrait: 'instinct' as const } }
    useStore.setState({ pcs: [p] })
    render(<BeastformModal pc={p} onClose={() => undefined} />)
    expect(screen.queryAllByRole('option', { name: /Evoluzione/ })).toHaveLength(0)
  })

  it('si trasforma (1 Stress), le statistiche cambiano, abbandona la forma', async () => {
    const user = userEvent.setup()
    const evasionBefore = pcStats(current('d1')).evasion
    render(<BeastformModal pc={current('d1')} onClose={() => undefined} />)
    // rango 1: la forma di rango 2 non c'è
    expect(screen.queryByRole('radio', { name: /Cinghiale/ })).toBeNull()
    await user.click(screen.getByRole('radio', { name: /Saltatore di Palude/ }))
    await user.click(screen.getByRole('button', { name: 'Trasformati' }))
    const pc = current('d1')
    expect(pc.stressMarked).toBe(1)
    expect(pc.beastform).toMatchObject({ name: 'Saltatore di Palude', fragile: true })
    const stats = pcStats(pc)
    expect(stats.evasion).toBe(evasionBefore + 2)
    expect(stats.traits.agility).toBe(pc.traits.agility + 1)
    cleanup()

    render(<LiveQuick id="d1" />)
    await user.click(screen.getByText('Saltatore di Palude', { exact: true }))
    expect(screen.getByText(/Attacco:/).closest('small')?.textContent).toContain('Mischia, Agilità')
    await user.click(screen.getByRole('button', { name: 'Abbandona la forma' }))
    expect(current('d1').beastform).toBeNull()
  })

  it('Evoluzione: 3 Speranza invece dello Stress, e +1 al tratto scelto', async () => {
    const user = userEvent.setup()
    act(() => useStore.getState().updatePc('d1', { hope: 3 }))
    render(<BeastformModal pc={current('d1')} onClose={() => undefined} />)
    await user.selectOptions(screen.getByLabelText('Costo'), 'presence')
    await user.click(screen.getByRole('button', { name: 'Trasformati' }))
    expect(current('d1')).toMatchObject({ hope: 0, stressMarked: 0, beastform: { evolution: 'presence', traitBonuses: { agility: 1, presence: 1 } } })
  })

  it('all’ultimo PF la forma termina; nelle schede da condividere spariscono i testi del manuale', () => {
    act(() => useStore.getState().updatePc('d1', { beastform: { name: 'Saltatore di Palude', formIds: [frog.id], tier: 1, kind: 'standard', traitBonuses: { agility: 1 }, evasion: 2, attack: frog.attack, damageBonus: 0, thresholds: 0, advantages: frog.advantages, features: frog.features, fragile: true, since: 0 } }))
    const shared = stripImportedText(current('d1'))
    expect(shared.pc.beastform?.features.every((f) => f.text === '')).toBe(true)
    expect(shared.stripped).toContain(frog.id)
    act(() => useStore.getState().markPc('d1', 'hp', current('d1').hpMax, 'colpo'))
    expect(current('d1').beastform).toBeNull()
    expect(useStore.getState().log.some((l) => l.text.includes('esce dalla Forma Bestiale'))).toBe(true)
  })
})

describe('compagno del Ranger Ferale', () => {
  it('si crea, prende opzioni di livello, si ferisce ed esce di scena', async () => {
    const user = userEvent.setup()
    render(
      <>
        <LivePanel id="r1" />
        <DialogHost />
      </>,
    )
    await user.click(screen.getByRole('button', { name: 'Crea il compagno' }))
    await user.type(screen.getByLabelText('Nome'), 'Zanna')
    expect(screen.getByText(/Opzioni scelte 0 su 2 disponibili/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Aggiungi Resistente' }))
    await user.click(screen.getByRole('button', { name: 'Aggiungi Luce nell’Oscurità' }))
    expect(current('r1').companion).toMatchObject({ name: 'Zanna', upgrades: ['resilient', 'light'] })
    // Luce nell'Oscurità: una Speranza in più
    expect(hopeMax(current('r1'))).toBe(7)
    cleanup()

    render(<LiveQuick id="r1" />)
    const quick = screen.getByText('Zanna', { exact: true }).closest('.companion-quick') as HTMLElement
    expect(within(quick).getAllByRole('button', { name: /Stress di Zanna/ })).toHaveLength(4)
    // il tracciato del compagno dice a parole che è Stress, non solo col colore (WCAG 1.4.1)
    expect(within(quick).getByText('Stress 0/4')).toBeTruthy()
    for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'Colpito' }))
    expect(within(quick).getByText('Stress 4/4')).toBeTruthy()
    expect(screen.getByText('fuori scena fino al riposo')).toBeTruthy()
    expect(current('r1').companion).toMatchObject({ stressMarked: 4, away: true })
  })
})

describe('Forma Bestiale e compagno: danni e riposo', () => {
  it('una forma fragile termina con un danno Maggiore', async () => {
    const { PcDamageModal } = await import('../PcCard.tsx')
    const user = userEvent.setup()
    act(() => useStore.getState().updatePc('d1', { beastform: { name: 'Saltatore di Palude', formIds: [frog.id], tier: 1, kind: 'standard', traitBonuses: {}, evasion: 2, attack: null, damageBonus: 0, thresholds: 0, advantages: [], features: [], fragile: true, since: 0 } }))
    const stats = pcStats(current('d1'))
    render(<PcDamageModal pc={current('d1')} onClose={() => undefined} />)
    await user.type(screen.getByRole('spinbutton'), String(stats.major))
    const armor = screen.queryByRole('checkbox', { name: /Casella Armatura/ }) as HTMLInputElement | null
    if (armor?.checked) await user.click(armor)
    await user.click(screen.getByRole('button', { name: 'Applica' }))
    expect(current('d1').beastform).toBeNull()
  })

  it('il riposo riporta il compagno e gli toglie lo Stress che toglie il PG', async () => {
    const { RestModal } = await import('../RestModal.tsx')
    const user = userEvent.setup()
    act(() =>
      useStore.getState().updatePc('r1', {
        stressMarked: 2,
        companion: { name: 'Zanna', species: 'lupo', experiences: [], attack: '', damageType: 'phy', stressMarked: 3, upgrades: [], viciousDie: 0, away: true },
      }),
    )
    render(<RestModal onClose={() => undefined} />)
    await user.click(screen.getByRole('button', { name: 'Applica il riposo' }))
    const c = current('r1').companion!
    expect(c.away).toBe(false)
    // torna con 1 Stress recuperato, più quelli tolti dal PG con «Rimuovere Stress»
    expect(c.stressMarked).toBeLessThan(2)
  })
})
