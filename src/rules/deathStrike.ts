import type { PC } from '../types.ts'
import { subclassOf } from './classAccess.ts'
import { classStage } from './classState.ts'

export const canDeathStrike = (pc: PC) => subclassOf(pc, 'assassin') === 'Gilda dei Carnefici' && classStage(pc, 'assassin') !== 'foundation'
