import { createFileRoute } from '@tanstack/react-router'

import ImportExport from '@/components/import-export'
import PageFooter from '@/components/page-footer'
import type { Member } from '@/lib/use-members'
import { isMemberList, useMembers } from '@/lib/use-members'
import type { Squad } from '@/lib/use-squads'
import { isSquadList, useSquads } from '@/lib/use-squads'
import { isFavoriteSquads, useFavoriteSquads } from '@/lib/use-favorite-squads'
import { DEFAULT_TITLE } from '@/routes/__root'

export const Route = createFileRoute('/settings')({
  component: RouteComponent,
  ssr: false,
  head: () => ({
    meta: [{ title: `settings - ${DEFAULT_TITLE}` }],
  }),
})

function RouteComponent() {
  const { members, overwriteMembers } = useMembers()
  const { squads, overwriteSquads } = useSquads()
  const { favoriteSquads, overwriteFavoriteSquads, pruneFavoriteSquads } =
    useFavoriteSquads()
  return (
    <>
      <main className='flex grow flex-col gap-6 p-4'>
        <section className='flex flex-col gap-3'>
          <h2>members</h2>
          <ImportExport
            object={members}
            validate={isMemberList}
            setObject={(newMembers: Member[]) => {
              overwriteMembers(newMembers)
            }}
          />
        </section>
        <section className='flex flex-col gap-3'>
          <h2>squads</h2>
          <ImportExport
            object={squads}
            validate={isSquadList}
            setObject={(newSquads: Squad[]) => {
              overwriteSquads(newSquads)
              pruneFavoriteSquads(newSquads.map(squad => squad.name))
            }}
          />
        </section>
        <section className='flex flex-col gap-3'>
          <h2>favorite squads</h2>
          <ImportExport
            object={favoriteSquads}
            validate={isFavoriteSquads}
            setObject={(newFavoriteSquads: string[]) => {
              overwriteFavoriteSquads(newFavoriteSquads)
            }}
          />
        </section>
      </main>
      <PageFooter />
    </>
  )
}
