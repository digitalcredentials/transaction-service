import { sign, verify } from 'hono/jwt'
import { getConfig } from '../../config.js'
import {
  SCOPE_EXCHANGE_PARTICIPATE,
  tokenHasScope
} from '../../oauth/scopes.js'

/**
 * Read at call time, not module load, so the value is whatever config holds
 * when a token is minted or checked.
 *
 * ⚠️ Throws rather than inventing a secret. `server.ts` refuses to start
 * without one; this guards the paths that never go through `server.ts`.
 */
const exchangeJwtSecret = (): string => {
  const secret = getConfig().exchangeJwtSecret
  if (!secret) {
    throw new Error(
      'EXCHANGE_JWT_SECRET is not set; exchange tokens cannot be signed or verified.'
    )
  }
  return secret
}

export interface ExchangeTokenPayload {
  exchangeId: string
  workflowId: string
  exp: number
  scope?: string
}

export const signExchangeToken = async ({
  exchangeId,
  workflowId,
  expiresAt
}: {
  exchangeId: string
  workflowId: string
  expiresAt: string
}): Promise<string> => {
  const exp = Math.floor(new Date(expiresAt).getTime() / 1000)
  const scope = SCOPE_EXCHANGE_PARTICIPATE
  return sign({ exchangeId, workflowId, exp, scope }, exchangeJwtSecret())
}

export const verifyExchangeToken = async (
  token: string
): Promise<ExchangeTokenPayload | null> => {
  const secret = exchangeJwtSecret()
  try {
    const payload = (await verify(token, secret, 'HS256')) as unknown as ExchangeTokenPayload
    if (
      payload?.scope != null &&
      payload.scope !== '' &&
      !tokenHasScope(payload.scope, SCOPE_EXCHANGE_PARTICIPATE)
    ) {
      return null
    }
    return payload
  } catch {
    return null
  }
}
