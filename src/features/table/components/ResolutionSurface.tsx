import type { ReactNode } from 'react'
import { Modal } from '../../../components/common.tsx'
import { hasOpenLayer } from '../../../components/ui/layers.ts'

/** I motori esistenti conservano la stessa forma anche quando ospitati nella console. */
export function ResolutionSurface({ inline, title, onClose, children, wide = false }: { inline: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  if (!inline) return <Modal title={title} onClose={onClose} wide={wide}>{children}</Modal>
  return <section className="stack table-resolution" aria-label={title} onKeyDown={(event) => {
    if (event.key === 'Escape' && !hasOpenLayer()) { event.stopPropagation(); onClose() }
  }}><h3>{title}</h3>{children}</section>
}
