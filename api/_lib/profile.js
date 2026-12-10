import { getAuthenticatedUser } from './auth.js'
import { json } from './http.js'

export const requireUser = async (req, res) => {
  const user = await getAuthenticatedUser(req)
  if (!user) {
    json(res, 401, { error: 'Not authenticated' })
    return null
  }
  return user
}

export const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength)

export const profileError = (res, message) => json(res, 400, { error: message })
