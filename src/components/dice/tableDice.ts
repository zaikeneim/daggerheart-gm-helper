import { create } from 'zustand'

const TABLE_DICE_KEY = 'dice-table-entry'
const useDicePreference = create<{ physical: boolean }>(() => {
  try { return { physical: localStorage.getItem(TABLE_DICE_KEY) === '1' } } catch { return { physical: false } }
})

export function useTableDice(): [boolean, (on: boolean) => void] {
  const physical = useDicePreference((state) => state.physical)
  return [physical, setTableDice]
}

function setTableDice(on: boolean) {
  useDicePreference.setState({ physical: on })
  try { localStorage.setItem(TABLE_DICE_KEY, on ? '1' : '0') } catch {
    // la preferenza non viene ricordata, nessun problema
  }
}
