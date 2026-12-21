import { Profiler, type ReactNode } from 'react'
import { recordTableCommit } from './profile.ts'

/** Profilo locale opt-in. Identificatori statici e durate, senza dati di campagna. */
export function TableProfiler({ id, children }: { id: string; children: ReactNode }) {
  if (import.meta.env.MODE !== 'profiling') return children
  return <Profiler id={id} onRender={recordTableCommit}>{children}</Profiler>
}
