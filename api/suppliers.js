import { cleanText, parseAmountCents, publicSupplier, randomUUID, recordActivity, requireUser, sql, supplierSummaryQuery } from './_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from './_lib/http.js'
import customerHandler from './_lib/customers.js'

const allowedMethods = new Set(['Cash', 'M-Pesa', 'Bank transfer'])
const publicSupply = (row) => ({ id: row.id, productId: row.product_id || null, productName: row.product_name || null, description: row.description, quantity: row.quantity ? Number(row.quantity) : null, unitCostCents: row.unit_cost_cents ? Number(row.unit_cost_cents) : null, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, createdAt: row.created_at })
const publicPayment = (row) => ({ id: row.id, amountCents: Number(row.amount_cents), amount: `KES ${(Number(row.amount_cents) / 100).toLocaleString('en-KE')}`, method: row.method, note: row.note, createdAt: row.created_at })

export default async function handler(req, res) {
  if (req.query?.customerApi === '1') return customerHandler(req, res)
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supplierId = cleanText(req.query?.supplierId, 80)
    const resource = cleanText(req.query?.resource, 20)
    if (!supplierId) {
      if (req.method === 'GET') return json(res, 200, { suppliers: (await supplierSummaryQuery(user.id)).map(publicSupplier) })
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req)
      const name = cleanText(body.name, 120); const phone = cleanText(body.phone, 20); const products = cleanText(body.products, 240); const paymentTerms = cleanText(body.paymentTerms || 'Cash on delivery', 80)
      if (name.length < 2) return json(res, 400, { error: 'Enter the supplier name' })
      if (phone && !/^\+?[0-9]{9,15}$/.test(phone.replace(/[\s()-]/g, ''))) return json(res, 400, { error: 'Enter a valid supplier phone number' })
      try {
        const rows = await sql`INSERT INTO duka_suppliers (id, user_id, name, phone, products, payment_terms) VALUES (${randomUUID()}, ${user.id}, ${name}, ${phone}, ${products}, ${paymentTerms}) RETURNING id, name, phone, products, payment_terms, active`
        await recordActivity(user.id, 'supplier_created', { supplierId: rows[0].id })
        return json(res, 201, { supplier: publicSupplier({ ...rows[0], supplied_cents: 0, paid_cents: 0, balance_cents: 0 }) })
      } catch (error) { if (error.code === '23505') return json(res, 409, { error: 'A supplier with that name already exists' }); throw error }
    }
    const [supplier] = await supplierSummaryQuery(user.id, supplierId)
    if (!supplier) return json(res, 404, { error: 'Supplier not found' })
    if (!resource && req.method === 'GET') {
      const [supplies, payments, products] = await Promise.all([
        sql`SELECT x.id, x.description, x.product_id, p.name AS product_name, x.quantity, x.unit_cost_cents, x.amount_cents, x.created_at FROM duka_supplier_supplies x LEFT JOIN duka_products p ON p.id = x.product_id AND p.user_id = ${user.id} WHERE x.supplier_id = ${supplierId} AND x.user_id = ${user.id} ORDER BY x.created_at DESC LIMIT 100`,
        sql`SELECT id, amount_cents, method, note, created_at FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`,
        sql`SELECT p.id, p.name, p.sku, p.unit FROM duka_supplier_products sp JOIN duka_products p ON p.id = sp.product_id WHERE sp.supplier_id = ${supplierId} AND sp.user_id = ${user.id} ORDER BY p.name ASC`,
      ])
      return json(res, 200, { supplier: { ...publicSupplier(supplier), products: products.map((row) => ({ id: row.id, name: row.name, sku: row.sku, unit: row.unit })), supplies: supplies.map(publicSupply), payments: payments.map(publicPayment) } })
    }
    if (!resource && req.method === 'PATCH') {
      const body = await readJson(req); const name = cleanText(body.name, 120); const phone = cleanText(body.phone, 20); const products = cleanText(body.products, 240); const paymentTerms = cleanText(body.paymentTerms || 'Cash on delivery', 80); const active = typeof body.active === 'boolean' ? body.active : true
      if (name.length < 2) return json(res, 400, { error: 'Enter the supplier name' })
      await sql`UPDATE duka_suppliers SET name = ${name}, phone = ${phone}, products = ${products}, payment_terms = ${paymentTerms}, active = ${active}, updated_at = NOW() WHERE id = ${supplierId} AND user_id = ${user.id}`
      await recordActivity(user.id, 'supplier_updated', { supplierId }); const [summary] = await supplierSummaryQuery(user.id, supplierId)
      return json(res, 200, { supplier: publicSupplier(summary) })
    }
    if (resource === 'supplies') {
      if (req.method === 'GET') return json(res, 200, { supplies: (await sql`SELECT x.id, x.description, x.product_id, p.name AS product_name, x.quantity, x.unit_cost_cents, x.amount_cents, x.created_at FROM duka_supplier_supplies x LEFT JOIN duka_products p ON p.id = x.product_id AND p.user_id = ${user.id} WHERE x.supplier_id = ${supplierId} AND x.user_id = ${user.id} ORDER BY x.created_at DESC LIMIT 100`).map(publicSupply) })
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req); const description = cleanText(body.description, 160); const productId = cleanText(body.productId, 80); const quantity = Number.parseInt(body.quantity, 10); const unitCostCents = parseAmountCents(body.unitCost); const amountCents = parseAmountCents(body.amount) || (Number.isSafeInteger(quantity) && quantity > 0 && unitCostCents ? quantity * unitCostCents : null)
      if (description.length < 2) return json(res, 400, { error: 'Describe the supply' })
      if (!productId || !Number.isSafeInteger(quantity) || quantity <= 0 || !unitCostCents) return json(res, 400, { error: 'Select a product, quantity, and unit cost' })
      if (!amountCents) return json(res, 400, { error: 'Enter a valid supply cost' })
      const product = await sql`SELECT id FROM duka_products WHERE id = ${productId} AND user_id = ${user.id} AND active = TRUE LIMIT 1`
      if (!product[0]) return json(res, 400, { error: 'Product not found' })
      await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplierId}, ${productId}, ${user.id}) ON CONFLICT DO NOTHING`
      const rows = await sql`INSERT INTO duka_supplier_supplies (id, user_id, supplier_id, product_id, description, quantity, unit_cost_cents, amount_cents) VALUES (${randomUUID()}, ${user.id}, ${supplierId}, ${productId}, ${description}, ${quantity}, ${unitCostCents}, ${amountCents}) RETURNING id, product_id, description, quantity, unit_cost_cents, amount_cents, created_at`
      await recordActivity(user.id, 'supplier_supply_recorded', { supplierId, amountCents }); const [summary] = await supplierSummaryQuery(user.id, supplierId)
      return json(res, 201, { supply: publicSupply({ ...rows[0], product_name: product[0].name }), supplier: publicSupplier(summary) })
    }
    if (resource === 'products') {
      if (req.method === 'GET') {
        const rows = await sql`SELECT p.id, p.name, p.sku, p.unit, p.active, sp.created_at AS linked_at FROM duka_supplier_products sp JOIN duka_products p ON p.id = sp.product_id WHERE sp.supplier_id = ${supplierId} AND sp.user_id = ${user.id} ORDER BY p.name ASC`
        return json(res, 200, { products: rows.map((row) => ({ id: row.id, name: row.name, sku: row.sku, unit: row.unit, active: row.active, linkedAt: row.linked_at })) })
      }
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req); const productId = cleanText(body.productId, 80)
      if (!productId) return json(res, 400, { error: 'Product id is required' })
      const product = await sql`SELECT id FROM duka_products WHERE id = ${productId} AND user_id = ${user.id} AND active = TRUE LIMIT 1`
      if (!product[0]) return json(res, 404, { error: 'Product not found' })
      await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplierId}, ${productId}, ${user.id}) ON CONFLICT DO NOTHING`
      await recordActivity(user.id, 'supplier_product_linked', { supplierId, productId })
      return json(res, 201, { ok: true, supplierId, productId })
    }
    if (resource === 'payments') {
      if (req.method === 'GET') return json(res, 200, { payments: (await sql`SELECT id, amount_cents, method, note, created_at FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`).map(publicPayment) })
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req); const amountCents = parseAmountCents(body.amount); const method = allowedMethods.has(body.method) ? body.method : 'Cash'; const note = cleanText(body.note, 200)
      if (!amountCents) return json(res, 400, { error: 'Enter a valid payment amount' })
      const rows = await sql`INSERT INTO duka_supplier_payments (id, user_id, supplier_id, amount_cents, method, note) SELECT ${randomUUID()}, ${user.id}, ${supplierId}, ${amountCents}, ${method}, ${note} WHERE ${amountCents} <= (COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_supplies WHERE supplier_id = ${supplierId} AND user_id = ${user.id}), 0) - COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_payments WHERE supplier_id = ${supplierId} AND user_id = ${user.id}), 0)) RETURNING id, amount_cents, method, note, created_at`
      if (!rows[0]) return json(res, 409, { error: 'Payment is greater than the outstanding supplier balance' })
      await recordActivity(user.id, 'supplier_payment_recorded', { supplierId, amountCents }); const [summary] = await supplierSummaryQuery(user.id, supplierId)
      return json(res, 201, { payment: publicPayment(rows[0]), supplier: publicSupplier(summary) })
    }
    return json(res, 404, { error: 'Supplier route not found' })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    if (error.code === '23505') return json(res, 409, { error: 'A supplier with that name already exists' })
    console.error('suppliers failed', error); return json(res, 500, { error: 'Unable to manage supplier' })
  }
}
