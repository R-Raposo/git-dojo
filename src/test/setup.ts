import '@testing-library/jest-dom/vitest'
import { beforeEach } from 'vitest'

// Create an in-memory localStorage implementation for consistent test behavior
const data: Record<string, string> = {}

const memoryStorage = {
  getItem(key: string): string | null {
    return data[key] ?? null
  },
  setItem(key: string, value: string): void {
    data[key] = String(value)
  },
  removeItem(key: string): void {
    delete data[key]
  },
  clear(): void {
    for (const key in data) {
      delete data[key]
    }
  },
  key(index: number): string | null {
    const keys = Object.keys(data)
    return keys[index] ?? null
  },
  get length(): number {
    return Object.keys(data).length
  },
}

Object.defineProperty(window, 'localStorage', {
  value: memoryStorage,
  writable: true,
})

// Ensure localStorage is cleared before each test
beforeEach(() => {
  window.localStorage.clear()
})
