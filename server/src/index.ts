import { initializeAuth } from './auth.js'
import { initializeEncryption } from './encryption.js'
import 'dotenv/config'

import { app } from './app.js'
import { connectToDatabase, disconnectFromDatabase } from './config/database.js'

const port = Number(process.env.PORT) || 3000

async function startServer(): Promise<void> {
  initializeEncryption()
  await connectToDatabase()
  await initializeAuth()

  const server = app.listen(port, () => {
    console.log(`API läuft auf http://localhost:${port}`)
  })

  async function shutdown(signal: string): Promise<void> {
    console.log(`${signal} empfangen, Server wird beendet`)

    server.close(async () => {
      await disconnectFromDatabase()
      process.exit(0)
    })
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

startServer().catch((error: unknown) => {
  console.error('Server konnte nicht gestartet werden:', error)
  process.exit(1)
})
