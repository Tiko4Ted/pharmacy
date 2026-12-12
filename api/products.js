import { normalizePhone } from './_lib/auth.js'
import { cleanText, parseAmountCents, requireUser, sql, randomUUID, recordActivity } from './_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from './_lib/http.js'

const publicProduct = (row) => ({ id: row.id, name: row.name, sku: row.sku, unit: row.unit, active: row.active, supplierCount: Number(row.supplier_count || 0) })
const publicStock = (row) => ({ id: row.id, productId: row.product_id, name: row.name, sku: row.sku, unit: row.unit, quantity: Number(row.quantity || 0), status: row.status, shelfLocation: row.shelf_location || '', reorderLevel: Number(row.reorder_level || 0), updatedAt: row.updated_at })
const publicOrder = (row) => ({ id: row.id, productId: row.product_id, productName: row.product_name, supplierId: row.supplier_id, supplierName: row.supplier_name, supplierPhone: row.supplier_phone, quantity: Number(row.quantity), status: row.status, messageStatus: row.message_status, createdAt: row.created_at })

const sendSupplierMessage = async ({ phone, message }) => {
  if (phone && !/^\+?[0-9]{9,15}$/.test(phone)) return { status: 'no_recipient', reference: '' }
  const username = process.env.AFRICASTALKING_USERNAME
  const apiKey = process.env.AFRICASTALKING_API_KEY
  if (!phone || !username || !apiKey) return { status: 'not_configured', reference: '' }
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4000)
    const response = await fetch('https://api.africastalking.com/version1/messaging', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', apiKey }, body: new URLSearchParams({ username, to: phone, message, ...(process.env.AFRICASTALKING_SENDER_ID ? { from: process.env.AFRICASTALKING_SENDER_ID } : {}) }), signal: controller.signal })
    clearTimeout(timeout)
    const payload = await response.json().catch(() => ({}))
    return { status: response.ok ? 'sent' : 'failed', reference: payload?.SMSMessageData?.Recipients?.[0]?.messageId || '' }
  } catch { return { status: 'failed', reference: '' } }
}

const getProduct = async (userId, productId) => (await sql`SELECT id, name, sku, unit FROM duka_products WHERE id = ${productId} AND user_id = ${userId} AND active = TRUE LIMIT 1`)[0]

export default async function handler(req, res) {
  if (!['GET', 'POST', 'PATCH'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'PATCH'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const resource = cleanText(req.query?.resource, 20)
    const productId = cleanText(req.query?.productId, 80)

    if (resource === 'seed') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
      const supplierSpecs = [
        { name: 'Mediplus Pharmacy Wholesalers', phone: '+254711200101', terms: '30 days credit' },
        { name: 'Laborex Kenya', phone: '+254711200102', terms: '14 days credit' },
        { name: 'Surgipharm East Africa', phone: '+254711200103', terms: 'Cash on delivery' },
      ]
      const productSpecs = [
        { name: 'Paracetamol 500mg', sku: 'PCM-500', unit: 'pack', quantity: 42, reorder: 12, shelf: 'Shelf A1', cost: '35', supplier: 0 },
        { name: 'Amoxicillin 500mg', sku: 'AMX-500', unit: 'pack', quantity: 18, reorder: 8, shelf: 'Shelf A2', cost: '180', supplier: 0 },
        { name: 'ORS Sachets', sku: 'ORS-001', unit: 'pack', quantity: 30, reorder: 10, shelf: 'Shelf B1', cost: '25', supplier: 1 },
        { name: 'Artemether-Lumefantrine 20/120mg', sku: 'ALU-20120', unit: 'pack', quantity: 14, reorder: 6, shelf: 'Shelf B2', cost: '240', supplier: 1 },
        { name: 'Omeprazole 20mg', sku: 'OMP-020', unit: 'pack', quantity: 26, reorder: 8, shelf: 'Shelf C1', cost: '95', supplier: 0 },
        { name: 'Cetirizine 10mg', sku: 'CTZ-010', unit: 'pack', quantity: 9, reorder: 10, shelf: 'Shelf C2', cost: '60', supplier: 2 },
        { name: 'Depo-Provera Injection', sku: 'DPO-150', unit: 'dose', quantity: 5, reorder: 4, shelf: 'Fridge 1', cost: '450', supplier: 2 },
        { name: 'Vitamin C 500mg', sku: 'VTC-500', unit: 'pack', quantity: 34, reorder: 10, shelf: 'Shelf D1', cost: '110', supplier: 1 },
      ]
      const suppliers = []
      for (const spec of supplierSpecs) {
        let row = (await sql`SELECT id, name FROM duka_suppliers WHERE user_id = ${user.id} AND LOWER(name) = LOWER(${spec.name}) LIMIT 1`)[0]
        if (!row) row = (await sql`INSERT INTO duka_suppliers (id, user_id, name, phone, products, payment_terms) VALUES (${randomUUID()}, ${user.id}, ${spec.name}, ${spec.phone}, 'Pharmacy products', ${spec.terms}) RETURNING id, name`)[0]
        suppliers.push(row)
      }
      let stockSeeded = 0; let productsCreated = 0
      for (const spec of productSpecs) {
        let product = (await sql`SELECT id, name, sku, unit FROM duka_products WHERE user_id = ${user.id} AND LOWER(name) = LOWER(${spec.name}) LIMIT 1`)[0]
        if (!product) { product = (await sql`INSERT INTO duka_products (id, user_id, name, sku, unit) VALUES (${randomUUID()}, ${user.id}, ${spec.name}, ${spec.sku}, ${spec.unit}) RETURNING id, name, sku, unit`)[0]; productsCreated += 1 }
        const supplier = suppliers[spec.supplier]
        await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplier.id}, ${product.id}, ${user.id}) ON CONFLICT DO NOTHING`
        const inventory = await sql`SELECT product_id FROM duka_inventory WHERE user_id = ${user.id} AND product_id = ${product.id} LIMIT 1`
        if (!inventory[0]) {
          const costCents = parseAmountCents(spec.cost)
          await sql`INSERT INTO duka_inventory (user_id, product_id, quantity, status, shelf_location, reorder_level) VALUES (${user.id}, ${product.id}, ${spec.quantity}, ${spec.quantity <= spec.reorder ? 'Low' : 'Healthy'}, ${spec.shelf}, ${spec.reorder})`
          await sql`INSERT INTO duka_supplier_supplies (id, user_id, supplier_id, product_id, description, quantity, unit_cost_cents, amount_cents) VALUES (${randomUUID()}, ${user.id}, ${supplier.id}, ${product.id}, ${`Opening stock: ${product.name}`}, ${spec.quantity}, ${costCents}, ${spec.quantity * costCents})`
          stockSeeded += 1
        }
      }
      await recordActivity(user.id, 'pharmacy_sample_data_loaded', { suppliers: suppliers.length, productsCreated, stockSeeded })
      return json(res, 201, { ok: true, suppliersAdded: suppliers.length, productsCreated, stockSeeded })
    }

    if (resource === 'stock') {
      if (req.method === 'GET') {
        const rows = await sql`SELECT p.id, p.id AS product_id, p.name, p.sku, p.unit, COALESCE(i.quantity, 0) AS quantity, COALESCE(i.status, 'Healthy') AS status, COALESCE(i.shelf_location, '') AS shelf_location, COALESCE(i.reorder_level, 10) AS reorder_level, i.updated_at FROM duka_products p LEFT JOIN duka_inventory i ON i.product_id = p.id AND i.user_id = ${user.id} WHERE p.user_id = ${user.id} AND p.active = TRUE ORDER BY p.name ASC LIMIT 500`
        return json(res, 200, { stock: rows.map(publicStock) })
      }
      if (req.method === 'POST') {
        const body = await readJson(req)
        const productName = cleanText(body.productName, 140); const sku = cleanText(body.sku, 60); const unit = cleanText(body.unit || 'unit', 30); const quantity = Number.parseInt(body.quantity, 10); const reorderLevel = body.reorderLevel === undefined ? 10 : Number.parseInt(body.reorderLevel, 10); const shelfLocation = cleanText(body.shelfLocation, 80); const unitCostCents = body.unitCost ? parseAmountCents(body.unitCost) : null; const supplierId = cleanText(body.supplierId, 80)
        if (productName.length < 2) return json(res, 400, { error: 'Enter the product name' })
        if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(reorderLevel) || reorderLevel < 0) return json(res, 400, { error: 'Enter valid stock counts' })
        let product = (await sql`SELECT id, name, sku, unit FROM duka_products WHERE user_id = ${user.id} AND LOWER(name) = LOWER(${productName}) LIMIT 1`)[0]
        if (!product) {
          const created = await sql`INSERT INTO duka_products (id, user_id, name, sku, unit) VALUES (${randomUUID()}, ${user.id}, ${productName}, ${sku}, ${unit}) RETURNING id, name, sku, unit`
          product = created[0]
        }
        if (supplierId) {
          const supplier = await sql`SELECT id FROM duka_suppliers WHERE id = ${supplierId} AND user_id = ${user.id} AND active = TRUE LIMIT 1`
          if (!supplier[0]) return json(res, 404, { error: 'Supplier not found' })
          await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplierId}, ${product.id}, ${user.id}) ON CONFLICT DO NOTHING`
          if (unitCostCents) await sql`INSERT INTO duka_supplier_supplies (id, user_id, supplier_id, product_id, description, quantity, unit_cost_cents, amount_cents) VALUES (${randomUUID()}, ${user.id}, ${supplierId}, ${product.id}, ${`Initial stock: ${product.name}`}, ${quantity}, ${unitCostCents}, ${quantity * unitCostCents})`
        }
        const status = cleanText(body.status || (quantity <= 0 ? 'Out of stock' : quantity <= reorderLevel ? 'Low' : 'Healthy'), 40)
        const rows = await sql`INSERT INTO duka_inventory (user_id, product_id, quantity, status, shelf_location, reorder_level, updated_at) VALUES (${user.id}, ${product.id}, ${quantity}, ${status}, ${shelfLocation}, ${reorderLevel}, NOW()) ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = duka_inventory.quantity + EXCLUDED.quantity, status = EXCLUDED.status, shelf_location = EXCLUDED.shelf_location, reorder_level = EXCLUDED.reorder_level, updated_at = NOW() RETURNING user_id, product_id, quantity, status, shelf_location, reorder_level, updated_at`
        await recordActivity(user.id, 'stock_received', { productId: product.id, quantity })
        return json(res, 201, { stock: publicStock({ ...rows[0], id: product.id, product_id: product.id, name: product.name, sku: product.sku, unit: product.unit }) })
      }
      if (req.method !== 'PATCH' || !productId) return json(res, 400, { error: 'Product id is required' })
      const body = await readJson(req); const quantity = Number.parseInt(body.quantity, 10); const reorderLevel = body.reorderLevel === undefined ? 10 : Number.parseInt(body.reorderLevel, 10); const status = cleanText(body.status || (quantity <= 0 ? 'Out of stock' : quantity <= reorderLevel ? 'Low' : 'Healthy'), 40); const shelfLocation = cleanText(body.shelfLocation, 80)
      if (!Number.isSafeInteger(quantity) || quantity < 0 || !Number.isSafeInteger(reorderLevel) || reorderLevel < 0) return json(res, 400, { error: 'Enter valid inventory counts' })
      if (!(await getProduct(user.id, productId))) return json(res, 404, { error: 'Product not found' })
      const rows = await sql`INSERT INTO duka_inventory (user_id, product_id, quantity, status, shelf_location, reorder_level, updated_at) VALUES (${user.id}, ${productId}, ${quantity}, ${status}, ${shelfLocation}, ${reorderLevel}, NOW()) ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity, status = EXCLUDED.status, shelf_location = EXCLUDED.shelf_location, reorder_level = EXCLUDED.reorder_level, updated_at = NOW() RETURNING user_id, product_id, quantity, status, shelf_location, reorder_level, updated_at`
      await recordActivity(user.id, 'inventory_updated', { productId, quantity })
      const product = await getProduct(user.id, productId)
      return json(res, 200, { stock: publicStock({ ...rows[0], id: product.id, product_id: product.id, name: product.name, sku: product.sku, unit: product.unit }) })
    }

    if (resource === 'orders') {
      if (req.method === 'GET') {
        const rows = await sql`SELECT o.id, o.product_id, p.name AS product_name, o.supplier_id, o.supplier_name, o.supplier_phone, o.quantity, o.status, o.message_status, o.created_at FROM duka_supplier_orders o JOIN duka_products p ON p.id = o.product_id WHERE o.user_id = ${user.id} ORDER BY o.created_at DESC LIMIT 100`
        return json(res, 200, { orders: rows.map(publicOrder) })
      }
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req); const product = await getProduct(user.id, cleanText(body.productId, 80)); const quantity = Number.parseInt(body.quantity, 10)
      if (!product) return json(res, 404, { error: 'Product not found' })
      if (!Number.isSafeInteger(quantity) || quantity <= 0) return json(res, 400, { error: 'Enter a valid order quantity' })
      let supplierId = cleanText(body.supplierId, 80); let supplierName = ''; let supplierPhone = ''
      if (supplierId) {
        const rows = await sql`SELECT id, name, phone FROM duka_suppliers WHERE id = ${supplierId} AND user_id = ${user.id} AND active = TRUE LIMIT 1`
        if (!rows[0]) return json(res, 404, { error: 'Supplier not found' })
        supplierName = rows[0].name; supplierPhone = normalizePhone(rows[0].phone)
        await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplierId}, ${product.id}, ${user.id}) ON CONFLICT DO NOTHING`
      } else if (body.newSupplier?.name) {
        supplierName = cleanText(body.newSupplier.name, 120); supplierPhone = normalizePhone(cleanText(body.newSupplier.phone, 20))
        const existing = await sql`SELECT id FROM duka_suppliers WHERE user_id = ${user.id} AND name = ${supplierName} LIMIT 1`
        if (existing[0]) supplierId = existing[0].id
        else {
          const created = await sql`INSERT INTO duka_suppliers (id, user_id, name, phone, products, payment_terms) VALUES (${randomUUID()}, ${user.id}, ${supplierName}, ${supplierPhone}, ${product.name}, 'One-time order') RETURNING id`
          supplierId = created[0].id
        }
        await sql`INSERT INTO duka_supplier_products (supplier_id, product_id, user_id) VALUES (${supplierId}, ${product.id}, ${user.id}) ON CONFLICT DO NOTHING`
      } else {
        supplierName = cleanText(body.oneTimeSupplier?.name, 120); supplierPhone = normalizePhone(cleanText(body.oneTimeSupplier?.phone, 20)); supplierId = ''
      }
      const messageBody = `Order from ${user.shop_name}: ${quantity} ${product.unit}(s) of ${product.name}. Shop contact: ${user.phone}.`
      const message = await sendSupplierMessage({ phone: supplierPhone, message: messageBody })
      const rows = await sql`INSERT INTO duka_supplier_orders (id, user_id, product_id, supplier_id, supplier_name, supplier_phone, quantity, message_status, message_reference, message_body) VALUES (${randomUUID()}, ${user.id}, ${product.id}, ${supplierId || null}, ${supplierName}, ${supplierPhone}, ${quantity}, ${message.status}, ${message.reference}, ${messageBody}) RETURNING id, product_id, supplier_id, supplier_name, supplier_phone, quantity, status, message_status, created_at`
      await recordActivity(user.id, 'stock_order_created', { productId: product.id, supplierId: supplierId || null, quantity })
      return json(res, 201, { order: publicOrder({ ...rows[0], product_name: product.name }) })
    }

    if (req.method === 'GET') {
      const rows = await sql`SELECT p.id, p.name, p.sku, p.unit, p.active, COUNT(sp.supplier_id)::int AS supplier_count FROM duka_products p LEFT JOIN duka_supplier_products sp ON sp.product_id = p.id AND sp.user_id = ${user.id} WHERE p.user_id = ${user.id} GROUP BY p.id ORDER BY p.name ASC LIMIT 500`
      return json(res, 200, { products: rows.map(publicProduct) })
    }
    if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
    const body = await readJson(req); const name = cleanText(body.name, 140); const sku = cleanText(body.sku, 60); const unit = cleanText(body.unit || 'unit', 30)
    if (name.length < 2) return json(res, 400, { error: 'Enter the product name' })
    try {
      const rows = await sql`INSERT INTO duka_products (id, user_id, name, sku, unit) VALUES (${randomUUID()}, ${user.id}, ${name}, ${sku}, ${unit}) RETURNING id, name, sku, unit, active`
      await recordActivity(user.id, 'product_created', { productId: rows[0].id })
      return json(res, 201, { product: publicProduct({ ...rows[0], supplier_count: 0 }) })
    } catch (error) { if (error.code === '23505') return json(res, 409, { error: 'A product with that name already exists' }); throw error }
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('products failed', error); return json(res, 500, { error: 'Unable to manage products' })
  }
}
