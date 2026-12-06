import { Link, createFileRoute } from '@tanstack/react-router'

import PageFooter from '@/components/page-footer'
import { useFavoriteSquads } from '@/lib/use-favorite-squads'
import { useMembers } from '@/lib/use-members'
import { useSquads } from '@/lib/use-squads'
import { DEFAULT_TITLE } from '@/routes/__root'

export const Route = createFileRoute('/')({
  component: Home,
  ssr: false,
  head: () => ({
    meta: [{ title: `home - ${DEFAULT_TITLE}` }],
  }),
})

function Home() {
  const { members } = useMembers()
  const { squads } = useSquads()
  const { favoriteSquads: favoriteSquadNames } = useFavoriteSquads()
  const favoriteSquads = squads
    .map((squad, index) => ({ squad, index }))
    .filter(({ squad }) => favoriteSquadNames.includes(squad.name))
  const memberPreview = members
    .map((member, index) => ({ member, index }))
    .slice(0, 5)
  return (
    <>
      <main className='flex grow flex-col justify-between gap-4 p-4'>
        <h1 className='text-2xl font-bold'>squadz</h1>
        <div className='flex flex-col gap-4'>
          <section className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <h2>favorite squads</h2>
              <Link className='text-cb-pink hover:text-cb-pink/75' to='/squads'>
                all squads
              </Link>
            </div>
            {favoriteSquads.length === 0 ? (
              <p>
                {squads.length === 0 ? 'no squads yet' : 'no favorite squads'}
              </p>
            ) : (
              <ul className='divide-cb-dusty-blue divide-y'>
                {favoriteSquads.map(({ squad, index }) => (
                  <li key={index} className='py-2 first:pt-0'>
                    <Link
                      to='/squads/$squadId'
                      params={{ squadId: String(index) }}
                      className='text-cb-pink hover:text-cb-pink/75'
                    >
                      {squad.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className='flex flex-col gap-2'>
            <div className='flex items-center justify-between'>
              <h2>members</h2>
              <Link
                className='text-cb-pink hover:text-cb-pink/75'
                to='/members'
                search={{ q: undefined }}
              >
                all members
              </Link>
            </div>
            {memberPreview.length === 0 ? (
              <p>no members yet</p>
            ) : (
              <ul className='divide-cb-dusty-blue divide-y'>
                {memberPreview.map(({ member, index }) => (
                  <li key={index} className='py-2 first:pt-0'>
                    <Link
                      to='/members/$memberId'
                      params={{ memberId: String(index) }}
                      className='text-cb-pink hover:text-cb-pink/75 flex items-baseline gap-2'
                    >
                      <span>{member.name}</span>
                      <span className='text-sm'>{member.roles.join(', ')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
      <PageFooter />
    </>
  )
}
