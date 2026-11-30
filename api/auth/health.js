import { ensureAuthSchema, sql } from '../_lib/auth.js'
import { json, methodNotAllowed } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    await ensureAuthSchema()
    const rows = await sql`SELECT NOW() AS now`
    return json(res, 200, { ok: true, database: 'connected', now: rows[0]?.now })
  } catch (error) {
    console.error('auth.health failed', error)
    return json(res, 503, { ok: false, database: 'unavailable' })
  }
}
