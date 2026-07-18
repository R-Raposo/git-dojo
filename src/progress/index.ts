import { createProgressStore } from './createProgressStore'

export type { Progress, ProgressStore } from './types'
export { createProgressStore }

const defaultStore = createProgressStore(window.localStorage)
export const getProgress = defaultStore.getProgress
export const markLessonComplete = defaultStore.markLessonComplete
export const setCurrentWorld = defaultStore.setCurrentWorld
