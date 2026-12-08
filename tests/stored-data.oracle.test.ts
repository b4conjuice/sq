/**
 * Stored data bootstrap
 *
 * This oracle owns the first read of members, squads, and favorite squads from
 * localStorage, at the point where a route loader gets the list: `getMembers`,
 * `getSquads`, and `getFavoriteSquads`. It owns
 * `src/lib/use-local-storage.ts#readLocalStorage` through them. The settings
 * page reads through the `useLocalStorage` hook instead, so its initial read is
 * outside this oracle's scope; `getFavoriteSquads` has no current caller.
 *
 * getSquads() // → the stored squad list, when the stored value is a valid squad list
 * getSquads() // → []: when the stored value is null, an object, a string, or unparseable
 * getMembers() // → [{ name: 'Ada Lovelace', nickname: 'ada', roles: ['lead'], tags: ['engineering'] }]: when storage is missing or invalid
 * getFavoriteSquads() // → ['Alpha', 'Alpha']: a string list is valid even with duplicate names
 * getSquads() // → []: when there is no window object
 *
 * Why does a wrong-shaped stored value become the default? The getter parses
 * the stored text, checks the result with the dataset's guard, and returns the
 * default when the check fails. A value that passes the guard is returned as
 * stored; one that does not, or that cannot be read at all, becomes the default.
 *
 * Laws:
 * 1. For every storage state and every one of the three datasets, a stored
 *    value that parses as a valid list of the dataset's element shape is
 *    returned by the getter as a deep-equal list in the same order. "Valid"
 *    means the element shape defined in law 2. The authority is the getters'
 *    return types (`Squad[]` at src/lib/use-squads.ts:31, `Member[]` at
 *    src/lib/use-members.ts:41, `string[]` at
 *    src/lib/use-favorite-squads.ts:11) and the app's own write path, which
 *    stores those values.
 * 2. For every storage state and every one of the three datasets, when there
 *    is no window, `getItem` throws, the key is absent or holds an empty
 *    string, the text is unparseable, or the parsed value is not a valid list
 *    of the dataset's element shape, the getter returns the dataset's default
 *    list. Decision by daniel lopez (GitHub b4conjuice), 2026-12-06: stored
 *    data is validated like imported data
 *    (src/components/import-export.tsx:48); the element shape is a plain
 *    object with a non-blank `name`, an optional string `nickname`, and string
 *    `roles`/`tags`, with squads adding a `members` list. The defaults are `[]`
 *    for squads and favorite squads, and the seeded Ada Lovelace member for
 *    members (src/lib/use-members.ts:30-37).
 * 3. For every storage state, including one where `getItem` throws or there is
 *    no window object, each getter returns a value and does not throw. The
 *    authority is the fallback parameter and `try/catch` in
 *    `readLocalStorage` (src/lib/use-local-storage.ts:4-14); each getter's
 *    contract is a list.
 *
 * The model replays the history's set, remove, and read actions into a map of
 * raw strings, parses each stored string, and applies a declarative shape
 * table derived from the `Member`/`Squad` declarations and the import-validation
 * decision. The driver installs a fake `window.localStorage`, runs the history
 * against the real getters, observes each returned list (or the thrown error),
 * and restores the global. The checks compare the observations in order with
 * the model's expected reads; each law has its own property so a failure names
 * it. The model does not call the production guards.
 *
 * Limits: the oracle does not check object identity or whether a returned
 * default is a fresh copy; it does not normalize duplicate favorite names,
 * duplicate or empty role and tag strings, or surrounding whitespace in names;
 * and it does not cover the write path (`useLocalStorage`'s setter),
 * `setItem` failures, or the hook's initial read. The companion
 * storage-helpers oracle covers a direct `readLocalStorage` call and the
 * guards' own boolean answers.
 */

import fc from 'fast-check'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'

import { getFavoriteSquads } from '@/lib/use-favorite-squads'
import { getMembers } from '@/lib/use-members'
import { getSquads } from '@/lib/use-squads'

import {
  isFavoriteSquadsShape,
  isMemberListShape,
  isSquadListShape,
} from './shape-model'

type Dataset = 'members' | 'squads' | 'favorites'

type Member = {
  name: string
  nickname?: string
  roles: string[]
  tags: string[]
}

type Squad = {
  name: string
  members: Member[]
}

type Action =
  | { kind: 'set'; dataset: Dataset; value: unknown }
  | { kind: 'set-broken'; dataset: Dataset; text: string }
  | { kind: 'remove'; dataset: Dataset }
  | { kind: 'read'; dataset: Dataset }

type History = {
  noWindow: boolean
  storageThrows: boolean
  actions: Action[]
}

type ExpectedRead = {
  dataset: Dataset
  kind: 'valid' | 'default'
  value: unknown
}

const STORAGE_KEY: Record<Dataset, string> = {
  members: 'sq-members',
  squads: 'sq-squads',
  favorites: 'sq-favorite-squads',
}

const READERS: Record<Dataset, () => unknown> = {
  members: getMembers,
  squads: getSquads,
  favorites: getFavoriteSquads,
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
}

const isValidStoredList = (dataset: Dataset, value: unknown): boolean => {
  if (dataset === 'members') {
    return isMemberListShape(value)
  }
  if (dataset === 'squads') {
    return isSquadListShape(value)
  }
  return isFavoriteSquadsShape(value)
}

const memberName = fc.constantFrom(
  'Ada Lovelace',
  'Grace Hopper',
  'Alan Turing'
)
const nickname = fc.constantFrom('ada', 'grace', 'alan')
const role = fc.constantFrom('lead', 'dev', 'ops')
const tag = fc.constantFrom('engineering', 'math', 'navy')

const memberArbitrary: fc.Arbitrary<Member> = fc.record({
  name: memberName,
  nickname: fc.option(nickname, { nil: undefined }),
  roles: fc.array(role, { maxLength: 3 }),
  tags: fc.array(tag, { maxLength: 3 }),
})

const squadArbitrary: fc.Arbitrary<Squad> = fc.record({
  name: fc.constantFrom('Alpha', 'Beta', 'Gamma'),
  members: fc.array(memberArbitrary, { maxLength: 2 }),
})

const datasetArbitrary = fc.constantFrom<Dataset>(
  'members',
  'squads',
  'favorites'
)

const jsonArbitrary: fc.Arbitrary<unknown> = fc.jsonValue({ maxDepth: 5 })

const setValidActionArbitrary = fc.oneof(
  fc.record({
    kind: fc.constant('set' as const),
    dataset: fc.constant('members' as const),
    value: fc.array(memberArbitrary, { maxLength: 2 }),
  }),
  fc.record({
    kind: fc.constant('set' as const),
    dataset: fc.constant('squads' as const),
    value: fc.array(squadArbitrary, { maxLength: 2 }),
  }),
  fc.record({
    kind: fc.constant('set' as const),
    dataset: fc.constant('favorites' as const),
    value: fc.array(fc.constantFrom('Alpha', 'Beta', 'Gamma'), {
      maxLength: 3,
    }),
  })
)

const actionArbitrary: fc.Arbitrary<Action> = fc.oneof(
  setValidActionArbitrary,
  fc.record({
    kind: fc.constant('set' as const),
    dataset: datasetArbitrary,
    value: jsonArbitrary,
  }),
  fc.record({
    kind: fc.constant('set-broken' as const),
    dataset: datasetArbitrary,
    text: fc.constantFrom('', '   ', '{bad', 'undefined', 'NaN', '[1,'),
  }),
  fc.record({
    kind: fc.constant('remove' as const),
    dataset: datasetArbitrary,
  }),
  fc.record({
    kind: fc.constant('read' as const),
    dataset: datasetArbitrary,
  })
)

const historyArbitrary: fc.Arbitrary<History> = fc.record({
  noWindow: fc.boolean(),
  storageThrows: fc.boolean(),
  actions: fc.array(actionArbitrary, { maxLength: 6 }),
})

const validMemberHistory: History = {
  noWindow: false,
  storageThrows: false,
  actions: [
    {
      kind: 'set',
      dataset: 'members',
      value: [
        {
          name: 'Grace Hopper',
          nickname: 'grace',
          roles: ['dev'],
          tags: ['math'],
        },
      ],
    },
    { kind: 'read', dataset: 'members' },
  ],
}

const fixedHistories: ReadonlyArray<{ name: string; history: History }> = [
  { name: 'valid members', history: validMemberHistory },
  {
    name: 'valid squads',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'squads',
          value: [
            {
              name: 'Alpha',
              members: [
                {
                  name: 'Ada Lovelace',
                  nickname: 'ada',
                  roles: ['lead'],
                  tags: [],
                },
              ],
            },
          ],
        },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'valid favorites with duplicates',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'favorites', value: ['Alpha', 'Alpha'] },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
  {
    name: 'missing storage reads defaults',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'read', dataset: 'members' },
        { kind: 'read', dataset: 'squads' },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
  {
    name: 'null squads is not a squad list',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'squads', value: null },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'null squad element is not a squad',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'squads', value: [null] },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'number squad element is not a squad',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'squads', value: [1] },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'object members is not a member list',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'members', value: { oops: true } },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'number list members is not a member list',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'members', value: [1, 2, 3] },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'string favorites is not a favorite list',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'favorites', value: 'oops' },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
  {
    name: 'broken json reads defaults',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set-broken', dataset: 'members', text: '{bad' },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'blocked storage reads defaults',
    history: {
      noWindow: false,
      storageThrows: true,
      actions: [
        { kind: 'read', dataset: 'members' },
        { kind: 'read', dataset: 'squads' },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
  {
    name: 'no window reads defaults',
    history: {
      noWindow: true,
      storageThrows: false,
      actions: [
        { kind: 'read', dataset: 'members' },
        { kind: 'read', dataset: 'squads' },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
  {
    name: 'one key does not leak into the others',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'members', value: DEFAULT_MEMBERS },
        { kind: 'read', dataset: 'squads' },
        { kind: 'read', dataset: 'favorites' },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'empty name member is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'members',
          value: [{ name: '   ', roles: [], tags: [] }],
        },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'bad nickname member is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'members',
          value: [{ name: 'Ada', nickname: 7, roles: [], tags: [] }],
        },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'roles not a list is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'members',
          value: [{ name: 'Ada', roles: 'lead', tags: [] }],
        },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'members with a non-string tag is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'members',
          value: [{ name: 'Ada', roles: [], tags: [1] }],
        },
        { kind: 'read', dataset: 'members' },
      ],
    },
  },
  {
    name: 'empty squad name is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'squads', value: [{ name: '', members: [] }] },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'squad members not a list is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'squads',
          value: [{ name: 'Alpha', members: 'Ada' }],
        },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'squad with an invalid member is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'squads',
          value: [
            { name: 'Alpha', members: [{ name: '', roles: [], tags: [] }] },
          ],
        },
        { kind: 'read', dataset: 'squads' },
      ],
    },
  },
  {
    name: 'favorites with a number is invalid',
    history: {
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'favorites', value: ['Alpha', 1] },
        { kind: 'read', dataset: 'favorites' },
      ],
    },
  },
]

const constructedHistories: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<string>
  build: (base: History) => History
}> = [
  {
    name: 'valid members',
    enters: ['valid'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [
        {
          kind: 'set',
          dataset: 'members',
          value: [
            {
              name: 'Grace Hopper',
              nickname: 'grace',
              roles: ['dev'],
              tags: ['math'],
            },
          ],
        },
        { kind: 'read', dataset: 'members' },
      ],
    }),
  },
  {
    name: 'valid empty member list',
    enters: ['valid-empty-list'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'members', value: [] },
        { kind: 'read', dataset: 'members' },
      ],
    }),
  },
  {
    name: 'wrong-shape stored value',
    enters: ['wrong-shape'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set', dataset: 'members', value: null },
        { kind: 'read', dataset: 'members' },
      ],
    }),
  },
  {
    name: 'missing key',
    enters: ['missing'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [{ kind: 'read', dataset: 'members' }],
    }),
  },
  {
    name: 'empty stored string',
    enters: ['empty-string'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set-broken', dataset: 'members', text: '' },
        { kind: 'read', dataset: 'members' },
      ],
    }),
  },
  {
    name: 'unparseable stored string',
    enters: ['bad-json'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      actions: [
        { kind: 'set-broken', dataset: 'members', text: '{bad' },
        { kind: 'read', dataset: 'members' },
      ],
    }),
  },
  {
    name: 'no window object',
    enters: ['no-window'],
    build: (base): History => ({
      ...base,
      noWindow: true,
      storageThrows: false,
      actions: [{ kind: 'read', dataset: 'members' }],
    }),
  },
  {
    name: 'throwing getItem',
    enters: ['storage-throws'],
    build: (base): History => ({
      ...base,
      noWindow: false,
      storageThrows: true,
      actions: [{ kind: 'read', dataset: 'members' }],
    }),
  },
]

const expectedReads = (plan: History): ReadonlyArray<ExpectedRead> => {
  const stored = new Map<Dataset, string>()
  const reads: ExpectedRead[] = []
  for (const action of plan.actions) {
    if (action.kind === 'set') {
      stored.set(action.dataset, JSON.stringify(action.value))
    } else if (action.kind === 'set-broken') {
      stored.set(action.dataset, action.text)
    } else if (action.kind === 'remove') {
      stored.delete(action.dataset)
    } else {
      reads.push(expectedRead(plan, stored, action.dataset))
    }
  }
  return reads
}

const expectedRead = (
  plan: History,
  stored: ReadonlyMap<Dataset, string>,
  dataset: Dataset
): ExpectedRead => {
  const fallback: ExpectedRead = {
    dataset,
    kind: 'default',
    value: DEFAULTS[dataset],
  }
  if (plan.noWindow || plan.storageThrows) {
    return fallback
  }
  const text = stored.get(dataset)
  if (text === undefined) {
    return fallback
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return fallback
  }
  return isValidStoredList(dataset, parsed)
    ? { dataset, kind: 'valid', value: parsed }
    : fallback
}

const readReachState = (
  stored: ReadonlyMap<string, string>,
  dataset: Dataset
): string => {
  const text = stored.get(STORAGE_KEY[dataset])
  if (text === undefined) {
    return 'missing'
  }
  if (text === '') {
    return 'empty-string'
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return 'bad-json'
  }
  if (!isValidStoredList(dataset, parsed)) {
    return 'wrong-shape'
  }
  return Array.isArray(parsed) && parsed.length === 0
    ? 'valid-empty-list'
    : 'valid'
}

const drive = (
  plan: History,
  observe: (checkpoint: string, value: unknown) => void
): void => {
  const stored = new Map<string, string>()
  const reached = new Set<string>()
  const mark = (state: string) => {
    if (!reached.has(state)) {
      reached.add(state)
      observe('reach', state)
    }
  }
  if (plan.noWindow) {
    mark('no-window')
  } else if (plan.storageThrows) {
    mark('storage-throws')
  }
  const localStorage = {
    getItem: (key: string) => {
      if (plan.storageThrows) {
        throw new Error('storage blocked')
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
    for (const action of plan.actions) {
      if (action.kind === 'set') {
        stored.set(STORAGE_KEY[action.dataset], JSON.stringify(action.value))
      } else if (action.kind === 'set-broken') {
        stored.set(STORAGE_KEY[action.dataset], action.text)
      } else if (action.kind === 'remove') {
        stored.delete(STORAGE_KEY[action.dataset])
      } else {
        if (!plan.noWindow && !plan.storageThrows) {
          mark(readReachState(stored, action.dataset))
        }
        let value: unknown
        try {
          value = READERS[action.dataset]()
        } catch (error) {
          value = {
            oracleThrew:
              error instanceof Error
                ? `${error.name}: ${error.message}`
                : String(error),
          }
        }
        observe('read', value)
      }
    }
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

const VALID_LAW = {
  statement:
    "For every storage state and every one of the three datasets, a stored value that parses as a valid list of the dataset's element shape is returned by the getter as a deep-equal list in the same order.",
  authority:
    'The getters declare `Squad[]` (src/lib/use-squads.ts:31), `Member[]` (src/lib/use-members.ts:41), and `string[]` (src/lib/use-favorite-squads.ts:11), and the app stores those same values itself (src/lib/use-local-storage.ts:16-25). "Valid" uses the element shape defined in law 2.',
  limits:
    'Does not check object identity, normalization of duplicate favorite names or duplicate/empty role and tag strings, surrounding whitespace in names, the write path, or the hook initial read.',
}

const FALLBACK_LAW = {
  statement:
    "For every storage state and every one of the three datasets, when there is no window, `getItem` throws, the key is absent or holds an empty string, the text is unparseable, or the parsed value is not a valid list of the dataset's element shape, the getter returns the dataset's default list.",
  authority:
    'Decision by daniel lopez (GitHub b4conjuice), 2026-12-06: stored data is validated like imported data (src/components/import-export.tsx:48); the element shape is a plain object with a non-blank `name`, an optional string `nickname`, and string `roles`/`tags`, with squads adding a `members` list. Defaults: `[]` for squads and favorite squads, the seeded Ada Lovelace member (src/lib/use-members.ts:30-37) for members.',
  limits:
    'Treats the seeded default member list and the empty lists as fixed; does not check whether a returned default is a fresh copy rather than the shared constant, and does not cover the hook initial read.',
}

const NO_THROW_LAW = {
  statement:
    'For every storage state, including one where `getItem` throws or there is no window object, each getter returns a value and does not throw.',
  authority:
    '`readLocalStorage` catches a missing window, a throwing `getItem`, and a parse error and returns its fallback (src/lib/use-local-storage.ts:4-14); each getter declares a list return type (src/lib/use-squads.ts:31, src/lib/use-members.ts:41, src/lib/use-favorite-squads.ts:11).',
  limits:
    "Does not cover the write path (`useLocalStorage`'s setter) or `setItem` failures.",
}

const checkValid = (
  _plan: History,
  observations: ReadonlyArray<Observation>,
  expected: ReadonlyArray<ExpectedRead>
): Verdict => {
  const reads = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  for (let index = 0; index < expected.length; index++) {
    const wanted = expected[index]
    if (wanted.kind !== 'valid') {
      continue
    }
    const actual = reads.at(index)
    if (actual === undefined) {
      return violation(
        'read',
        'the driver recorded no read for a planned read',
        VALID_LAW.statement
      )
    }
    if (threw(actual.value)) {
      continue
    }
    const result = differs(
      `read ${index} (${wanted.dataset})`,
      VALID_LAW.statement,
      actual.value,
      wanted.value
    )
    if (result !== undefined) {
      return result
    }
  }
  return pass
}

const checkFallback = (
  _plan: History,
  observations: ReadonlyArray<Observation>,
  expected: ReadonlyArray<ExpectedRead>
): Verdict => {
  const reads = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  for (let index = 0; index < expected.length; index++) {
    const wanted = expected[index]
    if (wanted.kind !== 'default') {
      continue
    }
    const actual = reads.at(index)
    if (actual === undefined) {
      return violation(
        'read',
        'the driver recorded no read for a planned read',
        FALLBACK_LAW.statement
      )
    }
    if (threw(actual.value)) {
      continue
    }
    const result = differs(
      `read ${index} (${wanted.dataset})`,
      FALLBACK_LAW.statement,
      actual.value,
      wanted.value
    )
    if (result !== undefined) {
      return result
    }
  }
  return pass
}

const checkNoThrow = (
  _plan: History,
  observations: ReadonlyArray<Observation>
): Verdict => {
  const reads = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  for (let index = 0; index < reads.length; index++) {
    const actual = reads[index].value
    if (threw(actual)) {
      return violation(
        `read ${index}`,
        'the getter threw instead of returning a list',
        NO_THROW_LAW.statement,
        { actual, expected: 'a data list' }
      )
    }
  }
  return pass
}

const histories = {
  arbitrary: historyArbitrary,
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
  id: 'stored-data/valid-lists',
  law: VALID_LAW,
  histories,
  model: expectedReads,
  driver: drive,
  check: checkValid,
  work: { ratio: 1.0 },
  owns: [
    'src/lib/use-local-storage.ts#readLocalStorage',
    'src/lib/use-members.ts#getMembers',
    'src/lib/use-squads.ts#getSquads',
    'src/lib/use-favorite-squads.ts#getFavoriteSquads',
  ],
  calibrations: [
    {
      name: 'a valid read replaced with the default',
      law: VALID_LAW.statement,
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
  ],
})

oracleProperty({
  id: 'stored-data/fallback-lists',
  law: FALLBACK_LAW,
  histories,
  model: expectedReads,
  driver: drive,
  check: checkFallback,
  owns: [
    'src/lib/use-local-storage.ts#readLocalStorage',
    'src/lib/use-members.ts#getMembers',
    'src/lib/use-squads.ts#getSquads',
    'src/lib/use-favorite-squads.ts#getFavoriteSquads',
  ],
  calibrations: [
    {
      name: 'a fallback read replaced with a value',
      law: FALLBACK_LAW.statement,
      history: { fixed: 'missing storage reads defaults' },
      corrupt: trace => {
        const at = trace.findIndex(entry => entry.checkpoint !== 'reach')
        return trace.map((observation, index) =>
          index === at
            ? {
                ...observation,
                value: [{ name: 'Wrong', members: [] }],
              }
            : observation
        )
      },
    },
    {
      name: 'the original wrong-shaped value returned',
      law: FALLBACK_LAW.statement,
      history: { fixed: 'null squads is not a squad list' },
      corrupt: trace => {
        const at = trace.findIndex(entry => entry.checkpoint !== 'reach')
        return trace.map((observation, index) =>
          index === at ? { ...observation, value: null } : observation
        )
      },
    },
  ],
})

oracleProperty({
  id: 'stored-data/no-throw',
  law: NO_THROW_LAW,
  histories,
  model: expectedReads,
  driver: drive,
  check: checkNoThrow,
  owns: [
    'src/lib/use-local-storage.ts#readLocalStorage',
    'src/lib/use-members.ts#getMembers',
    'src/lib/use-squads.ts#getSquads',
    'src/lib/use-favorite-squads.ts#getFavoriteSquads',
  ],
  calibrations: [
    {
      name: 'a getter that threw',
      law: NO_THROW_LAW.statement,
      history: { fixed: 'valid members' },
      corrupt: trace => {
        const at = trace.findIndex(entry => entry.checkpoint !== 'reach')
        return trace.map((observation, index) =>
          index === at
            ? {
                ...observation,
                value: { oracleThrew: 'TypeError: boom' },
              }
            : observation
        )
      },
    },
  ],
})
