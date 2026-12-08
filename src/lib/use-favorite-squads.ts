import { readLocalStorage, useLocalStorage } from '@/lib/use-local-storage'

const FAVORITE_SQUADS_STORAGE_KEY = 'sq-favorite-squads'

const defaultFavoriteSquads: string[] = []

export function isFavoriteSquads(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

export function getFavoriteSquads(): string[] {
  const stored = readLocalStorage<unknown>(
    FAVORITE_SQUADS_STORAGE_KEY,
    defaultFavoriteSquads
  )
  return isFavoriteSquads(stored) ? stored : defaultFavoriteSquads
}

export function useFavoriteSquads() {
  const [favoriteSquads, setFavoriteSquads] = useLocalStorage<string[]>(
    FAVORITE_SQUADS_STORAGE_KEY,
    defaultFavoriteSquads,
    isFavoriteSquads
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
  const renameFavoriteSquad = (oldName: string, newName: string) => {
    if (oldName === newName || !favoriteSquads.includes(oldName)) {
      return
    }
    setFavoriteSquads(prev => [
      ...new Set(prev.map(name => (name === oldName ? newName : name))),
    ])
  }
  const removeFavoriteSquad = (squadName: string) => {
    if (!favoriteSquads.includes(squadName)) {
      return
    }
    setFavoriteSquads(prev => prev.filter(name => name !== squadName))
  }
  const pruneFavoriteSquads = (squadNames: string[]) => {
    const pruned = favoriteSquads.filter(name => squadNames.includes(name))
    if (pruned.length === favoriteSquads.length) {
      return
    }
    setFavoriteSquads(pruned)
  }
  return {
    favoriteSquads,
    overwriteFavoriteSquads,
    isFavoriteSquad,
    toggleFavoriteSquad,
    renameFavoriteSquad,
    removeFavoriteSquad,
    pruneFavoriteSquads,
  }
}
