/**
 * `findConfigProblems` and `requireSetting`: the settings an exchange cannot
 * run without, because each one used to have a fallback that failed silently
 * across replicas — a random token secret per process, and an in-memory store.
 *
 * The service starts without them; these pin what is reported and that the
 * code needing a setting answers 503 naming it.
 */
import { HTTPException } from 'hono/http-exception'
import { describe, expect, it } from 'vitest'
import {
  findConfigProblems,
  getConfig,
  requireSetting,
  type ConfigProblem
} from './config.js'

const SECRET_32 = 'x'.repeat(32)

const configWith = (overrides: Partial<App.Config>): App.Config =>
  ({
    exchangeJwtSecret: SECRET_32,
    exchangeStore: 'memory',
    keyvFilePath: undefined,
    redisUri: undefined,
    ...overrides
  }) as unknown as App.Config

const UNSET_SECRET: ConfigProblem = {
  setting: 'EXCHANGE_JWT_SECRET',
  message:
    'EXCHANGE_JWT_SECRET is not set. Set it to a random secret of at least ' +
    '32 bytes, the same on every replica.'
}

const UNSET_STORE: ConfigProblem = {
  setting: 'EXCHANGE_STORE',
  message: 'EXCHANGE_STORE is not set. Accepted values: memory, file, redis.'
}

describe('findConfigProblems reports', () => {
  it('an unset EXCHANGE_JWT_SECRET', () => {
    expect(
      findConfigProblems(configWith({ exchangeJwtSecret: undefined }))
    ).toEqual([UNSET_SECRET])
  })

  it('an EXCHANGE_JWT_SECRET of 31 bytes', () => {
    expect(
      findConfigProblems(configWith({ exchangeJwtSecret: 'x'.repeat(31) }))
    ).toEqual([
      {
        setting: 'EXCHANGE_JWT_SECRET',
        message:
          'EXCHANGE_JWT_SECRET is 31 bytes; it must be at least 32 bytes.'
      }
    ])
  })

  it('counts bytes, not characters', () => {
    // 16 two-byte characters: 16 characters, 32 bytes.
    expect(
      findConfigProblems(configWith({ exchangeJwtSecret: 'é'.repeat(16) }))
    ).toEqual([])
  })

  it('an unset EXCHANGE_STORE', () => {
    expect(
      findConfigProblems(configWith({ exchangeStore: undefined }))
    ).toEqual([UNSET_STORE])
  })

  it('an unknown EXCHANGE_STORE', () => {
    expect(
      findConfigProblems(configWith({ exchangeStore: 'postgres' }))
    ).toEqual([
      {
        setting: 'EXCHANGE_STORE',
        message:
          'EXCHANGE_STORE is "postgres". Accepted values: memory, file, redis.'
      }
    ])
  })

  it('EXCHANGE_STORE=file without PERSIST_TO_FILE, as an EXCHANGE_STORE problem', () => {
    expect(findConfigProblems(configWith({ exchangeStore: 'file' }))).toEqual([
      {
        setting: 'EXCHANGE_STORE',
        message:
          'EXCHANGE_STORE=file needs PERSIST_TO_FILE (the path of the store file).'
      }
    ])
  })

  it('EXCHANGE_STORE=redis without REDIS_URI, as an EXCHANGE_STORE problem', () => {
    expect(findConfigProblems(configWith({ exchangeStore: 'redis' }))).toEqual([
      {
        setting: 'EXCHANGE_STORE',
        message: 'EXCHANGE_STORE=redis needs REDIS_URI.'
      }
    ])
  })

  it('several problems at once, listing them all', () => {
    expect(
      findConfigProblems(
        configWith({ exchangeJwtSecret: undefined, exchangeStore: undefined })
      )
    ).toEqual([UNSET_SECRET, UNSET_STORE])
  })

  it('never the secret itself', () => {
    const secret = 'short-but-secret-value'
    const problems = findConfigProblems(
      configWith({ exchangeJwtSecret: secret })
    )
    expect(problems).toHaveLength(1)
    expect(JSON.stringify(problems)).not.toContain(secret)
  })
})

describe('findConfigProblems accepts', () => {
  it('EXCHANGE_STORE=memory', () => {
    expect(findConfigProblems(configWith({ exchangeStore: 'memory' }))).toEqual(
      []
    )
  })

  it('EXCHANGE_STORE=file with PERSIST_TO_FILE', () => {
    expect(
      findConfigProblems(
        configWith({ exchangeStore: 'file', keyvFilePath: './store.json' })
      )
    ).toEqual([])
  })

  it('EXCHANGE_STORE=redis with REDIS_URI', () => {
    expect(
      findConfigProblems(
        configWith({
          exchangeStore: 'redis',
          redisUri: 'redis://127.0.0.1:6379'
        })
      )
    ).toEqual([])
  })

  it('the test environment', () => {
    expect(findConfigProblems(getConfig())).toEqual([])
  })
})

describe('requireSetting', () => {
  const thrownBy = (fn: () => void): HTTPException => {
    try {
      fn()
    } catch (error) {
      return error as HTTPException
    }
    throw new Error('expected requireSetting to throw')
  }

  it('throws a 503 naming the setting when it has a problem', () => {
    const error = thrownBy(() =>
      requireSetting('EXCHANGE_STORE', configWith({ exchangeStore: undefined }))
    )
    expect(error).toBeInstanceOf(HTTPException)
    expect(error.status).toBe(503)
    expect(error.message).toBe(
      'This service is not fully configured. EXCHANGE_STORE is not set. ' +
        'Accepted values: memory, file, redis.'
    )
  })

  it("reports only that setting's problems", () => {
    const error = thrownBy(() =>
      requireSetting(
        'EXCHANGE_JWT_SECRET',
        configWith({ exchangeJwtSecret: undefined, exchangeStore: undefined })
      )
    )
    expect(error.message).toContain('EXCHANGE_JWT_SECRET is not set.')
    expect(error.message).not.toContain('EXCHANGE_STORE')
  })

  it("returns quietly when the setting is fine, whatever another setting's state", () => {
    expect(() =>
      requireSetting(
        'EXCHANGE_JWT_SECRET',
        configWith({ exchangeStore: undefined })
      )
    ).not.toThrow()
  })
})
