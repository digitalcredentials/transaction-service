import { assertRequiredConfig, getConfig } from './config.js'

const run = async () => {
  assertRequiredConfig()

  // Loaded only after the check: importing the transaction manager builds the
  // exchange store, which would otherwise fail first with a message naming
  // only the store rather than every missing setting.
  const [{ app }, { serve }, { initializeTransactionManager }] =
    await Promise.all([
      import('./hono.js'),
      import('@hono/node-server'),
      import('./transactionManager.js')
    ])

  const config = getConfig()
  const port = config.port
  await initializeTransactionManager()

  console.log(`Server running on port ${port}`)
  serve({
    fetch: app.fetch,
    port
  })
}

run()
