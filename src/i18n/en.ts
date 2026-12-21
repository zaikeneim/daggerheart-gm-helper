/**
 * Dizionario inglese: chiave = testo italiano dell'interfaccia. Le voci stanno in un file per area dentro `en/`; il
 * test del dizionario controlla che ogni `t('…')` abbia la sua voce, che non restino voci inutili e che due aree non
 * traducano lo stesso testo in modi diversi.
 */
import { COMMON_EN } from './en/common.ts'
import { DATA_EN } from './en/data.ts'
import { SESSION_EN } from './en/session.ts'
import { PC_EN } from './en/pc.ts'
import { SHELL_EN } from './en/shell.ts'
import { RULES_EN } from './en/rules.ts'
import { COMPENDIUM_EN } from './en/compendium.ts'
import { TABLE_EN } from './en/table.ts'
import { CAMPAIGN_EN } from './en/campaign.ts'

export type Translation = string | { one: string; other: string }

export const EN_PARTS: Record<string, Record<string, Translation>> = {
  common: COMMON_EN,
  data: DATA_EN,
  shell: SHELL_EN,
  session: SESSION_EN,
  pc: PC_EN,
  rules: RULES_EN,
  compendium: COMPENDIUM_EN,
  table: TABLE_EN,
  campaign: CAMPAIGN_EN,
}

export const EN: Record<string, Translation> = Object.assign({}, ...Object.values(EN_PARTS))
