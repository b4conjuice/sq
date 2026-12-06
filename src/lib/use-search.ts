import { useMemo } from 'react'
import Fuse from 'fuse.js'
import type { IFuseOptions } from 'fuse.js'

export default function useSearch<T>({
  search,
  list,
  options,
}: {
  search: string
  list: T[]
  options: IFuseOptions<T>
}) {
  const fuse = useMemo(() => new Fuse(list, options), [list, options])

  const results =
    search === '' ? list : fuse.search(search).map(result => result.item)

  return { results }
}
