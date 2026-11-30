import { ensureAuthSchema, getSession, publicUser } from '../_lib/auth.js'
import { json, methodNotAllowed } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    await ensureAuthSchema()
    const user = await getSession(req)
    if (!user) return json(res, 401, { error: 'Not authenticated' })
    return json(res, 200, { user: publicUser(user) })
  } catch (error) {
    console.error('auth.me failed', error)
    return json(res, 500, { error: 'Unable to load session' })
  }
}
