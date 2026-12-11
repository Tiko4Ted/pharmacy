import { publicSupplier, randomUUID, recordActivity, requireUser, sql, supplierSummaryQuery, cleanText } from '../_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from '../_lib/http.js'

export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    if (req.method === 'GET') {
      const rows = await supplierSummaryQuery(user.id)
      return json(res, 200, { suppliers: rows.map(publicSupplier) })
    }
    const body = await readJson(req)
    const name = cleanText(body.name, 120)
    const phone = cleanText(body.phone, 20)
    const products = cleanText(body.products, 240)
    const paymentTerms = cleanText(body.paymentTerms || 'Cash on delivery', 80)
    if (name.length < 2) return json(res, 400, { error: 'Enter the supplier name' })
    if (phone && !/^\+?[0-9]{9,15}$/.test(phone.replace(/[\s()-]/g, ''))) return json(res, 400, { error: 'Enter a valid supplier phone number' })
    try {
      const rows = await sql`INSERT INTO duka_suppliers (id, user_id, name, phone, products, payment_terms) VALUES (${randomUUID()}, ${user.id}, ${name}, ${phone}, ${products}, ${paymentTerms}) RETURNING id, name, phone, products, payment_terms, active`
      await recordActivity(user.id, 'supplier_created', { supplierId: rows[0].id })
      return json(res, 201, { supplier: publicSupplier({ ...rows[0], supplied_cents: 0, paid_cents: 0, balance_cents: 0 }) })
    } catch (error) {
      if (error.code === '23505') return json(res, 409, { error: 'A supplier with that name already exists' })
      throw error
    }
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('suppliers.index failed', error)
    return json(res, 500, { error: 'Unable to manage suppliers' })
  }
}
