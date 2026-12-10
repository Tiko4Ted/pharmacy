import { publicNotifications, recordActivity, sql } from '../_lib/auth.js'
import { requireUser } from '../_lib/profile.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    if (req.method === 'GET') {
      const rows = await sql`SELECT sms_reminders, family_planning_reminders, login_alerts FROM duka_user_notifications WHERE user_id = ${user.id} LIMIT 1`
      return json(res, 200, { notifications: publicNotifications(rows[0]) })
    }
    const body = await readJson(req)
    const current = await sql`SELECT sms_reminders, family_planning_reminders, login_alerts FROM duka_user_notifications WHERE user_id = ${user.id} LIMIT 1`
    const previous = publicNotifications(current[0])
    const next = {
      smsReminders: typeof body.smsReminders === 'boolean' ? body.smsReminders : previous.smsReminders,
      familyPlanningReminders: typeof body.familyPlanningReminders === 'boolean' ? body.familyPlanningReminders : previous.familyPlanningReminders,
      loginAlerts: typeof body.loginAlerts === 'boolean' ? body.loginAlerts : previous.loginAlerts,
    }
    await sql`INSERT INTO duka_user_notifications (user_id, sms_reminders, family_planning_reminders, login_alerts, updated_at) VALUES (${user.id}, ${next.smsReminders}, ${next.familyPlanningReminders}, ${next.loginAlerts}, NOW()) ON CONFLICT (user_id) DO UPDATE SET sms_reminders = EXCLUDED.sms_reminders, family_planning_reminders = EXCLUDED.family_planning_reminders, login_alerts = EXCLUDED.login_alerts, updated_at = NOW()`
    await recordActivity(user.id, 'notification_preferences_updated')
    return json(res, 200, { notifications: next })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('profile.notifications failed', error)
    return json(res, 500, { error: 'Unable to update notifications' })
  }
}
