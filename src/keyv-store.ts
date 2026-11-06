/**
 * Exchange Keyv store factory — creates the Keyv instance that holds live
 * exchanges, on the backend named by `EXCHANGE_STORE`.
 */
import KeyvRedis from '@keyv/redis'
import Keyv from 'keyv'
import { KeyvFile } from 'keyv-file'
import { EXCHANGE_STORE_KINDS, getConfig } from './config.js'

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
        `Using redis backend for Keyv (${namespace}): ${config.redisUri}`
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
