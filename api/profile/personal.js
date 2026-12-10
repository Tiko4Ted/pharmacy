import { publicUser, recordActivity, sql } from '../_lib/auth.js'
import { requireUser, cleanText, profileError } from '../_lib/profile.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    if (req.method === 'GET') return json(res, 200, { user: publicUser(user) })
    const body = await readJson(req)
    const fullName = cleanText(body.fullName, 100)
    const phone = cleanText(body.phone, 20)
    if (fullName.length < 2) return profileError(res, 'Enter your full name')
    if (!/^\+?[0-9]{9,15}$/.test(phone.replace(/[\s()-]/g, ''))) return profileError(res, 'Enter a valid phone number')
    const normalizedPhone = phone.replace(/[\s()-]/g, '').replace(/^07/, '+254').replace(/^254/, '+')
    try {
      const rows = await sql`UPDATE duka_users SET full_name = ${fullName}, phone = ${normalizedPhone}, updated_at = NOW() WHERE id = ${user.id} RETURNING id, full_name, phone, shop_name`
      await recordActivity(user.id, 'personal_details_updated')
      return json(res, 200, { user: publicUser(rows[0]) })
    } catch (error) {
      if (error.code === '23505') return json(res, 409, { error: 'That phone number is already in use' })
      throw error
    }
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('profile.personal failed', error)
    return json(res, 500, { error: 'Unable to update personal details' })
  }
}
