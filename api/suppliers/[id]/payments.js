import { parseAmountCents, publicSupplier, randomUUID, recordActivity, requireUser, sql, supplierIdFromRequest, supplierSummaryQuery, cleanText } from '../../_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from '../../_lib/http.js'

const allowedMethods = new Set(['Cash', 'M-Pesa', 'Bank transfer'])

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supplierId = supplierIdFromRequest(req)
    const [supplier] = await supplierSummaryQuery(user.id, supplierId)
    if (!supplier) return json(res, 404, { error: 'Supplier not found' })
    if (req.method === 'GET') {
      const rows = await sql`SELECT id, amount_cents, method, note, created_at FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`
      return json(res, 200, { payments: rows.map((row) => ({ id: row.id, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, method: row.method, note: row.note, createdAt: row.created_at })) })
    }
    const body = await readJson(req)
    const amountCents = parseAmountCents(body.amount)
    const method = allowedMethods.has(body.method) ? body.method : 'Cash'
    const note = cleanText(body.note, 200)
    if (!amountCents) return json(res, 400, { error: 'Enter a valid payment amount' })
    const rows = await sql`
      INSERT INTO duka_supplier_payments (id, user_id, supplier_id, amount_cents, method, note)
      SELECT ${randomUUID()}, ${user.id}, ${supplierId}, ${amountCents}, ${method}, ${note}
      WHERE ${amountCents} <= (
        COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_supplies WHERE supplier_id = ${supplierId} AND user_id = ${user.id}), 0) -
        COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id}), 0)
      )
      RETURNING id, amount_cents, method, note, created_at
    `
    if (!rows[0]) return json(res, 409, { error: 'Payment is greater than the outstanding supplier balance' })
    await recordActivity(user.id, 'supplier_payment_recorded', { supplierId, amountCents })
    const [summary] = await supplierSummaryQuery(user.id, supplierId)
    return json(res, 201, { payment: { id: rows[0].id, amountCents, method, note, createdAt: rows[0].created_at }, supplier: publicSupplier(summary) })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('suppliers.payments failed', error)
    return json(res, 500, { error: 'Unable to manage supplier payments' })
  }
}
