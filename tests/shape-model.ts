/**
 * Declarative shape model shared by the stored-data oracles.
 *
 * This is a data table over the TypeScript declarations, not a copy of the
 * production guards' control flow. The non-blank-name rule comes from the
 * import-validation decision recorded in the oracle law blocks.
 */

export type Shape =
  | { kind: 'nonBlankString' }
  | { kind: 'optionalString' }
  | { kind: 'stringList' }
  | { kind: 'object'; fields: Readonly<Record<string, Shape>> }
  | { kind: 'list'; item: Shape }

export const MEMBER_SHAPE: Shape = {
  kind: 'object',
  fields: {
    name: { kind: 'nonBlankString' },
    nickname: { kind: 'optionalString' },
    roles: { kind: 'stringList' },
    tags: { kind: 'stringList' },
  },
}

export const SQUAD_SHAPE: Shape = {
  kind: 'object',
  fields: {
    name: { kind: 'nonBlankString' },
    members: { kind: 'list', item: MEMBER_SHAPE },
  },
}

export const MEMBER_LIST_SHAPE: Shape = { kind: 'list', item: MEMBER_SHAPE }
export const SQUAD_LIST_SHAPE: Shape = { kind: 'list', item: SQUAD_SHAPE }
export const FAVORITE_SQUADS_SHAPE: Shape = { kind: 'stringList' }
export const STRING_LIST_SHAPE: Shape = { kind: 'stringList' }

export const matchesShape = (value: unknown, shape: Shape): boolean => {
  switch (shape.kind) {
    case 'nonBlankString':
      return typeof value === 'string' && value.trim() !== ''
    case 'optionalString':
      return value === undefined || typeof value === 'string'
    case 'stringList':
      return (
        Array.isArray(value) && value.every(item => typeof item === 'string')
      )
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false
      }
      const fields = value as Record<string, unknown>
      return Object.entries(shape.fields).every(([key, field]) =>
        matchesShape(fields[key], field)
      )
    }
    case 'list':
      return (
        Array.isArray(value) &&
        value.every(item => matchesShape(item, shape.item))
      )
  }
}

export const isMemberShape = (value: unknown): boolean =>
  matchesShape(value, MEMBER_SHAPE)

export const isSquadShape = (value: unknown): boolean =>
  matchesShape(value, SQUAD_SHAPE)

export const isMemberListShape = (value: unknown): boolean =>
  matchesShape(value, MEMBER_LIST_SHAPE)

export const isSquadListShape = (value: unknown): boolean =>
  matchesShape(value, SQUAD_LIST_SHAPE)

export const isFavoriteSquadsShape = (value: unknown): boolean =>
  matchesShape(value, FAVORITE_SQUADS_SHAPE)

export const isStringListShape = (value: unknown): boolean =>
  matchesShape(value, STRING_LIST_SHAPE)
