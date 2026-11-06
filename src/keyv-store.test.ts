import { afterEach, describe, expect, it, vi } from 'vitest'
import * as config from './config.js'
import { createExchangeKeyvStore } from './keyv-store.js'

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
