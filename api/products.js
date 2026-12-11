import { cleanText, requireUser, sql, randomUUID, recordActivity } from './_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from './_lib/http.js'

const publicProduct = (row) => ({ id: row.id, name: row.name, sku: row.sku, unit: row.unit, active: row.active, supplierCount: Number(row.supplier_count || 0) })

export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    if (req.method === 'GET') {
      const rows = await sql`SELECT p.id, p.name, p.sku, p.unit, p.active, COUNT(sp.supplier_id)::int AS supplier_count FROM duka_products p LEFT JOIN duka_supplier_products sp ON sp.product_id = p.id AND sp.user_id = ${user.id} WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY p.name ASC LIMIT 500`
      return json(res, 200, { products: rows.map(publicProduct) })
    }
    const body = await readJson(req)
    const name = cleanText(body.name, 140)
    const sku = cleanText(body.sku, 60)
    const unit = cleanText(body.unit || 'unit', 30)
    if (name.length < 2) return json(res, 400, { error: 'Enter the product name' })
    try {
      const rows = await sql`INSERT INTO duka_products (id, user_id, name, sku, unit) VALUES (${randomUUID()}, ${user.id}, ${name}, ${sku}, ${unit}) RETURNING id, name, sku, unit, active`
      await recordActivity(user.id, 'product_created', { productId: rows[0].id })
      return json(res, 201, { product: publicProduct({ ...rows[0], supplier_count: 0 }) })
    } catch (error) {
      if (error.code === '23505') return json(res, 409, { error: 'A product with that name already exists' })
      throw error
    }
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('products failed', error)
    return json(res, 500, { error: 'Unable to manage products' })
  }
}
