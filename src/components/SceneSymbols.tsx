import { SCENE_NOTE_VISUALS } from '../data/sceneSymbols.ts'
import { Icon } from './ui/Icon.tsx'

export function SceneSymbol({ visual }: { visual: Pick<(typeof SCENE_NOTE_VISUALS)[number], 'icon' | 'color'> }) {
  return <span className="scene-symbol" data-icon={visual.icon} aria-hidden="true" style={{ color: visual.color }}><Icon name={visual.icon} /></span>
}

export function SceneLegend() {
  return (
    <div className="scene-legend">
      {SCENE_NOTE_VISUALS.map((item) => (
        <div key={item.label} className="scene-legend-item">
          <SceneSymbol visual={item} />
          <div><b>{item.label}</b><small>{item.description}</small></div>
        </div>
      ))}
    </div>
  )
}
