export interface Progress {
  completedLessonIds: string[]
}

export interface ProgressStore {
  getProgress(): Progress
  markLessonComplete(lessonId: string): void
}
