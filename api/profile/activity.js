import { sql } from '../_lib/auth.js'
import { requireUser } from '../_lib/profile.js'
import { json, methodNotAllowed } from '../_lib/http.js'

const labels = { account_created: 'Account created', login: 'Signed in', personal_details_updated: 'Personal details updated', shop_details_updated: 'Shop details updated', pin_changed: 'PIN changed', notification_preferences_updated: 'Notification preferences updated' }

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const rows = await sql`SELECT event_type, created_at FROM duka_account_activity WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 50`
    return json(res, 200, { activities: rows.map((row) => ({ type: row.event_type, label: labels[row.event_type] || 'Account activity', createdAt: row.created_at })) })
  } catch (error) {
    console.error('profile.activity failed', error)
    return json(res, 500, { error: 'Unable to load account activity' })
  }
}
