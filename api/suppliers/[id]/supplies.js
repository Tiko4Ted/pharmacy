import { cleanText, parseAmountCents, publicSupplier, randomUUID, recordActivity, requireUser, sql, supplierIdFromRequest, supplierSummaryQuery } from '../../_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from '../../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supplierId = supplierIdFromRequest(req)
    const [supplier] = await supplierSummaryQuery(user.id, supplierId)
    if (!supplier) return json(res, 404, { error: 'Supplier not found' })
    if (req.method === 'GET') {
      const rows = await sql`SELECT id, description, amount_cents, created_at FROM duka_supplier_supplies WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`
      return json(res, 200, { supplies: rows.map((row) => ({ id: row.id, description: row.description, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, createdAt: row.created_at })) })
    }
    const body = await readJson(req)
    const description = cleanText(body.description, 160)
    const amountCents = parseAmountCents(body.amount)
    if (description.length < 2) return json(res, 400, { error: 'Describe the supply' })
    if (!amountCents) return json(res, 400, { error: 'Enter a valid supply cost' })
    const rows = await sql`INSERT INTO duka_supplier_supplies (id, user_id, supplier_id, description, amount_cents) VALUES (${randomUUID()}, ${user.id}, ${supplierId}, ${description}, ${amountCents}) RETURNING id, description, amount_cents, created_at`
    await recordActivity(user.id, 'supplier_supply_recorded', { supplierId, amountCents })
    const [summary] = await supplierSummaryQuery(user.id, supplierId)
    return json(res, 201, { supply: { id: rows[0].id, description: rows[0].description, amountCents, createdAt: rows[0].created_at }, supplier: publicSupplier(summary) })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('suppliers.supplies failed', error)
    return json(res, 500, { error: 'Unable to manage supplier supplies' })
  }
}
