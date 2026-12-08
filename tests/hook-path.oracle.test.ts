/**
 * Hook initial read
 *
 * This oracle owns the initial state of the storage-backed hooks:
 * `useMembers`, `useSquads`, `useFavoriteSquads`, and the two member-filter
 * `useLocalStorage` calls. Each hook reads its key once through
 * `useLocalStorage`'s `useState` initializer.
 *
 * useMembers().members // → the stored member list, when it is valid
 * useMembers().members // → the seeded Ada Lovelace member, when storage is absent or invalid
 * useSquads().squads // → [] when storage is absent or invalid
 * useFavoriteSquads().favoriteSquads // → [] when storage is absent or invalid
 * useLocalStorage('sq-members-selected-roles', [], isStringList)[0] // → [] when storage is invalid
 *
 * Laws:
 * 1. For every hook and every storage state, the initial value is the stored
 *    list when it is a valid list of the hook's element shape, and the hook's
 *    default list when the key is absent or holds an empty string, the text is
 *    unparseable or wrong-shaped, there is no window, or `getItem` throws.
 *    Rendering the hook does not throw. Decision by daniel lopez (GitHub
 *    b4conjuice), 2026-12-07: validate the hook initial read like the getters.
 *    The element shapes are `isMemberList`, `isSquadList`, and
 *    `isFavoriteSquads` (src/lib/use-members.ts:26-28,
 *    src/lib/use-squads.ts:23-25, src/lib/use-favorite-squads.ts:8-10); the
 *    filter shape is `isStringList` (src/lib/use-local-storage.ts:16-18); the
 *    seeded default is src/lib/use-members.ts:30-37.
 *
 * The model parses the stored text and applies the same declarative shape table
 * as the stored-data oracle. The driver installs a fake `window.localStorage`,
 * server-renders the hook's probe component, reads the rendered JSON, and
 * restores the global. The check compares that value with the model and rejects
 * a throw marker.
 *
 * Limits: the oracle does not cover later updates (`setStoredValue`),
 * `writeLocalStorage`, `setItem` failures, object identity, or the routes that
 * mount these hooks.
 */

import fc from 'fast-check'
import { createElement } from 'react'
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'

import { useFavoriteSquads } from '@/lib/use-favorite-squads'
import { useMembers } from '@/lib/use-members'
import { useSquads } from '@/lib/use-squads'
import { isStringList, useLocalStorage } from '@/lib/use-local-storage'

import {
  isFavoriteSquadsShape,
  isMemberListShape,
  isSquadListShape,
  isStringListShape,
} from './shape-model'

type Dataset = 'members' | 'squads' | 'favorites' | 'roles' | 'tags'

type Member = {
  name: string
  nickname?: string
  roles: string[]
  tags: string[]
}

type HookPlan = {
  dataset: Dataset
  noWindow: boolean
  storageThrows: boolean
  absent: boolean
  text: string | null
  value: unknown
}

const DEFAULT_MEMBERS: Member[] = [
  {
    name: 'Ada Lovelace',
    nickname: 'ada',
    roles: ['lead'],
    tags: ['engineering'],
  },
]

const DEFAULTS: Record<Dataset, unknown> = {
  members: DEFAULT_MEMBERS,
  squads: [],
  favorites: [],
  roles: [],
  tags: [],
}

const STORAGE_KEY: Record<Dataset, string> = {
  members: 'sq-members',
  squads: 'sq-squads',
  favorites: 'sq-favorite-squads',
  roles: 'sq-members-selected-roles',
  tags: 'sq-members-selected-tags',
}

const SHAPE: Record<Dataset, (value: unknown) => boolean> = {
  members: isMemberListShape,
  squads: isSquadListShape,
  favorites: isFavoriteSquadsShape,
  roles: isStringListShape,
  tags: isStringListShape,
}

const datasetArbitrary = fc.constantFrom<Dataset>(
  'members',
  'squads',
  'favorites',
  'roles',
  'tags'
)

const memberForHookArbitrary = fc.record({
  name: fc.constantFrom('Ada Lovelace', 'Grace Hopper'),
  nickname: fc.option(fc.constantFrom('ada', 'grace'), { nil: undefined }),
  roles: fc.array(fc.constantFrom('lead', 'dev'), { maxLength: 2 }),
  tags: fc.array(fc.constantFrom('math', 'engineering'), { maxLength: 2 }),
})

const squadForHookArbitrary = fc.record({
  name: fc.constantFrom('Alpha', 'Beta'),
  members: fc.array(memberForHookArbitrary, { maxLength: 1 }),
})

const validValueArbitrary = fc.oneof(
  fc.array(memberForHookArbitrary, { maxLength: 2 }),
  fc.array(squadForHookArbitrary, { maxLength: 2 }),
  fc.array(fc.constantFrom('Alpha', 'Beta', 'Gamma'), { maxLength: 3 }),
  fc.array(fc.constantFrom('lead', 'dev', 'ops'), { maxLength: 3 })
)

const hookPlanArbitrary: fc.Arbitrary<HookPlan> = fc.record({
  dataset: datasetArbitrary,
  noWindow: fc.boolean(),
  storageThrows: fc.boolean(),
  absent: fc.boolean(),
  text: fc.option(
    fc.constantFrom('', '   ', '{bad', 'undefined', 'NaN', '[1,', 'null'),
    { nil: null }
  ),
  value: fc.oneof(validValueArbitrary, fc.jsonValue({ maxDepth: 4 })),
})

const validMembersPlan: HookPlan = {
  dataset: 'members',
  noWindow: false,
  storageThrows: false,
  absent: false,
  text: null,
  value: [
    {
      name: 'Grace Hopper',
      nickname: 'grace',
      roles: ['dev'],
      tags: ['math'],
    },
  ],
}

const fixedHistories: ReadonlyArray<{ name: string; history: HookPlan }> = [
  { name: 'valid members', history: validMembersPlan },
  {
    name: 'valid squads',
    history: {
      dataset: 'squads',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: [
        {
          name: 'Alpha',
          members: [
            { name: 'Ada Lovelace', nickname: 'ada', roles: [], tags: [] },
          ],
        },
      ],
    },
  },
  {
    name: 'valid favorites',
    history: {
      dataset: 'favorites',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: ['Alpha', 'Alpha'],
    },
  },
  {
    name: 'valid roles',
    history: {
      dataset: 'roles',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: ['lead', 'dev'],
    },
  },
  {
    name: 'valid tags',
    history: {
      dataset: 'tags',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: ['math'],
    },
  },
  {
    name: 'missing storage',
    history: {
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: true,
      text: null,
      value: null,
    },
  },
  {
    name: 'empty stored string',
    history: {
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: '',
      value: null,
    },
  },
  {
    name: 'unparseable stored string',
    history: {
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: '{bad',
      value: null,
    },
  },
  {
    name: 'null squads is not a squad list',
    history: {
      dataset: 'squads',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: null,
    },
  },
  {
    name: 'no window',
    history: {
      dataset: 'members',
      noWindow: true,
      storageThrows: false,
      absent: false,
      text: null,
      value: { a: 1 },
    },
  },
  {
    name: 'throwing getItem',
    history: {
      dataset: 'members',
      noWindow: false,
      storageThrows: true,
      absent: false,
      text: null,
      value: { a: 1 },
    },
  },
]

const constructedHistories: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<string>
  build: (base: HookPlan) => HookPlan
}> = [
  {
    name: 'valid members',
    enters: ['valid'],
    build: (base): HookPlan => ({ ...base, ...validMembersPlan }),
  },
  {
    name: 'valid empty member list',
    enters: ['valid-empty-list'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: [],
    }),
  },
  {
    name: 'wrong-shape stored value',
    enters: ['wrong-shape'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: null,
      value: null,
    }),
  },
  {
    name: 'missing storage',
    enters: ['missing'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: true,
      text: null,
      value: null,
    }),
  },
  {
    name: 'empty stored string',
    enters: ['empty-string'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: '',
      value: null,
    }),
  },
  {
    name: 'unparseable stored string',
    enters: ['bad-json'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: false,
      absent: false,
      text: '{bad',
      value: null,
    }),
  },
  {
    name: 'no window',
    enters: ['no-window'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: true,
      storageThrows: false,
      absent: false,
      text: null,
      value: null,
    }),
  },
  {
    name: 'throwing getItem',
    enters: ['storage-throws'],
    build: (base): HookPlan => ({
      ...base,
      dataset: 'members',
      noWindow: false,
      storageThrows: true,
      absent: false,
      text: null,
      value: null,
    }),
  },
]

const expectedHook = (plan: HookPlan): unknown => {
  if (plan.noWindow || plan.storageThrows || plan.absent) {
    return DEFAULTS[plan.dataset]
  }
  const text = plan.text ?? JSON.stringify(plan.value)
  if (text === '') {
    return DEFAULTS[plan.dataset]
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return DEFAULTS[plan.dataset]
  }
  return SHAPE[plan.dataset](parsed) ? parsed : DEFAULTS[plan.dataset]
}

const decodeEntities = (text: string): string =>
  text
    .replaceAll('&quot;', '"')
    .replaceAll('&#x27;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')

const serialize = (value: unknown) =>
  createElement('span', null, JSON.stringify(value))

const MembersProbe = () => {
  const { members } = useMembers()
  return serialize(members)
}

const SquadsProbe = () => {
  const { squads } = useSquads()
  return serialize(squads)
}

const FavoritesProbe = () => {
  const { favoriteSquads } = useFavoriteSquads()
  return serialize(favoriteSquads)
}

const RolesProbe = () => {
  const [roles] = useLocalStorage<string[]>(
    'sq-members-selected-roles',
    [],
    isStringList
  )
  return serialize(roles)
}

const TagsProbe = () => {
  const [tags] = useLocalStorage<string[]>(
    'sq-members-selected-tags',
    [],
    isStringList
  )
  return serialize(tags)
}

const PROBES: Record<Dataset, () => ReactElement> = {
  members: MembersProbe,
  squads: SquadsProbe,
  favorites: FavoritesProbe,
  roles: RolesProbe,
  tags: TagsProbe,
}

const readMarkup = (markup: string): unknown => {
  const match = /^<span>(.*)<\/span>$/.exec(markup)
  const text = match ? decodeEntities(match[1]) : decodeEntities(markup)
  return JSON.parse(text)
}

const readReachState = (plan: HookPlan): string => {
  if (plan.noWindow) {
    return 'no-window'
  }
  if (plan.storageThrows) {
    return 'storage-throws'
  }
  if (plan.absent) {
    return 'missing'
  }
  const text = plan.text ?? JSON.stringify(plan.value)
  if (text === '') {
    return 'empty-string'
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return 'bad-json'
  }
  if (!SHAPE[plan.dataset](parsed)) {
    return 'wrong-shape'
  }
  return Array.isArray(parsed) && parsed.length === 0
    ? 'valid-empty-list'
    : 'valid'
}

const drive = (
  plan: HookPlan,
  observe: (checkpoint: string, value: unknown) => void
): void => {
  const stored = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => {
      if (plan.storageThrows) {
        throw new Error('storage blocked')
      }
      if (plan.absent) {
        return null
      }
      return stored.has(key) ? stored.get(key)! : null
    },
    setItem: (key: string, value: string) => {
      stored.set(key, String(value))
    },
  }
  const scope = globalThis as { window?: unknown }
  const previous = scope.window
  if (plan.noWindow) {
    delete scope.window
  } else {
    scope.window = { localStorage }
  }
  try {
    observe('reach', readReachState(plan))
    if (!plan.absent) {
      stored.set(
        STORAGE_KEY[plan.dataset],
        plan.text ?? JSON.stringify(plan.value)
      )
    }
    let value: unknown
    try {
      const markup = renderToStaticMarkup(createElement(PROBES[plan.dataset]))
      value = readMarkup(markup)
    } catch (error) {
      value = {
        oracleThrew:
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error),
      }
    }
    observe('read', value)
  } finally {
    if (previous === undefined) {
      delete scope.window
    } else {
      scope.window = previous
    }
  }
}

const threw = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  'oracleThrew' in value

const HOOK_LAW = {
  statement:
    "For every hook and every storage state, the initial value is the stored list when it is a valid list of the hook's element shape, and the hook's default list when the key is absent or holds an empty string, the text is unparseable or wrong-shaped, there is no window, or `getItem` throws; rendering the hook does not throw.",
  authority:
    'Decision by daniel lopez (GitHub b4conjuice), 2026-12-07: validate the hook initial read like the getters. The element shapes are `isMemberList` (src/lib/use-members.ts:26-28), `isSquadList` (src/lib/use-squads.ts:23-25), `isFavoriteSquads` (src/lib/use-favorite-squads.ts:8-10), and `isStringList` (src/lib/use-local-storage.ts:16-18); the seeded default is src/lib/use-members.ts:30-37.',
  limits:
    'Does not cover later updates, `writeLocalStorage`, `setItem` failures, object identity, or the routes that mount these hooks.',
}

const check = (
  _plan: HookPlan,
  observations: ReadonlyArray<Observation>,
  expected: unknown
): Verdict => {
  const reads = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  if (reads.length !== 1) {
    return violation(
      'read',
      `the driver recorded ${reads.length} reads, not one`,
      HOOK_LAW.statement
    )
  }
  const actual = reads[0]
  if (actual.checkpoint !== 'read') {
    return violation(
      actual.checkpoint,
      `the read was recorded at checkpoint ${actual.checkpoint}`,
      HOOK_LAW.statement
    )
  }
  if (threw(actual.value)) {
    return violation(
      'read',
      'the hook threw instead of returning a list',
      HOOK_LAW.statement,
      { actual: actual.value, expected }
    )
  }
  const result = differs('read', HOOK_LAW.statement, actual.value, expected)
  return result ?? pass
}

const histories = {
  arbitrary: hookPlanArbitrary,
  runs: 100,
  fixedSeeds: [1],
  states: [
    'valid',
    'valid-empty-list',
    'wrong-shape',
    'missing',
    'empty-string',
    'bad-json',
    'no-window',
    'storage-throws',
  ],
  constructed: constructedHistories,
  fixed: fixedHistories,
}

oracleProperty({
  id: 'hook-path/initial-read',
  law: HOOK_LAW,
  histories,
  model: expectedHook,
  driver: drive,
  check,
  owns: [
    'src/lib/use-local-storage.ts#readValidatedLocalStorage',
    'src/lib/use-local-storage.ts#isStringList',
  ],
  calibrations: [
    {
      name: 'a valid read replaced with the default',
      law: HOOK_LAW.statement,
      history: { fixed: 'valid members' },
      corrupt: trace => {
        const at = trace.findIndex(entry => entry.checkpoint !== 'reach')
        return trace.map((observation, index) =>
          index === at
            ? { ...observation, value: DEFAULT_MEMBERS }
            : observation
        )
      },
    },
    {
      name: 'a fallback read replaced with a value',
      law: HOOK_LAW.statement,
      history: { fixed: 'missing storage' },
      corrupt: trace => {
        const at = trace.findIndex(entry => entry.checkpoint !== 'reach')
        return trace.map((observation, index) =>
          index === at
            ? { ...observation, value: [{ name: 'Wrong', members: [] }] }
            : observation
        )
      },
    },
  ],
})
