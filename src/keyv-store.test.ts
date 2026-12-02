import { afterEach, describe, expect, it, vi } from 'vitest'
import * as config from './config.js'
import { createExchangeKeyvStore, redisHostForLog } from './keyv-store.js'

const useExchangeStore = (exchangeStore: string | undefined) => {
  const current = config.getConfig()
  vi.spyOn(config, 'getConfig').mockImplementation(() => ({
    ...current,
    exchangeStore
  }))
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('createExchangeKeyvStore', () => {
  it('throws on an unknown store instead of falling back to memory', () => {
    useExchangeStore('postgres')
    expect(() => createExchangeKeyvStore('exchange')).toThrow(
      'EXCHANGE_STORE is "postgres". Accepted values: memory, file, redis.'
    )
  })

  it('throws on an unset store instead of falling back to memory', () => {
    useExchangeStore(undefined)
    expect(() => createExchangeKeyvStore('exchange')).toThrow(
      'EXCHANGE_STORE is not set. Accepted values: memory, file, redis.'
    )
  })

  it('builds an in-memory store when asked for one', async () => {
    useExchangeStore('memory')
    const store = createExchangeKeyvStore<string>('exchange')
    await store.set('k', 'v')
    expect(await store.get('k')).toBe('v')
  })
})

describe('redisHostForLog', () => {
  it('drops the user and password from a URI with a scheme', () => {
    expect(redisHostForLog('redis://user:hunter2@cache.example:6379')).toBe(
      'cache.example:6379'
    )
  })

  it('drops a password-only credential', () => {
    expect(redisHostForLog('rediss://:hunter2@cache.example:6380/0')).toBe(
      'cache.example:6380'
    )
  })

  it('keeps a bare host as it is', () => {
    expect(redisHostForLog('cache.example.amazonaws.com')).toBe(
      'cache.example.amazonaws.com'
    )
  })

  it('drops credentials from a value without a scheme', () => {
    expect(redisHostForLog('user:hunter2@cache.example')).toBe('cache.example')
  })
})
