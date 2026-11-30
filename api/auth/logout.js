import { deleteSession } from '../_lib/auth.js'
import { clearSessionCookie, json, methodNotAllowed } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    await deleteSession(req)
    clearSessionCookie(res)
    return json(res, 200, { ok: true })
  } catch (error) {
    console.error('auth.logout failed', error)
    return json(res, 500, { error: 'Unable to log out' })
  }
}
