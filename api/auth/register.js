import { createSession, hashPin, normalizePhone, publicUser, randomUUID, recordActivity, sql, validateCredentials } from '../_lib/auth.js'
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
    const credentialError = validateCredentials({ phone, pin })
    if (credentialError) return json(res, 400, { error: credentialError })
    const existing = await sql`SELECT id FROM duka_users WHERE phone = ${phone} LIMIT 1`
    if (existing.length) return json(res, 409, { error: 'An account already exists for this phone number' })
    const user = { id: randomUUID(), full_name: fullName, phone, shop_name: shopName, pin_hash: await hashPin(pin) }
    try {
      await sql`INSERT INTO duka_users (id, full_name, phone, shop_name, pin_hash) VALUES (${user.id}, ${user.full_name}, ${user.phone}, ${user.shop_name}, ${user.pin_hash})`
      await sql`INSERT INTO duka_user_notifications (user_id) VALUES (${user.id}) ON CONFLICT (user_id) DO NOTHING`
    } catch (error) {
      if (error.code === '23505') return json(res, 409, { error: 'An account already exists for this phone number' })
      throw error
    }
    const token = await createSession(user.id)
    await recordActivity(user.id, 'account_created')
    setSessionCookie(res, token)
    return json(res, 201, { user: publicUser(user) })
  } catch (error) {
    console.error('auth.register failed', error)
    return json(res, 500, { error: 'Unable to create account' })
  }
}
