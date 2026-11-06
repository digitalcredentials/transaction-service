/**
 * `assertRequiredConfig`: the settings the service refuses to start without,
 * because each one used to have a fallback that failed silently across
 * replicas — a random token secret per process, and an in-memory store.
 */
import { describe, expect, it } from 'vitest'
import { assertRequiredConfig } from './config.js'

const SECRET_32 = 'x'.repeat(32)

const configWith = (overrides: Partial<App.Config>): App.Config =>
  ({
    exchangeJwtSecret: SECRET_32,
    exchangeStore: 'memory',
    keyvFilePath: undefined,
    redisUri: undefined,
    ...overrides
  }) as unknown as App.Config

const problemsFrom = (config: App.Config): string[] => {
  try {
    assertRequiredConfig(config)
  } catch (error) {
    const message = (error as Error).message
    expect(message).toMatch(/^Refusing to start: invalid configuration\./)
    return message.split('\n- ').slice(1)
  }
  return []
}

describe('assertRequiredConfig refuses', () => {
  it('an unset EXCHANGE_JWT_SECRET', () => {
    expect(problemsFrom(configWith({ exchangeJwtSecret: undefined }))).toEqual([
      'EXCHANGE_JWT_SECRET is not set. Set it to a random secret of at least ' +
        '32 bytes, the same on every replica.'
    ])
  })

  it('an EXCHANGE_JWT_SECRET of 31 bytes', () => {
    expect(
      problemsFrom(configWith({ exchangeJwtSecret: 'x'.repeat(31) }))
    ).toEqual([
      'EXCHANGE_JWT_SECRET is 31 bytes; it must be at least 32 bytes.'
    ])
  })

  it('counts bytes, not characters', () => {
    // 16 two-byte characters: 16 characters, 32 bytes.
    expect(
      problemsFrom(configWith({ exchangeJwtSecret: 'é'.repeat(16) }))
    ).toEqual([])
  })

  it('an unset EXCHANGE_STORE', () => {
    expect(problemsFrom(configWith({ exchangeStore: undefined }))).toEqual([
      'EXCHANGE_STORE is not set. Accepted values: memory, file, redis.'
    ])
  })

  it('an unknown EXCHANGE_STORE', () => {
    expect(problemsFrom(configWith({ exchangeStore: 'postgres' }))).toEqual([
      'EXCHANGE_STORE is "postgres". Accepted values: memory, file, redis.'
    ])
  })

  it('EXCHANGE_STORE=file without PERSIST_TO_FILE', () => {
    expect(problemsFrom(configWith({ exchangeStore: 'file' }))).toEqual([
      'EXCHANGE_STORE=file needs PERSIST_TO_FILE (the path of the store file).'
    ])
  })

  it('EXCHANGE_STORE=redis without REDIS_URI', () => {
    expect(problemsFrom(configWith({ exchangeStore: 'redis' }))).toEqual([
      'EXCHANGE_STORE=redis needs REDIS_URI.'
    ])
  })

  it('several problems at once, in one error listing them all', () => {
    expect(
      problemsFrom(
        configWith({ exchangeJwtSecret: undefined, exchangeStore: undefined })
      )
    ).toEqual([
      'EXCHANGE_JWT_SECRET is not set. Set it to a random secret of at least ' +
        '32 bytes, the same on every replica.',
      'EXCHANGE_STORE is not set. Accepted values: memory, file, redis.'
    ])
  })
})

describe('assertRequiredConfig accepts', () => {
  it('EXCHANGE_STORE=memory', () => {
    expect(() =>
      assertRequiredConfig(configWith({ exchangeStore: 'memory' }))
    ).not.toThrow()
  })

  it('EXCHANGE_STORE=file with PERSIST_TO_FILE', () => {
    expect(() =>
      assertRequiredConfig(
        configWith({ exchangeStore: 'file', keyvFilePath: './store.json' })
      )
    ).not.toThrow()
  })

  it('EXCHANGE_STORE=redis with REDIS_URI', () => {
    expect(() =>
      assertRequiredConfig(
        configWith({
          exchangeStore: 'redis',
          redisUri: 'redis://127.0.0.1:6379'
        })
      )
    ).not.toThrow()
  })

  it('the test environment', () => {
    expect(() => assertRequiredConfig()).not.toThrow()
  })
})
