import { createSession, normalizePhone, publicUser, recordActivity, validateCredentials, verifyPin } from '../_lib/auth.js'
import { json, methodNotAllowed, readJson, setSessionCookie } from '../_lib/http.js'
import { sql } from '../_lib/auth.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const pin = String(body.pin || '')
    const validationError = validateCredentials({ phone, pin })
    if (validationError) return json(res, 400, { error: validationError })
    const rows = await sql`SELECT id, full_name, phone, shop_name, pin_hash FROM duka_users WHERE phone = ${phone} LIMIT 1`
    const user = rows[0]
    if (!user || !(await verifyPin(pin, user.pin_hash))) return json(res, 401, { error: 'Phone number or PIN is incorrect' })
    const token = await createSession(user.id)
    await recordActivity(user.id, 'login')
    setSessionCookie(res, token)
    return json(res, 200, { user: publicUser(user) })
  } catch (error) {
    console.error('auth.login failed', error)
    return json(res, 500, { error: 'Unable to log in' })
  }
}
