import { ensureAuthSchema, createSession, hashPin, normalizePhone, publicUser, randomUUID, sql } from '../_lib/auth.js'
import { json, methodNotAllowed, readJson, setSessionCookie } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const body = await readJson(req)
    const fullName = String(body.fullName || '').trim()
    const shopName = String(body.shopName || '').trim()
    const phone = normalizePhone(body.phone)
    const pin = String(body.pin || '')
    if (!fullName || !shopName) return json(res, 400, { error: 'Full name and shop name are required' })
    if (!/^\+?[0-9]{9,15}$/.test(phone)) return json(res, 400, { error: 'Enter a valid phone number' })
    if (!/^\d{4}$/.test(pin)) return json(res, 400, { error: 'PIN must be 4 digits' })
    await ensureAuthSchema()
    const existing = await sql`SELECT id FROM duka_users WHERE phone = ${phone} LIMIT 1`
    if (existing.length) return json(res, 409, { error: 'An account already exists for this phone number' })
    const user = { id: randomUUID(), full_name: fullName, phone, shop_name: shopName, pin_hash: hashPin(pin) }
    await sql`INSERT INTO duka_users (id, full_name, phone, shop_name, pin_hash) VALUES (${user.id}, ${user.full_name}, ${user.phone}, ${user.shop_name}, ${user.pin_hash})`
    const token = await createSession(user.id)
    setSessionCookie(res, token)
    return json(res, 201, { user: publicUser(user) })
  } catch (error) {
    console.error('auth.register failed', error)
    return json(res, 500, { error: 'Unable to create account' })
  }
}
