import { useMemo, useRef, useState } from 'react'
import Fuse from 'fuse.js'
import type { IFuseOptions } from 'fuse.js'

export default function useSearch<T>({
  initialSearch,
  list,
  options,
}: {
  initialSearch?: string
  list: T[]
  options: IFuseOptions<T>
}) {
  const searchRef = useRef<HTMLInputElement | null>(null)

  const [search, setSearch] = useState(initialSearch ?? '')

  const fuse = useMemo(() => new Fuse(list, options), [list, options])

  const results =
    search === '' ? list : fuse.search(search).map(result => result.item)

  return { search, setSearch, results, searchRef }
}
