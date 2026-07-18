import type { Progress, ProgressStore } from './types'

const STORAGE_KEY = 'git-game:progress'

function createEmptyProgress(): Progress {
  return { completedLessonIds: [], currentWorldId: null }
}

function isValidProgress(value: unknown): value is Progress {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    Array.isArray(candidate.completedLessonIds) &&
    candidate.completedLessonIds.every((id) => typeof id === 'string') &&
    (candidate.currentWorldId === null || typeof candidate.currentWorldId === 'string')
  )
}

export function createProgressStore(storage: Storage): ProgressStore {
  let usingFallback = false
  let fallbackProgress: Progress = createEmptyProgress()

  function loadProgress(): Progress {
    if (usingFallback) return fallbackProgress
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (raw === null) return createEmptyProgress()
      const parsed: unknown = JSON.parse(raw)
      if (!isValidProgress(parsed)) {
        usingFallback = true
        return fallbackProgress
      }
      return parsed
    } catch {
      usingFallback = true
      return fallbackProgress
    }
  }

  function saveProgress(progress: Progress): void {
    if (usingFallback) {
      fallbackProgress = progress
      return
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(progress))
    } catch {
      usingFallback = true
      fallbackProgress = progress
    }
  }

  return {
    getProgress: () => loadProgress(),
    markLessonComplete: (lessonId) => {
      const progress = loadProgress()
      if (progress.completedLessonIds.includes(lessonId)) return
      saveProgress({
        ...progress,
        completedLessonIds: [...progress.completedLessonIds, lessonId],
      })
    },
    setCurrentWorld: (worldId) => {
      saveProgress({ ...loadProgress(), currentWorldId: worldId })
    },
  }
}
