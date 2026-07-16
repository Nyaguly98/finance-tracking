import mongoose from 'mongoose'

export async function connectToDatabase(): Promise<void> {
  const mongoDbUri = process.env.MONGODB_URI

  if (!mongoDbUri) {
    throw new Error('Die Umgebungsvariable MONGODB_URI ist nicht gesetzt.')
  }

  await mongoose.connect(mongoDbUri)
  console.log('MongoDB-Verbindung hergestellt')
}

export async function disconnectFromDatabase(): Promise<void> {
  await mongoose.disconnect()
}
