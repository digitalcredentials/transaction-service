import { HTTPException } from 'hono/http-exception'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as config from '../../config.js'
import { signExchangeToken, verifyExchangeToken } from './exchangeToken.js'

const useSecret = (exchangeJwtSecret: string | undefined) => {
  const current = config.getConfig()
  vi.spyOn(config, 'getConfig').mockImplementation(() => ({
    ...current,
    exchangeJwtSecret
  }))
}

const expiresAt = () => new Date(Date.now() + 60_000).toISOString()

afterEach(() => {
  vi.restoreAllMocks()
})

describe('exchange tokens', () => {
  it('round-trip with a configured secret', async () => {
    useSecret('a'.repeat(32))
    const token = await signExchangeToken({
      exchangeId: 'ex-1',
      workflowId: 'didAuth',
      expiresAt: expiresAt()
    })
    expect(await verifyExchangeToken(token)).toMatchObject({
      exchangeId: 'ex-1',
      workflowId: 'didAuth'
    })
  })

  it('do not verify under a different secret', async () => {
    useSecret('a'.repeat(32))
    const token = await signExchangeToken({
      exchangeId: 'ex-1',
      workflowId: 'didAuth',
      expiresAt: expiresAt()
    })
    vi.restoreAllMocks()
    useSecret('b'.repeat(32))
    expect(await verifyExchangeToken(token)).toBeNull()
  })

  it('refuse to sign without a secret, with a 503 naming it', async () => {
    useSecret(undefined)
    await expect(
      signExchangeToken({
        exchangeId: 'ex-1',
        workflowId: 'didAuth',
        expiresAt: expiresAt()
      })
    ).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('EXCHANGE_JWT_SECRET is not set')
    })
  })

  it('refuse to verify without a secret, with a 503 naming it', async () => {
    useSecret(undefined)
    await expect(verifyExchangeToken('a.b.c')).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining('EXCHANGE_JWT_SECRET is not set')
    })
  })

  it('refuse a 31-byte secret, with a 503 naming it', async () => {
    useSecret('a'.repeat(31))
    const signing = signExchangeToken({
      exchangeId: 'ex-1',
      workflowId: 'didAuth',
      expiresAt: expiresAt()
    })
    await expect(signing).rejects.toBeInstanceOf(HTTPException)
    await expect(signing).rejects.toMatchObject({
      status: 503,
      message: expect.stringContaining(
        'EXCHANGE_JWT_SECRET is 31 bytes; it must be at least 32 bytes.'
      )
    })
    await expect(verifyExchangeToken('a.b.c')).rejects.toMatchObject({
      status: 503
    })
  })
})
