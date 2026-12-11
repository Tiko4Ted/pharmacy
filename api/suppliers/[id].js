import { publicSupplier, recordActivity, requireUser, sql, supplierIdFromRequest, supplierSummaryQuery, cleanText } from '../_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (!['GET', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supplierId = supplierIdFromRequest(req)
    if (!supplierId) return json(res, 400, { error: 'Supplier id is required' })
    if (req.method === 'GET') {
      const rows = await supplierSummaryQuery(user.id, supplierId)
      if (!rows[0]) return json(res, 404, { error: 'Supplier not found' })
      const [supplies, payments] = await Promise.all([
        sql`SELECT id, description, amount_cents, created_at FROM duka_supplier_supplies WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`,
        sql`SELECT id, amount_cents, method, note, created_at FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`,
      ])
      return json(res, 200, { supplier: { ...publicSupplier(rows[0]), supplies: supplies.map((row) => ({ id: row.id, description: row.description, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, createdAt: row.created_at })), payments: payments.map((row) => ({ id: row.id, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, method: row.method, note: row.note, createdAt: row.created_at })) } })
    }
    const body = await readJson(req)
    const name = cleanText(body.name, 120)
    const phone = cleanText(body.phone, 20)
    const products = cleanText(body.products, 240)
    const paymentTerms = cleanText(body.paymentTerms || 'Cash on delivery', 80)
    const active = typeof body.active === 'boolean' ? body.active : true
    if (name.length < 2) return json(res, 400, { error: 'Enter the supplier name' })
    const rows = await sql`UPDATE duka_suppliers SET name = ${name}, phone = ${phone}, products = ${products}, payment_terms = ${paymentTerms}, active = ${active}, updated_at = NOW() WHERE id = ${supplierId} AND user_id = ${user.id} RETURNING id, name, phone, products, payment_terms, active`
    if (!rows[0]) return json(res, 404, { error: 'Supplier not found' })
    await recordActivity(user.id, 'supplier_updated', { supplierId })
    const [summary] = await supplierSummaryQuery(user.id, supplierId)
    return json(res, 200, { supplier: publicSupplier(summary) })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    if (error.code === '23505') return json(res, 409, { error: 'A supplier with that name already exists' })
    console.error('suppliers.detail failed', error)
    return json(res, 500, { error: 'Unable to load supplier' })
  }
}
