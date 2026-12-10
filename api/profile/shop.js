import { publicUser, recordActivity, sql } from '../_lib/auth.js'
import { requireUser, cleanText, profileError } from '../_lib/profile.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    if (req.method === 'GET') return json(res, 200, { shop: { shopName: user.shop_name } })
    const body = await readJson(req)
    const shopName = cleanText(body.shopName, 120)
    if (shopName.length < 2) return profileError(res, 'Enter your shop name')
    const rows = await sql`UPDATE duka_users SET shop_name = ${shopName}, updated_at = NOW() WHERE id = ${user.id} RETURNING id, full_name, phone, shop_name`
    await recordActivity(user.id, 'shop_details_updated')
    return json(res, 200, { user: publicUser(rows[0]) })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('profile.shop failed', error)
    return json(res, 500, { error: 'Unable to update shop details' })
  }
}
