import { formatRoute } from '../router.ts'

export const url = (tab?: string) => formatRoute({ view: 'academy', tab })
export const entryUrl = (id: string) => url(`voce~${id}`)
