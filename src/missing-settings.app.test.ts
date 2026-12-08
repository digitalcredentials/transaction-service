/**
 * Hono integration tests: a missing or invalid required setting does not stop
 * the service.
 *
 * The routes that need `EXCHANGE_STORE` or `EXCHANGE_JWT_SECRET` answer 503
 * naming the setting; a route that needs neither still answers; and
 * `/health/ready` reports each setting as `unready` without showing a value.
 * Nothing falls back to an in-memory store or a random secret.
 */
import axios from 'axios'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import * as config from './config.js'
import { app } from './hono.js'
import type { Readiness } from './lib/readiness.js'
import {
  createMockExchange,
  getDataForExchangeSetupPost
} from './test-fixtures/testData.js'
import { clearKeyv, saveExchange } from './transactionManager.js'

const SHORT_SECRET = 'not-long-enough-secret'

const useSettings = (overrides: Partial<App.Config>) => {
  const current = config.getConfig()
  vi.spyOn(config, 'getConfig').mockImplementation(() => ({
    ...current,
    tenantAuthenticationEnabled: false,
    statusService: '',
    ...overrides
  }))
}

const createExchange = () =>
  app.request('/exchange', {
    method: 'POST',
    body: JSON.stringify(getDataForExchangeSetupPost('default')),
    headers: { 'Content-Type': 'application/json' }
  })

beforeEach(() => {
  clearKeyv()
})

afterEach(() => {
  vi.restoreAllMocks()
  clearKeyv()
})

describe('without EXCHANGE_STORE', () => {
  test('creating an exchange answers 503 naming EXCHANGE_STORE', async () => {
    useSettings({ exchangeStore: undefined })

    const response = await createExchange()

    expect(response.status).toBe(503)
    const body = (await response.json()) as { code: number; message: string }
    expect(body.code).toBe(503)
    expect(body.message).toContain('EXCHANGE_STORE is not set.')
  })

  test('EXCHANGE_STORE=redis without REDIS_URI answers 503 and does not fall back to memory', async () => {
    useSettings({ exchangeStore: 'redis', redisUri: undefined })

    const response = await createExchange()

    expect(response.status).toBe(503)
    expect(((await response.json()) as { message: string }).message).toContain(
      'EXCHANGE_STORE=redis needs REDIS_URI.'
    )
  })
})

describe('without EXCHANGE_JWT_SECRET', () => {
  test('a route that mints an exchange token answers 503 naming it', async () => {
    const exchange = createMockExchange()
    await saveExchange(exchange)
    useSettings({ exchangeJwtSecret: undefined })

    const response = await app.request(`/interactions/${exchange.exchangeId}`, {
      headers: { Accept: 'text/html' }
    })

    expect(response.status).toBe(503)
    expect(((await response.json()) as { message: string }).message).toContain(
      'EXCHANGE_JWT_SECRET is not set.'
    )
  })

  test('a short secret answers 503 and the body never shows it', async () => {
    const exchange = createMockExchange()
    await saveExchange(exchange)
    useSettings({ exchangeJwtSecret: SHORT_SECRET })

    const response = await app.request(`/interactions/${exchange.exchangeId}`, {
      headers: { Accept: 'text/html' }
    })

    expect(response.status).toBe(503)
    const text = await response.text()
    expect(text).toContain('EXCHANGE_JWT_SECRET is 22 bytes')
    expect(text).not.toContain(SHORT_SECRET)
  })
})

describe('without either setting', () => {
  beforeEach(() => {
    useSettings({ exchangeJwtSecret: SHORT_SECRET, exchangeStore: undefined })
    vi.spyOn(axios, 'get').mockResolvedValue({ status: 200 } as never)
  })

  test('a route that needs neither still answers 200', async () => {
    const response = await app.request('/')
    expect(response.status).toBe(200)
  })

  test('/health/ready answers 503 with both settings unready and no secret value', async () => {
    const response = await app.request('/health/ready')

    expect(response.status).toBe(503)
    const text = await response.text()
    expect(text).not.toContain(SHORT_SECRET)
    const body = JSON.parse(text) as Readiness
    const rows = Object.fromEntries(body.dependencies.map((d) => [d.name, d]))
    expect(rows['exchange-jwt-secret']).toMatchObject({
      status: 'unready',
      detail: expect.stringContaining('EXCHANGE_JWT_SECRET is 22 bytes')
    })
    expect(rows['exchange-store']).toMatchObject({
      status: 'unready',
      detail: 'EXCHANGE_STORE is not set. Accepted values: memory, file, redis.'
    })
    expect(rows['exchange-store']).not.toHaveProperty('target')
  })
})
