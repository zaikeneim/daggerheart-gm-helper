import type { ProfilerOnRenderCallback } from 'react'

export interface TableProfileCommit { id: string; phase: string; duration: number; baseDuration: number; start: number; commit: number }
declare global { interface Window { __tableProfile?: TableProfileCommit[] } }

export const recordTableCommit: ProfilerOnRenderCallback = (id, phase, duration, baseDuration, start, commit) => {
  const commits = window.__tableProfile ??= []
  commits.push({ id, phase, duration, baseDuration, start, commit })
  if (commits.length > 10_000) commits.splice(0, commits.length - 10_000)
}
