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

  it('refuse to sign without a secret', async () => {
    useSecret(undefined)
    await expect(
      signExchangeToken({
        exchangeId: 'ex-1',
        workflowId: 'didAuth',
        expiresAt: expiresAt()
      })
    ).rejects.toThrow('EXCHANGE_JWT_SECRET is not set')
  })

  it('refuse to verify without a secret', async () => {
    useSecret(undefined)
    await expect(verifyExchangeToken('a.b.c')).rejects.toThrow(
      'EXCHANGE_JWT_SECRET is not set'
    )
  })
})
