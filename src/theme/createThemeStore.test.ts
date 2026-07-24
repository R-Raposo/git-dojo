import { describe, expect, it } from 'vitest'
import { createThemeStore } from './createThemeStore'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size
    },
  }
}

function createThrowingStorage(): Storage {
  const fail = (): never => {
    throw new Error('storage unavailable')
  }
  return { getItem: fail, setItem: fail, removeItem: fail, clear: fail, key: fail, length: 0 }
}

function createStorageReturning(rawValue: string | null): Storage {
  return {
    getItem: () => rawValue,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    length: 0,
  }
}

describe('createThemeStore', () => {
  it('returns null from getTheme when nothing has been stored yet', () => {
    const store = createThemeStore(createMemoryStorage())
    expect(store.getTheme()).toBeNull()
  })

  it('persists a theme across a simulated reload (shared storage, fresh store instance)', () => {
    const storage = createMemoryStorage()
    const store1 = createThemeStore(storage)
    store1.setTheme('dark')

    const store2 = createThemeStore(storage)
    expect(store2.getTheme()).toBe('dark')
  })

  it('falls back to null when storage.getItem throws, without throwing', () => {
    const store = createThemeStore(createThrowingStorage())
    expect(() => store.getTheme()).not.toThrow()
    expect(store.getTheme()).toBeNull()
  })

  it('does not throw when storage.setItem throws', () => {
    const store = createThemeStore(createThrowingStorage())
    expect(() => store.setTheme('dark')).not.toThrow()
  })

  it('falls back to null when the stored value is not a recognized theme string', () => {
    const store = createThemeStore(createStorageReturning('sepia'))
    expect(store.getTheme()).toBeNull()
  })

  it('re-attempts storage on the next call after a prior failure (non-sticky fallback)', () => {
    let shouldThrow = true
    const storage: Storage = {
      getItem: () => {
        if (shouldThrow) throw new Error('storage unavailable')
        return 'dark'
      },
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    }
    const store = createThemeStore(storage)
    expect(store.getTheme()).toBeNull()
    shouldThrow = false
    expect(store.getTheme()).toBe('dark')
  })
})
