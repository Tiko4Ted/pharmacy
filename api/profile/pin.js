import { hashPin, recordActivity, sql, validateCredentials, verifyPin } from '../_lib/auth.js'
import { requireUser, profileError } from '../_lib/profile.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const body = await readJson(req)
    const currentPin = String(body.currentPin || '')
    const newPin = String(body.newPin || '')
    if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) return profileError(res, 'PIN must be 4 digits')
    const rows = await sql`SELECT pin_hash FROM duka_users WHERE id = ${user.id} LIMIT 1`
    if (!rows[0] || !(await verifyPin(currentPin, rows[0].pin_hash))) return json(res, 401, { error: 'Current PIN is incorrect' })
    if (currentPin === newPin) return profileError(res, 'Choose a different PIN')
    await sql`UPDATE duka_users SET pin_hash = ${await hashPin(newPin)}, updated_at = NOW() WHERE id = ${user.id}`
    await recordActivity(user.id, 'pin_changed')
    return json(res, 200, { ok: true })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('profile.pin failed', error)
    return json(res, 500, { error: 'Unable to change PIN' })
  }
}
