import { sign, verify } from 'hono/jwt'
import { getConfig, requireSetting } from '../../config.js'
import {
  SCOPE_EXCHANGE_PARTICIPATE,
  tokenHasScope
} from '../../oauth/scopes.js'

/**
 * Read at call time, not module load, so the value is whatever config holds
 * when a token is minted or checked.
 *
 * ⚠️ Throws a 503 naming `EXCHANGE_JWT_SECRET` rather than inventing a secret,
 * when it is unset or shorter than HS256 needs. The service starts without
 * it; only the requests that mint or check an exchange token fail, and they
 * say which setting to fix.
 */
const exchangeJwtSecret = (): string => {
  const config = getConfig()
  requireSetting('EXCHANGE_JWT_SECRET', config)
  // requireSetting has thrown unless the secret is set and long enough.
  return config.exchangeJwtSecret as string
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
    const payload = (await verify(
      token,
      secret,
      'HS256'
    )) as unknown as ExchangeTokenPayload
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
