import { BIOMES, DAY_WEATHER, HISTORY, MOOD, RULERS, SECRETS, TASTES, TIMES_OF_DAY, TWISTS, WEATHER, type Biome } from '../data/places.ts'

type Rng = () => number

export interface PlaceSketch {
  name: string
  biome: Biome
  /** Paragrafo da leggere all'arrivo */
  arrival: string
  senses: { vista: string; udito: string; olfatto: string; tatto: string; gusto: string }
  weather: string
  time: string
  mood: string
  history: string
  ruler: string
  pois: string[]
  hazard: string
  secret: string
  twist: string
  /** Tre zone per uno scontro in questo luogo */
  zones: string[]
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function pickN<T>(list: T[], n: number, rng: Rng): T[] {
  return list
    .map((x) => [rng(), x] as const)
    .sort((a, b) => a[0] - b[0])
    .slice(0, n)
    .map(([, x]) => x)
}

export function buildPlace(biome: Biome, rng: Rng = Math.random, name?: string): PlaceSketch {
  const t = BIOMES[biome]
  const one = <T>(list: T[]) => list[Math.floor(rng() * list.length)]
  const placeName = name?.trim() || `${one(t.names[0])} ${one(t.names[1])}`
  const vista = one(t.sights)
  const udito = one(t.sounds)
  const olfatto = one(t.smells)
  const moment = one(TIMES_OF_DAY)
  const time = moment.time
  const weather = one(moment.day ? [...WEATHER, ...DAY_WEATHER] : WEATHER)
  const light = one(moment.light)
  return {
    name: placeName,
    biome,
    // "l’orecchio coglie" regge sia i suoni singolari sia quelli plurali
    arrival: `${cap(time)}, con ${light} e ${weather}. Arrivando a ${placeName} vedete ${vista}; l’orecchio coglie ${udito}, e l’aria sa di ${olfatto}.`,
    senses: { vista, udito, olfatto, tatto: one(t.touch), gusto: one(TASTES) },
    weather,
    time,
    mood: one(MOOD),
    history: one(HISTORY),
    ruler: one(RULERS),
    pois: pickN(t.poi, 3, rng),
    hazard: one(t.hazards),
    secret: one(SECRETS),
    twist: one(TWISTS),
    zones: pickN(t.zones, 3, rng),
  }
}

/** Testo completo per note o copia */
export function placeText(p: PlaceSketch): string {
  return [
    `# ${p.name}`,
    p.arrival,
    `Atmosfera: ${p.mood}. Storia: ${p.history}. Chi comanda: ${p.ruler}.`,
    `Sensi — vista: ${p.senses.vista}; udito: ${p.senses.udito}; olfatto: ${p.senses.olfatto}; tatto: ${p.senses.tatto}; gusto: ${p.senses.gusto}.`,
    `Punti d’interesse: ${p.pois.join('; ')}.`,
    `Pericolo: ${p.hazard}. Segreto (GM): ${p.secret}. Svolta: ${p.twist}.`,
    `Zone per uno scontro: ${p.zones.join(' · ')}.`,
  ].join('\n')
}
