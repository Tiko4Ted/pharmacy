import { ensureAuthSchema, createSession, normalizePhone, publicUser, verifyPin } from '../_lib/auth.js'
import { json, methodNotAllowed, readJson, setSessionCookie } from '../_lib/http.js'
import { sql } from '../_lib/auth.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const body = await readJson(req)
    const phone = normalizePhone(body.phone)
    const pin = String(body.pin || '')
    if (!/^\+?[0-9]{9,15}$/.test(phone) || !/^\d{4}$/.test(pin)) return json(res, 400, { error: 'Enter a valid phone number and 4-digit PIN' })
    await ensureAuthSchema()
    const rows = await sql`SELECT id, full_name, phone, shop_name, pin_hash FROM duka_users WHERE phone = ${phone} LIMIT 1`
    const user = rows[0]
    if (!user || !verifyPin(pin, user.pin_hash)) return json(res, 401, { error: 'Phone number or PIN is incorrect' })
    const token = await createSession(user.id)
    setSessionCookie(res, token)
    return json(res, 200, { user: publicUser(user) })
  } catch (error) {
    console.error('auth.login failed', error)
    return json(res, 500, { error: 'Unable to log in' })
  }
}
