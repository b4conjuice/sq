import { readLocalStorage, useLocalStorage } from '@/lib/use-local-storage'

export type Member = {
  name: string
  nickname?: string
  roles: string[]
  tags: string[]
}

export function isMember(value: unknown): value is Member {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const member = value as Partial<Member>
  return (
    typeof member.name === 'string' &&
    member.name.trim() !== '' &&
    (member.nickname === undefined || typeof member.nickname === 'string') &&
    Array.isArray(member.roles) &&
    member.roles.every(role => typeof role === 'string') &&
    Array.isArray(member.tags) &&
    member.tags.every(tag => typeof tag === 'string')
  )
}

export function isMemberList(value: unknown): value is Member[] {
  return Array.isArray(value) && value.every(isMember)
}

const defaultMembers: Member[] = [
  {
    name: 'Ada Lovelace',
    nickname: 'ada',
    roles: ['lead'],
    tags: ['engineering'],
  },
]

const MEMBERS_STORAGE_KEY = 'sq-members'

export function getMembers(): Member[] {
  const stored = readLocalStorage<unknown>(MEMBERS_STORAGE_KEY, defaultMembers)
  return isMemberList(stored) ? stored : defaultMembers
}

export function useMembers() {
  const [members, setMembers] = useLocalStorage<Member[]>(
    MEMBERS_STORAGE_KEY,
    defaultMembers,
    isMemberList
  )
  const overwriteMembers = (newMembers: Member[]) => {
    setMembers(newMembers)
  }
  const saveMember = ({
    member,
    index,
  }: {
    member: Member
    index?: number
  }) => {
    setMembers(prev => {
      if (index === undefined || index < 0) {
        return [...prev, member]
      }
      const newMembers = [...prev]
      newMembers[index] = member
      return newMembers
    })
  }
  const deleteMemberByIndex = (index: number) => {
    setMembers(prev => prev.filter((_, currentIndex) => currentIndex !== index))
  }
  return {
    members,
    saveMember,
    deleteMemberByIndex,
    overwriteMembers,
  }
}
