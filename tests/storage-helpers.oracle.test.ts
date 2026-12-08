/**
 * Storage fallback and shape guards
 *
 * This oracle owns `readLocalStorage`'s read contract and the two shape guards
 * that decide whether stored data is accepted: `isMember` and `isSquad`. It
 * observes them directly, where the stored-data oracle can only see their
 * effect through a getter.
 *
 * readLocalStorage('sq-test', fallback) // → fallback: no window, absent key, empty string, bad JSON, or a throwing getItem
 * readLocalStorage('sq-test', fallback) // → the parsed value: any other stored text
 * isMember(value) // → true exactly for a non-blank name, optional string nickname, and string roles and tags lists
 * isSquad(value) // → true exactly for a non-blank name and a list of valid members
 *
 * Why does the guard's `Array.isArray(value)` matter for an array that carries
 * member fields? The getter path cannot see the difference, because JSON arrays
 * never carry those fields. The guards are exported and used for settings and
 * import validation, so their own boolean answer is the contract. The storage
 * helper is the same: once the getters validate, the helper's fallback is
 * hidden from them, so the helper needs a direct law.
 *
 * Laws:
 * 1. For every key, fallback, and storage state, `readLocalStorage` returns the
 *    fallback when there is no window object, the key is absent or holds an
 *    empty string, `getItem` throws, or the stored text is not JSON; otherwise
 *    it returns the parsed value. Decision by daniel lopez (GitHub b4conjuice),
 *    2026-12-07: the helper's direct read contract is a law. The helper's
 *    signature promises a `T` and every stored-data getter relies on it
 *    (src/lib/use-local-storage.ts:4-14).
 * 2. For every value, `isMember` returns true exactly for a plain object with a
 *    non-blank `name`, an optional string `nickname`, and string `roles`/`tags`
 *    lists; `isSquad` returns true exactly for a plain object with a non-blank
 *    `name` and a list of valid members; both return false otherwise. Decision
 *    by daniel lopez (GitHub b4conjuice), 2026-12-07: the guards' own boolean
 *    answers are laws. The element shape is the one import validation accepts
 *    (src/components/import-export.tsx:48), matching the `Member` declaration
 *    (src/lib/use-members.ts:3-8) and `Squad` declaration
 *    (src/lib/use-squads.ts:5-8).
 *
 * The storage model parses the stored text with `JSON.parse` and applies the
 * helper's empty-string and catch rules; the driver installs a fake
 * `window.localStorage`, calls the real helper at the generated key, and
 * observes its result. The shape model is a declarative table over the
 * declarations and the import-validation decision, not a copy of the guards'
 * branches; the driver calls each guard on the same value and observes both
 * booleans. The checks compare the observations with the model, and each law
 * has its own property.
 *
 * Limits: the storage oracle does not cover `writeLocalStorage`, `useLocalStorage`
 * state, `setItem` failures, or values that are not JSON. The shape oracle does
 * not cover `isMemberList`, `isSquadList`, or `isFavoriteSquads`, and it ignores
 * extra object fields, as the guards do.
 */

import fc from 'fast-check'
import { differs, oracleProperty, pass, violation } from '@tanstack/oracles'
import type { Observation, Verdict } from '@tanstack/oracles'

import { readLocalStorage } from '@/lib/use-local-storage'
import { isMember } from '@/lib/use-members'
import { isSquad } from '@/lib/use-squads'

import { isMemberShape, isSquadShape } from './shape-model'

type StoragePlan = {
  noWindow: boolean
  storageThrows: boolean
  absent: boolean
  key: string
  text: string | null
  value: unknown
  fallback: unknown
}

type ShapePlan = {
  value: unknown
}

const STORAGE_KEY = 'sq-oracle-key'

const storedTextChoices = fc.constantFrom(
  '',
  '   ',
  '{bad',
  'undefined',
  'NaN',
  '[1,',
  ' 1 ',
  '1e3',
  '{"a":1,"a":2}',
  '-0',
  'null',
  '"x"'
)

const storagePlanArbitrary: fc.Arbitrary<StoragePlan> = fc.record({
  noWindow: fc.boolean(),
  storageThrows: fc.boolean(),
  absent: fc.boolean(),
  key: fc.string(),
  text: fc.option(storedTextChoices, { nil: null }),
  value: fc.jsonValue({ maxDepth: 3 }),
  fallback: fc.jsonValue({ maxDepth: 2 }),
})

const storageFixed: ReadonlyArray<{ name: string; history: StoragePlan }> = [
  {
    name: 'absent storage',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: true,
      text: null,
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'empty stored string',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'whitespace stored string',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '   ',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'bad json',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '{bad',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'no window',
    history: {
      noWindow: true,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: { a: 1 },
      fallback: ['fallback'],
    },
  },
  {
    name: 'throwing getItem',
    history: {
      noWindow: false,
      storageThrows: true,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: { a: 1 },
      fallback: ['fallback'],
    },
  },
  {
    name: 'stored null',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'stored array',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: [1, 2],
      fallback: ['fallback'],
    },
  },
  {
    name: 'stored zero',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: 0,
      fallback: ['fallback'],
    },
  },
  {
    name: 'stored string',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: 'stored',
      fallback: ['fallback'],
    },
  },
  {
    name: 'stored object',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: null,
      value: { a: 1 },
      fallback: ['fallback'],
    },
  },
  {
    name: 'padded json text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: ' 1 ',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'exponent json text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '1e3',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'duplicate-key json text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '{"a":1,"a":2}',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'negative zero json text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '-0',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'json null text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: 'null',
      value: null,
      fallback: ['fallback'],
    },
  },
  {
    name: 'json string text',
    history: {
      noWindow: false,
      storageThrows: false,
      key: STORAGE_KEY,
      absent: false,
      text: '"x"',
      value: null,
      fallback: ['fallback'],
    },
  },
]

const storageConstructed: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<string>
  build: (base: StoragePlan) => StoragePlan
}> = [
  {
    name: 'absent storage',
    enters: ['absent'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      absent: true,
      key: STORAGE_KEY,
      text: null,
      value: null,
    }),
  },
  {
    name: 'empty stored string',
    enters: ['empty-string'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      absent: false,
      key: STORAGE_KEY,
      text: '',
      value: null,
    }),
  },
  {
    name: 'bad json',
    enters: ['bad-json'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      absent: false,
      key: STORAGE_KEY,
      text: '{bad',
      value: null,
    }),
  },
  {
    name: 'no window',
    enters: ['no-window'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: true,
      storageThrows: false,
      absent: false,
      key: STORAGE_KEY,
      text: null,
      value: { a: 1 },
    }),
  },
  {
    name: 'throwing getItem',
    enters: ['storage-throws'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: false,
      storageThrows: true,
      absent: false,
      key: STORAGE_KEY,
      text: null,
      value: { a: 1 },
    }),
  },
  {
    name: 'parsed value',
    enters: ['parsed'],
    build: (base): StoragePlan => ({
      ...base,
      noWindow: false,
      storageThrows: false,
      absent: false,
      key: STORAGE_KEY,
      text: null,
      value: { a: 1 },
    }),
  },
]

const expectedStorage = (plan: StoragePlan): unknown => {
  if (plan.noWindow || plan.storageThrows || plan.absent) {
    return plan.fallback
  }
  const text = plan.text ?? JSON.stringify(plan.value)
  if (text === '') {
    return plan.fallback
  }
  try {
    return JSON.parse(text)
  } catch {
    return plan.fallback
  }
}

const storageReachState = (plan: StoragePlan): string => {
  if (plan.noWindow) {
    return 'no-window'
  }
  if (plan.storageThrows) {
    return 'storage-throws'
  }
  if (plan.absent) {
    return 'absent'
  }
  const text = plan.text ?? JSON.stringify(plan.value)
  if (text === '') {
    return 'empty-string'
  }
  try {
    JSON.parse(text)
    return 'parsed'
  } catch {
    return 'bad-json'
  }
}

const driveStorage = (
  plan: StoragePlan,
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
    observe('reach', storageReachState(plan))
    if (!plan.absent) {
      stored.set(plan.key, plan.text ?? JSON.stringify(plan.value))
    }
    let value: unknown
    try {
      value = readLocalStorage(plan.key, plan.fallback)
    } catch (error) {
      value = {
        oracleThrew:
          error instanceof Error
            ? `${error.name}: ${error.message}`
            : String(error),
      }
    }
    observe('readLocalStorage', value)
  } finally {
    if (previous === undefined) {
      delete scope.window
    } else {
      scope.window = previous
    }
  }
}

const checkStorage = (
  _plan: StoragePlan,
  observations: ReadonlyArray<Observation>,
  expected: unknown
): Verdict => {
  const reads = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  if (reads.length !== 1) {
    return violation(
      'readLocalStorage',
      `the driver recorded ${reads.length} reads, not one`,
      STORAGE_LAW.statement
    )
  }
  const actual = reads[0]
  if (actual.checkpoint !== 'readLocalStorage') {
    return violation(
      actual.checkpoint,
      `the read was recorded at checkpoint ${actual.checkpoint}`,
      STORAGE_LAW.statement
    )
  }
  const result = differs(
    'readLocalStorage',
    STORAGE_LAW.statement,
    actual.value,
    expected
  )
  return result ?? pass
}

const memberObjectArbitrary = fc.record({
  name: fc.string(),
  nickname: fc.option(fc.string(), { nil: undefined }),
  roles: fc.array(fc.string(), { maxLength: 3 }),
  tags: fc.array(fc.string(), { maxLength: 3 }),
})

const squadObjectArbitrary = fc.record({
  name: fc.string(),
  members: fc.array(memberObjectArbitrary, { maxLength: 3 }),
})

const memberEdgeArbitrary = fc.record(
  {
    name: fc.oneof(fc.string(), fc.integer(), fc.constant(null)),
    nickname: fc.oneof(fc.string(), fc.integer(), fc.constant(null)),
    roles: fc.oneof(
      fc.array(fc.oneof(fc.string(), fc.integer())),
      fc.constant(null),
      fc.constant('lead')
    ),
    tags: fc.oneof(
      fc.array(fc.oneof(fc.string(), fc.integer())),
      fc.constant(null),
      fc.constant('engineering')
    ),
  },
  { requiredKeys: [] }
)

const squadEdgeArbitrary = fc.record(
  {
    name: fc.oneof(fc.string(), fc.integer(), fc.constant(null)),
    members: fc.oneof(
      fc.array(memberEdgeArbitrary),
      fc.constant(null),
      fc.constant('Ada'),
      fc.array(fc.integer())
    ),
  },
  { requiredKeys: [] }
)

const memberArrayValue = Object.assign([], {
  name: 'Ada',
  roles: [],
  tags: [],
})

const squadArrayValue = Object.assign([], {
  name: 'Alpha',
  members: [],
})

const shapeValueArbitrary: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue({ maxDepth: 4 }),
  memberObjectArbitrary,
  squadObjectArbitrary,
  memberEdgeArbitrary,
  squadEdgeArbitrary,
  fc.constant(memberArrayValue),
  fc.constant(squadArrayValue),
  fc.constantFrom(undefined, null, 0, 1, true, false, '', 'x')
)

const shapePlanArbitrary: fc.Arbitrary<ShapePlan> = fc.record({
  value: shapeValueArbitrary,
})

const shapeFixed: ReadonlyArray<{ name: string; history: ShapePlan }> = [
  {
    name: 'valid member',
    history: {
      value: { name: 'Ada', nickname: 'ada', roles: [], tags: [] },
    },
  },
  {
    name: 'valid member without nickname',
    history: { value: { name: 'Ada', roles: [], tags: [] } },
  },
  {
    name: 'valid member with extra fields',
    history: {
      value: {
        name: 'Ada',
        roles: ['lead'],
        tags: ['math'],
        extra: true,
      },
    },
  },
  {
    name: 'member with blank name',
    history: { value: { name: '   ', roles: [], tags: [] } },
  },
  {
    name: 'member with number nickname',
    history: { value: { name: 'Ada', nickname: 7, roles: [], tags: [] } },
  },
  {
    name: 'member with string roles',
    history: { value: { name: 'Ada', roles: 'lead', tags: [] } },
  },
  {
    name: 'member with number tag',
    history: { value: { name: 'Ada', roles: [], tags: [1] } },
  },
  {
    name: 'valid squad',
    history: {
      value: {
        name: 'Alpha',
        members: [{ name: 'Ada', nickname: 'ada', roles: [], tags: [] }],
      },
    },
  },
  {
    name: 'squad with blank name',
    history: { value: { name: '', members: [] } },
  },
  {
    name: 'squad with string members',
    history: { value: { name: 'Alpha', members: 'Ada' } },
  },
  {
    name: 'squad with invalid member',
    history: {
      value: { name: 'Alpha', members: [{ name: '', roles: [], tags: [] }] },
    },
  },
  {
    name: 'array with member fields',
    history: { value: memberArrayValue },
  },
  {
    name: 'array with squad fields',
    history: { value: squadArrayValue },
  },
  { name: 'null', history: { value: null } },
  { name: 'undefined', history: { value: undefined } },
  { name: 'zero', history: { value: 0 } },
  { name: 'string', history: { value: 'x' } },
  { name: 'empty array', history: { value: [] } },
  { name: 'string array', history: { value: ['a'] } },
  {
    name: 'member missing roles',
    history: { value: { name: 'Ada', tags: [] } },
  },
  {
    name: 'member missing tags',
    history: { value: { name: 'Ada', roles: [] } },
  },
  {
    name: 'member with number name',
    history: { value: { name: 7, roles: [], tags: [] } },
  },
  {
    name: 'member with null nickname',
    history: { value: { name: 'Ada', nickname: null, roles: [], tags: [] } },
  },
  {
    name: 'member with number role',
    history: { value: { name: 'Ada', roles: [1], tags: [] } },
  },
  {
    name: 'member with null roles',
    history: { value: { name: 'Ada', roles: null, tags: [] } },
  },
  {
    name: 'squad with number name',
    history: { value: { name: 7, members: [] } },
  },
  {
    name: 'squad missing members',
    history: { value: { name: 'Alpha' } },
  },
  {
    name: 'squad with null members',
    history: { value: { name: 'Alpha', members: null } },
  },
  {
    name: 'squad with number member',
    history: { value: { name: 'Alpha', members: [1] } },
  },
]

const shapeConstructed: ReadonlyArray<{
  name: string
  enters: ReadonlyArray<string>
  build: (base: ShapePlan) => ShapePlan
}> = [
  {
    name: 'valid member',
    enters: ['valid-member'],
    build: (base): ShapePlan => ({
      ...base,
      value: { name: 'Ada', nickname: 'ada', roles: [], tags: [] },
    }),
  },
  {
    name: 'valid squad',
    enters: ['valid-squad'],
    build: (base): ShapePlan => ({
      ...base,
      value: {
        name: 'Alpha',
        members: [{ name: 'Ada', nickname: 'ada', roles: [], tags: [] }],
      },
    }),
  },
  {
    name: 'array with member fields',
    enters: ['array-with-fields'],
    build: (base): ShapePlan => ({ ...base, value: memberArrayValue }),
  },
  {
    name: 'null value',
    enters: ['null'],
    build: (base): ShapePlan => ({ ...base, value: null }),
  },
  {
    name: 'undefined value',
    enters: ['undefined'],
    build: (base): ShapePlan => ({ ...base, value: undefined }),
  },
  {
    name: 'invalid member',
    enters: ['invalid'],
    build: (base): ShapePlan => ({
      ...base,
      value: { name: '', roles: [], tags: [] },
    }),
  },
]

const expectedShapes = (
  plan: ShapePlan
): ReadonlyArray<{ validator: string; expected: boolean }> => [
  { validator: 'isMember', expected: isMemberShape(plan.value) },
  { validator: 'isSquad', expected: isSquadShape(plan.value) },
]

const shapeReachState = (value: unknown): string => {
  if (isMemberShape(value)) {
    return 'valid-member'
  }
  if (isSquadShape(value)) {
    return 'valid-squad'
  }
  if (Array.isArray(value)) {
    const fields = value as unknown as Record<string, unknown>
    if (typeof fields.name === 'string' || fields.members !== undefined) {
      return 'array-with-fields'
    }
  }
  if (value === null) {
    return 'null'
  }
  if (value === undefined) {
    return 'undefined'
  }
  return 'invalid'
}

const driveShape = (
  plan: ShapePlan,
  observe: (checkpoint: string, value: unknown) => void
): void => {
  observe('reach', shapeReachState(plan.value))
  let member: unknown
  let squad: unknown
  try {
    member = isMember(plan.value)
  } catch (error) {
    member = {
      oracleThrew:
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error),
    }
  }
  try {
    squad = isSquad(plan.value)
  } catch (error) {
    squad = {
      oracleThrew:
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error),
    }
  }
  observe('isMember', member)
  observe('isSquad', squad)
}

const checkShape = (
  _plan: ShapePlan,
  observations: ReadonlyArray<Observation>,
  expected: ReadonlyArray<{ validator: string; expected: boolean }>
): Verdict => {
  const results = observations.filter(
    observation => observation.checkpoint !== 'reach'
  )
  if (results.length !== expected.length) {
    return violation(
      'shape',
      `the driver recorded ${results.length} results, not ${expected.length}`,
      SHAPE_LAW.statement
    )
  }
  for (let index = 0; index < expected.length; index++) {
    const actual = results[index]
    if (actual.checkpoint !== expected[index].validator) {
      return violation(
        actual.checkpoint,
        `the result was recorded at checkpoint ${actual.checkpoint}, not ${expected[index].validator}`,
        SHAPE_LAW.statement
      )
    }
    const result = differs(
      expected[index].validator,
      SHAPE_LAW.statement,
      actual.value,
      expected[index].expected
    )
    if (result !== undefined) {
      return result
    }
  }
  return pass
}

const STORAGE_LAW = {
  statement:
    'For every key, fallback, and storage state, `readLocalStorage` returns the fallback when there is no window object, the key is absent or holds an empty string, `getItem` throws, or the stored text is not JSON; otherwise it returns the parsed value.',
  authority:
    "Decision by daniel lopez (GitHub b4conjuice), 2026-12-07: the helper's direct read contract is a law. The helper's signature promises a `T` and every stored-data getter relies on it (src/lib/use-local-storage.ts:4-14).",
  limits:
    'Does not cover `writeLocalStorage`, `useLocalStorage` state, `setItem` failures, or values that are not JSON.',
}

const SHAPE_LAW = {
  statement:
    'For every value, `isMember` returns true exactly for a plain object with a non-blank `name`, an optional string `nickname`, and string `roles`/`tags` lists; `isSquad` returns true exactly for a plain object with a non-blank `name` and a list of valid members; both return false otherwise.',
  authority:
    "Decision by daniel lopez (GitHub b4conjuice), 2026-12-07: the guards' own boolean answers are laws. The element shape is the one import validation accepts (src/components/import-export.tsx:48), matching the `Member` declaration (src/lib/use-members.ts:3-8) and `Squad` declaration (src/lib/use-squads.ts:5-8).",
  limits:
    'Does not cover `isMemberList`, `isSquadList`, or `isFavoriteSquads`, and it ignores extra object fields, as the guards do.',
}

oracleProperty({
  id: 'stored-helpers/storage-fallback',
  law: STORAGE_LAW,
  histories: {
    arbitrary: storagePlanArbitrary,
    runs: 100,
    fixedSeeds: [1],
    states: [
      'absent',
      'empty-string',
      'bad-json',
      'no-window',
      'storage-throws',
      'parsed',
    ],
    constructed: storageConstructed,
    fixed: storageFixed,
  },
  model: expectedStorage,
  driver: driveStorage,
  check: checkStorage,
  owns: ['src/lib/use-local-storage.ts#readLocalStorage'],
  calibrations: [
    {
      name: 'the fallback replaced with another value',
      law: STORAGE_LAW.statement,
      history: { fixed: 'absent storage' },
      corrupt: trace =>
        trace.map(observation => ({ ...observation, value: { wrong: true } })),
    },
  ],
})

oracleProperty({
  id: 'stored-helpers/shape-guards',
  law: SHAPE_LAW,
  histories: {
    arbitrary: shapePlanArbitrary,
    runs: 100,
    fixedSeeds: [1],
    states: [
      'valid-member',
      'valid-squad',
      'array-with-fields',
      'null',
      'undefined',
      'invalid',
    ],
    constructed: shapeConstructed,
    fixed: shapeFixed,
  },
  model: expectedShapes,
  driver: driveShape,
  check: checkShape,
  owns: ['src/lib/use-members.ts#isMember', 'src/lib/use-squads.ts#isSquad'],
  calibrations: [
    {
      name: 'a valid member reported as invalid',
      law: SHAPE_LAW.statement,
      history: { fixed: 'valid member' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'isMember'
            ? { ...observation, value: false }
            : observation
        ),
    },
    {
      name: 'a valid squad reported as invalid',
      law: SHAPE_LAW.statement,
      history: { fixed: 'valid squad' },
      corrupt: trace =>
        trace.map(observation =>
          observation.checkpoint === 'isSquad'
            ? { ...observation, value: false }
            : observation
        ),
    },
  ],
})
