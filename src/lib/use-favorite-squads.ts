import { readLocalStorage, useLocalStorage } from '@/lib/use-local-storage'

const FAVORITE_SQUADS_STORAGE_KEY = 'sq-favorite-squads'

const defaultFavoriteSquads: string[] = []

export function isFavoriteSquads(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export function getFavoriteSquads(): string[] {
  return readLocalStorage(FAVORITE_SQUADS_STORAGE_KEY, defaultFavoriteSquads)
}

export function useFavoriteSquads() {
  const [favoriteSquads, setFavoriteSquads] = useLocalStorage<string[]>(
    FAVORITE_SQUADS_STORAGE_KEY,
    defaultFavoriteSquads
  )
  const overwriteFavoriteSquads = (newFavoriteSquads: string[]) => {
    setFavoriteSquads(newFavoriteSquads)
  }
  const isFavoriteSquad = (squadName: string) =>
    favoriteSquads.includes(squadName)
  const toggleFavoriteSquad = (squadName: string) => {
    setFavoriteSquads(prev =>
      prev.includes(squadName)
        ? prev.filter(name => name !== squadName)
        : [...prev, squadName]
    )
  }
  return {
    favoriteSquads,
    overwriteFavoriteSquads,
    isFavoriteSquad,
    toggleFavoriteSquad,
  }
}
