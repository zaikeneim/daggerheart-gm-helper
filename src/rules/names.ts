import { NAME_END, NAME_MIDDLE, NAME_START, SURNAMES } from '../data/narrative.ts'
import { pick } from '../utils.ts'

export function randomName(): string {
  return `${pick(NAME_START)}${pick(NAME_MIDDLE)}${pick(NAME_END)} ${pick(SURNAMES)}`
}
