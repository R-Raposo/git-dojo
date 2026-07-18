export interface Progress {
  completedLessonIds: string[]
  currentWorldId: string | null
}

export interface ProgressStore {
  getProgress(): Progress
  markLessonComplete(lessonId: string): void
  setCurrentWorld(worldId: string): void
}
