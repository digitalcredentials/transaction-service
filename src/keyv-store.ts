/**
 * Exchange Keyv store factory — creates the Keyv instance that holds live
 * exchanges, on the backend named by `EXCHANGE_STORE`.
 */
import KeyvRedis from '@keyv/redis'
import Keyv from 'keyv'
import { KeyvFile } from 'keyv-file'
import { EXCHANGE_STORE_KINDS, getConfig } from './config.js'

/**
 * The host (and port, if given) of a `REDIS_URI`, for logging.
 *
 * ⚠️ Never the whole value: a Redis URI may carry a user and password. A value
 * with a scheme gives its URL host. A value without one is a bare host (the
 * `redis` branch below adds `rediss://…:6379` itself); anything up to an `@` is
 * dropped in case it holds credentials.
 */
export const redisHostForLog = (redisUri: string): string => {
  try {
    const { host } = new URL(redisUri)
    if (host) return host
  } catch {
    // Not a URL: a bare host, handled below.
  }
  return redisUri.slice(redisUri.lastIndexOf('@') + 1)
}

/**
 * Create the exchange Keyv store on the configured backend.
 *
 * ⚠️ Never falls back to memory. A missing or unknown `EXCHANGE_STORE`, or a
 * chosen backend without its own setting, throws: an in-memory store chosen by
 * accident loses exchanges across replicas and restarts without any error.
 *
 * @param namespace - Redis/file namespace to isolate keys (e.g. `'exchange'`)
 */
export const createExchangeKeyvStore = <T>(namespace: string): Keyv<T> => {
  const config = getConfig()

  switch (config.exchangeStore) {
    case 'memory':
      return new Keyv<T>({ namespace })

    case 'file': {
      if (!config.keyvFilePath) {
        throw new Error('EXCHANGE_STORE=file needs PERSIST_TO_FILE.')
      }
      return new Keyv<T>({
        store: new KeyvFile({
          filename: config.keyvFilePath,
          expiredCheckDelay: config.keyvExpiredCheckDelayMs,
          writeDelay: config.keyvWriteDelayMs,
          serialize: JSON.stringify,
          deserialize: (val: string | Buffer<ArrayBufferLike>) =>
            JSON.parse(val.toString())
        }),
        namespace
      })
    }

    case 'redis': {
      if (!config.redisUri) {
        throw new Error('EXCHANGE_STORE=redis needs REDIS_URI.')
      }
      console.log(
        `Using redis backend for Keyv (${namespace}): ${redisHostForLog(
          config.redisUri
        )}`
      )
      const hasPort = config.redisUri.includes('6379')
      return new Keyv<T>(
        new KeyvRedis(
          {
            url: hasPort ? config.redisUri : `rediss://${config.redisUri}:6379`,
            socket: { tls: !hasPort }
          },
          { namespace }
        )
      )
    }

    default:
      throw new Error(
        `EXCHANGE_STORE is ${
          config.exchangeStore === undefined
            ? 'not set'
            : JSON.stringify(config.exchangeStore)
        }. Accepted values: ${EXCHANGE_STORE_KINDS.join(', ')}.`
      )
  }
}
