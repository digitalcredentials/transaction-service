import { serve } from '@hono/node-server'
import { findConfigProblems, getConfig } from './config.js'
import { app } from './hono.js'

const run = async () => {
  const config = getConfig()
  const port = config.port

  // A missing or invalid required setting does not stop the service. It is
  // logged once here, listing every problem so a deployer fixes them in one
  // pass; the routes that need a setting answer 503 naming it, and
  // `/health/ready` reports each one. Nothing falls back: the exchange store is
  // built on first use, and only once its setting is valid.
  const problems = findConfigProblems(config)
  if (problems.length > 0) {
    console.error(
      `Configuration problems. The service is running, but routes that need ` +
        `these settings answer 503 until they are fixed:\n- ` +
        problems.map((problem) => problem.message).join('\n- ')
    )
  }

  console.log(`Server running on port ${port}`)
  serve({
    fetch: app.fetch,
    port
  })
}

run()
