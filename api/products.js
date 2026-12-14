import { ensureSalesSchema, normalizePhone } from './_lib/auth.js'
import { cleanText, parseAmountCents, requireUser, sql, randomUUID, recordActivity } from './_lib/suppliers.js'
import { json, methodNotAllowed, readJson } from './_lib/http.js'

const publicProduct = (row) => ({ id: row.id, name: row.name, sku: row.sku, unit: row.unit, active: row.active, supplierCount: Number(row.supplier_count || 0) })
const publicStock = (row) => ({ id: row.id, productId: row.product_id, name: row.name, sku: row.sku, unit: row.unit, quantity: Number(row.quantity || 0), status: row.status, shelfLocation: row.shelf_location || '', reorderLevel: Number(row.reorder_level || 0), updatedAt: row.updated_at })
const publicOrder = (row) => ({ id: row.id, productId: row.product_id, productName: row.product_name, supplierId: row.supplier_id, supplierName: row.supplier_name, supplierPhone: row.supplier_phone, quantity: Number(row.quantity), status: row.status, messageStatus: row.message_status, createdAt: row.created_at })
const publicSaleItem = (row) => ({ id: row.id, saleId: row.sale_id, receiptNumber: row.receipt_number, productId: row.product_id, productName: row.product_name, quantity: Number(row.quantity), unitPriceCents: Number(row.unit_price_cents), unitPrice: `KES ${(Number(row.unit_price_cents) / 100).toLocaleString('en-KE')}`, lineTotalCents: Number(row.line_total_cents), lineTotal: `KES ${(Number(row.line_total_cents) / 100).toLocaleString('en-KE')}`, paymentMethod: row.payment_method, customerName: row.customer_name, createdAt: row.created_at })
const publicSale = (row) => ({ id: row.id, receiptNumber: row.receipt_number, customerName: row.customer_name, paymentMethod: row.payment_method, totalCents: Number(row.total_cents), total: `KES ${(Number(row.total_cents) / 100).toLocaleString('en-KE')}`, createdAt: row.created_at, items: row.items || [] })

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

    if (resource === 'dashboard') {
      if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
      await ensureSalesSchema()
      const [todayRows, yesterdayRows, mpesaRows, debtRows, weekRows, periodRows, topRows, recentRows] = await Promise.all([
        sql`SELECT COALESCE(SUM(total_cents), 0)::int AS total_cents, COUNT(*)::int AS receipts FROM duka_sales WHERE user_id = ${user.id} AND created_at >= CURRENT_DATE`,
        sql`SELECT COALESCE(SUM(total_cents), 0)::int AS total_cents FROM duka_sales WHERE user_id = ${user.id} AND created_at >= CURRENT_DATE - INTERVAL '1 day' AND created_at < CURRENT_DATE`,
        sql`SELECT COALESCE(SUM(total_cents), 0)::int AS total_cents, COUNT(*)::int AS payments FROM duka_sales WHERE user_id = ${user.id} AND payment_method = 'M-Pesa' AND created_at >= CURRENT_DATE`,
        sql`SELECT COALESCE(SUM(credit_balance_cents), 0)::int AS total_cents, COUNT(*) FILTER (WHERE credit_balance_cents > 0)::int AS customers FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE`,
        sql`SELECT DATE(created_at) AS day, COALESCE(SUM(total_cents), 0)::int AS total_cents FROM duka_sales WHERE user_id = ${user.id} AND created_at >= CURRENT_DATE - INTERVAL '6 days' GROUP BY DATE(created_at) ORDER BY day ASC`,
        sql`SELECT COALESCE(SUM(total_cents) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '6 days'), 0)::int AS current_cents, COALESCE(SUM(total_cents) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '13 days' AND created_at < CURRENT_DATE - INTERVAL '6 days'), 0)::int AS previous_cents FROM duka_sales WHERE user_id = ${user.id} AND created_at >= CURRENT_DATE - INTERVAL '13 days'`,
        sql`SELECT product_name, SUM(quantity)::int AS units, SUM(line_total_cents)::int AS revenue_cents FROM duka_sale_items WHERE user_id = ${user.id} GROUP BY product_id, product_name ORDER BY units DESC, revenue_cents DESC LIMIT 3`,
        sql`SELECT i.id, i.sale_id, s.receipt_number, i.product_id, i.product_name, i.quantity, i.unit_price_cents, i.line_total_cents, s.payment_method, s.customer_name, i.created_at FROM duka_sale_items i JOIN duka_sales s ON s.id = i.sale_id WHERE i.user_id = ${user.id} ORDER BY i.created_at DESC LIMIT 5`,
      ])
      const today = todayRows[0]; const yesterdayCents = Number(yesterdayRows[0]?.total_cents || 0); const todayCents = Number(today?.total_cents || 0); const currentWeek = Number(periodRows[0]?.current_cents || 0); const previousWeek = Number(periodRows[0]?.previous_cents || 0); const change = previousWeek ? Math.round(((currentWeek - previousWeek) / previousWeek) * 100) : currentWeek ? 100 : 0
      const weekMap = new Map(weekRows.map((row) => [String(row.day).slice(0, 10), Number(row.total_cents || 0)])); const weeklySales = Array.from({ length: 7 }, (_, index) => { const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index)); const key = date.toISOString().slice(0, 10); return { label: date.toLocaleDateString('en-KE', { weekday: 'short' }), valueCents: weekMap.get(key) || 0 } }); const maxWeek = Math.max(...weeklySales.map((item) => item.valueCents), 1); weeklySales.forEach((item) => { item.height = item.valueCents ? Math.max(8, Math.round((item.valueCents / maxWeek) * 58)) : 4; item.value = `KES ${(item.valueCents / 100).toLocaleString('en-KE')}` })
      return json(res, 200, { dashboard: { todaySales: `KES ${(todayCents / 100).toLocaleString('en-KE')}`, receipts: Number(today?.receipts || 0), yesterdayChange: yesterdayCents ? `${todayCents >= yesterdayCents ? '+' : ''}${Math.round(((todayCents - yesterdayCents) / yesterdayCents) * 100)}% vs yesterday` : 'No sales yesterday', mpesaToday: `KES ${(Number(mpesaRows[0]?.total_cents || 0) / 100).toLocaleString('en-KE')}`, mpesaShare: todayCents ? `${Math.round((Number(mpesaRows[0]?.total_cents || 0) / todayCents) * 100)}% of sales` : '0% of sales', debts: `KES ${(Number(debtRows[0]?.total_cents || 0) / 100).toLocaleString('en-KE')}`, debtCustomers: Number(debtRows[0]?.customers || 0), weeklyTotal: `KES ${(currentWeek / 100).toLocaleString('en-KE')}`, weeklyChange: `${change >= 0 ? '+' : ''}${change}% vs previous week`, weeklySales, topProducts: topRows.map((row) => ({ name: row.product_name, units: Number(row.units), revenue: `KES ${(Number(row.revenue_cents || 0) / 100).toLocaleString('en-KE')}` })), recentSales: recentRows.map(publicSaleItem) } })
    }

    if (resource === 'reports') {
      if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
      await ensureSalesSchema()
      const type = ['customers', 'stock', 'sales', 'suppliers'].includes(req.query?.type) ? req.query.type : 'customers'
      const search = cleanText(req.query?.search, 80); const like = `%${search}%`
      const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.startDate || '')) ? String(req.query.startDate) : ''
      const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.endDate || '')) ? String(req.query.endDate) : ''
      const startDateParam = startDate || null; const endDateParam = endDate || null
      const payment = ['Cash', 'M-Pesa', 'Credit'].includes(req.query?.payment) ? req.query.payment : ''
      const familyPlanning = req.query?.familyPlanning === 'true'; const lowStock = req.query?.lowStock === 'true'
      const money = (cents) => `KES ${(Number(cents || 0) / 100).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`
      let title = ''; let columns = []; let rows = []; let summary = []
      if (type === 'customers') {
        const result = await sql`SELECT full_name, phone, location, credit_balance_cents, family_planning, next_family_planning_date, lifetime_spend_cents, created_at FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND (${search} = '' OR full_name ILIKE ${like} OR phone ILIKE ${like} OR location ILIKE ${like}) AND (${familyPlanning} = FALSE OR family_planning = TRUE) AND (${startDateParam} IS NULL OR created_at::date >= ${startDateParam}::date) AND (${endDateParam} IS NULL OR created_at::date <= ${endDateParam}::date) ORDER BY full_name ASC LIMIT 500`
        title = 'Customer report'; columns = ['Customer', 'Phone', 'Location', 'Debt balance', 'Family planning', 'Next visit', 'Lifetime spend']; rows = result.map((row) => [row.full_name, row.phone || '-', row.location || '-', money(row.credit_balance_cents), row.family_planning ? 'Yes' : 'No', row.next_family_planning_date ? String(row.next_family_planning_date).slice(0, 10) : '-', money(row.lifetime_spend_cents)])
        const totals = result.reduce((acc, row) => ({ debt: acc.debt + Number(row.credit_balance_cents || 0), spend: acc.spend + Number(row.lifetime_spend_cents || 0), family: acc.family + (row.family_planning ? 1 : 0) }), { debt: 0, spend: 0, family: 0 })
        summary = [{ label: 'Customers', value: String(rows.length) }, { label: 'Outstanding debt', value: money(totals.debt) }, { label: 'Family planning clients', value: String(totals.family) }, { label: 'Lifetime spend', value: money(totals.spend) }]
      } else if (type === 'stock') {
        const result = await sql`SELECT p.name, p.sku, p.unit, COALESCE(i.quantity, 0) AS quantity, COALESCE(i.status, 'Healthy') AS status, COALESCE(i.shelf_location, '') AS shelf_location, COALESCE(i.reorder_level, 10) AS reorder_level, COALESCE(i.updated_at, p.created_at) AS updated_at FROM duka_products p LEFT JOIN duka_inventory i ON i.product_id = p.id AND i.user_id = ${user.id} WHERE p.user_id = ${user.id} AND p.active = TRUE AND (${search} = '' OR p.name ILIKE ${like} OR p.sku ILIKE ${like} OR i.shelf_location ILIKE ${like}) AND (${lowStock} = FALSE OR COALESCE(i.quantity, 0) <= COALESCE(i.reorder_level, 10)) AND (${startDateParam} IS NULL OR COALESCE(i.updated_at, p.created_at)::date >= ${startDateParam}::date) AND (${endDateParam} IS NULL OR COALESCE(i.updated_at, p.created_at)::date <= ${endDateParam}::date) ORDER BY p.name ASC LIMIT 500`
        title = 'Stock report'; columns = ['Product', 'SKU', 'Unit', 'Quantity', 'Status', 'Shelf', 'Reorder level', 'Updated']; rows = result.map((row) => [row.name, row.sku || '-', row.unit, String(row.quantity), row.status, row.shelf_location || '-', String(row.reorder_level), String(row.updated_at).slice(0, 10)])
        const low = result.filter((row) => Number(row.quantity) <= Number(row.reorder_level)).length; const units = result.reduce((sum, row) => sum + Number(row.quantity || 0), 0)
        summary = [{ label: 'Products', value: String(rows.length) }, { label: 'Units remaining', value: String(units) }, { label: 'Low or out of stock', value: String(low) }]
      } else if (type === 'sales') {
        const result = await sql`SELECT i.product_name, i.quantity, i.unit_price_cents, i.line_total_cents, s.receipt_number, s.customer_name, s.payment_method, s.created_at FROM duka_sale_items i JOIN duka_sales s ON s.id = i.sale_id WHERE i.user_id = ${user.id} AND (${search} = '' OR i.product_name ILIKE ${like} OR s.receipt_number ILIKE ${like} OR s.customer_name ILIKE ${like}) AND (${payment} = '' OR s.payment_method = ${payment}) AND (${startDateParam} IS NULL OR s.created_at::date >= ${startDateParam}::date) AND (${endDateParam} IS NULL OR s.created_at::date <= ${endDateParam}::date) ORDER BY s.created_at DESC LIMIT 500`
        title = 'Sales report'; columns = ['Product', 'Qty', 'Unit price', 'Line total', 'Receipt', 'Customer', 'Payment', 'Date']; rows = result.map((row) => [row.product_name, String(row.quantity), money(row.unit_price_cents), money(row.line_total_cents), row.receipt_number, row.customer_name || 'Walk-in customer', row.payment_method, String(row.created_at).slice(0, 10)])
        const total = result.reduce((sum, row) => sum + Number(row.line_total_cents || 0), 0); const units = result.reduce((sum, row) => sum + Number(row.quantity || 0), 0)
        summary = [{ label: 'Sale lines', value: String(rows.length) }, { label: 'Units sold', value: String(units) }, { label: 'Sales value', value: money(total) }]
      } else {
        const result = await sql`SELECT s.name, s.phone, s.payment_terms, s.created_at, COALESCE((SELECT SUM(x.amount_cents) FROM duka_supplier_supplies x WHERE x.supplier_id = s.id AND x.user_id = ${user.id}), 0) AS supplied_cents, COALESCE((SELECT SUM(x.amount_cents) FROM duka_supplier_payments x WHERE x.supplier_id = s.id AND x.user_id = ${user.id}), 0) AS paid_cents FROM duka_suppliers s WHERE s.user_id = ${user.id} AND s.active = TRUE AND (${search} = '' OR s.name ILIKE ${like} OR s.phone ILIKE ${like} OR s.products ILIKE ${like}) AND (${startDateParam} IS NULL OR s.created_at::date >= ${startDateParam}::date) AND (${endDateParam} IS NULL OR s.created_at::date <= ${endDateParam}::date) ORDER BY s.name ASC LIMIT 500`
        title = 'Supplier report'; columns = ['Supplier', 'Phone', 'Payment terms', 'Supplied', 'Paid', 'Balance owed', 'Added']; rows = result.map((row) => [row.name, row.phone || '-', row.payment_terms, money(row.supplied_cents), money(row.paid_cents), money(Number(row.supplied_cents || 0) - Number(row.paid_cents || 0)), String(row.created_at).slice(0, 10)])
        const supplied = result.reduce((sum, row) => sum + Number(row.supplied_cents || 0), 0); const paid = result.reduce((sum, row) => sum + Number(row.paid_cents || 0), 0)
        summary = [{ label: 'Suppliers', value: String(rows.length) }, { label: 'Supplied value', value: money(supplied) }, { label: 'Paid value', value: money(paid) }, { label: 'Balance owed', value: money(supplied - paid) }]
      }
      return json(res, 200, { report: { type, title, columns, rows, summary, generatedAt: new Date().toISOString() } })
    }

    if (resource === 'sales') {
      await ensureSalesSchema()
      const requestedSaleId = cleanText(req.query?.saleId, 80)
      if (req.method === 'GET') {
        if (requestedSaleId) {
          const saleRows = await sql`SELECT id, receipt_number, customer_name, payment_method, total_cents, created_at FROM duka_sales WHERE id = ${requestedSaleId} AND user_id = ${user.id} LIMIT 1`
          if (!saleRows[0]) return json(res, 404, { error: 'Sale not found' })
          const items = await sql`SELECT i.id, i.sale_id, s.receipt_number, i.product_id, i.product_name, i.quantity, i.unit_price_cents, i.line_total_cents, s.payment_method, s.customer_name, i.created_at FROM duka_sale_items i JOIN duka_sales s ON s.id = i.sale_id WHERE i.sale_id = ${requestedSaleId} AND i.user_id = ${user.id} ORDER BY i.created_at ASC`
          return json(res, 200, { sale: publicSale({ ...saleRows[0], items: items.map(publicSaleItem) }) })
        }
        const search = cleanText(req.query?.search, 80); const payment = cleanText(req.query?.payment, 20); const limit = Math.min(Math.max(Number.parseInt(req.query?.limit || '100', 10) || 100, 1), 200); const like = `%${search}%`
        const items = await sql`SELECT i.id, i.sale_id, s.receipt_number, i.product_id, i.product_name, i.quantity, i.unit_price_cents, i.line_total_cents, s.payment_method, s.customer_name, i.created_at FROM duka_sale_items i JOIN duka_sales s ON s.id = i.sale_id WHERE i.user_id = ${user.id} AND (${payment} = '' OR s.payment_method = ${payment}) AND (i.product_name ILIKE ${like} OR s.receipt_number ILIKE ${like} OR s.customer_name ILIKE ${like}) ORDER BY i.created_at DESC LIMIT ${limit}`
        return json(res, 200, { items: items.map(publicSaleItem), limit })
      }
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req); const method = ['Cash', 'M-Pesa', 'Credit'].includes(body.paymentMethod) ? body.paymentMethod : 'Cash'; const customerId = cleanText(body.customerId, 80); const customerName = cleanText(body.customerName || 'Walk-in customer', 120); const inputItems = Array.isArray(body.items) ? body.items.slice(0, 50) : []
      if (!inputItems.length) return json(res, 400, { error: 'Add at least one product to the sale' })
      if (method === 'Credit' && !customerId) return json(res, 400, { error: 'Select a customer for a credit sale' })
      let customer = null
      if (customerId) { customer = (await sql`SELECT id, full_name, phone FROM duka_customers WHERE id = ${customerId} AND user_id = ${user.id} AND active = TRUE LIMIT 1`)[0]; if (!customer) return json(res, 404, { error: 'Customer not found' }) }
      const items = []
      for (const input of inputItems) {
        const product = await getProduct(user.id, cleanText(input.productId, 80)); const quantity = Number.parseInt(input.quantity, 10); const unitPriceCents = parseAmountCents(input.unitPrice)
        if (!product || !Number.isSafeInteger(quantity) || quantity <= 0 || !unitPriceCents) return json(res, 400, { error: 'Each sale item needs a valid product, quantity, and price' })
        const available = await sql`SELECT quantity FROM duka_inventory WHERE user_id = ${user.id} AND product_id = ${product.id} LIMIT 1`
        if (!available[0] || Number(available[0].quantity) < quantity) return json(res, 409, { error: `${product.name} does not have enough stock` })
        items.push({ product, quantity, unitPriceCents, lineTotalCents: quantity * unitPriceCents })
      }
      const totalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0); const saleId = randomUUID(); const receiptNumber = `RC-${Date.now().toString().slice(-8)}`
      const queries = [sql`INSERT INTO duka_sales (id, user_id, receipt_number, customer_id, customer_name, payment_method, total_cents) VALUES (${saleId}, ${user.id}, ${receiptNumber}, ${customer?.id || null}, ${customer?.full_name || customerName}, ${method}, ${totalCents})`]
      for (const item of items) {
        queries.push(sql`UPDATE duka_inventory SET quantity = quantity - ${item.quantity}, status = CASE WHEN quantity - ${item.quantity} <= 0 THEN 'Out of stock' WHEN quantity - ${item.quantity} <= reorder_level THEN 'Low' ELSE 'Healthy' END, updated_at = NOW() WHERE user_id = ${user.id} AND product_id = ${item.product.id} AND quantity >= ${item.quantity}`)
        queries.push(sql`INSERT INTO duka_sale_items (id, user_id, sale_id, product_id, product_name, quantity, unit_price_cents, line_total_cents) VALUES (${randomUUID()}, ${user.id}, ${saleId}, ${item.product.id}, ${item.product.name}, ${item.quantity}, ${item.unitPriceCents}, ${item.lineTotalCents})`)
      }
      if (method === 'Credit') {
        queries.push(sql`UPDATE duka_customers SET credit_customer = TRUE, credit_balance_cents = credit_balance_cents + ${totalCents}, updated_at = NOW() WHERE id = ${customer.id} AND user_id = ${user.id}`)
        queries.push(sql`INSERT INTO duka_customer_debt_entries (id, user_id, customer_id, type, amount_cents, method, note) VALUES (${randomUUID()}, ${user.id}, ${customer.id}, 'credit', ${totalCents}, ${method}, ${`Credit sale ${receiptNumber}`})`)
      }
      queries.push(sql`UPDATE duka_customers SET lifetime_spend_cents = lifetime_spend_cents + ${totalCents}, updated_at = NOW() WHERE id = ${customer?.id || ''} AND user_id = ${user.id}`)
      await sql.transaction(queries)
      await recordActivity(user.id, 'sale_created', { saleId, receiptNumber, totalCents, itemCount: items.length })
      return json(res, 201, { sale: publicSale({ id: saleId, receipt_number: receiptNumber, customer_name: customer?.full_name || customerName, payment_method: method, total_cents: totalCents, created_at: new Date().toISOString(), items: items.map((item, index) => publicSaleItem({ id: `item-${index}`, sale_id: saleId, receipt_number: receiptNumber, product_id: item.product.id, product_name: item.product.name, quantity: item.quantity, unit_price_cents: item.unitPriceCents, line_total_cents: item.lineTotalCents, payment_method: method, customer_name: customer?.full_name || customerName, created_at: new Date().toISOString() })) }) })
    }

    if (resource === 'seed') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
      if (normalizePhone(user.phone) !== '+254716968597') return json(res, 403, { error: 'Seed data is reserved for the test account' })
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

    if (resource === 'seed-sales') {
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
      if (normalizePhone(user.phone) !== '+254716968597') return json(res, 403, { error: 'Seed data is reserved for the test account' })
      await ensureSalesSchema()
      const saleSpecs = [
        { receipt: 'DEMO-1001', daysAgo: 0, customer: 'Aisha Mohamed', payment: 'M-Pesa', items: [{ name: 'Paracetamol 500mg', quantity: 2, price: 60 }] },
        { receipt: 'DEMO-1002', daysAgo: 0, customer: 'Walk-in customer', payment: 'Cash', items: [{ name: 'ORS Sachets', quantity: 3, price: 70 }, { name: 'Vitamin C 500mg', quantity: 1, price: 150 }] },
        { receipt: 'DEMO-1003', daysAgo: 1, customer: 'Otieno Odhiambo', payment: 'Credit', items: [{ name: 'Amoxicillin 500mg', quantity: 1, price: 240 }] },
        { receipt: 'DEMO-1004', daysAgo: 2, customer: 'Wanjiku Kamau', payment: 'M-Pesa', items: [{ name: 'Artemether-Lumefantrine 20/120mg', quantity: 2, price: 320 }] },
        { receipt: 'DEMO-1005', daysAgo: 3, customer: 'Walk-in customer', payment: 'Cash', items: [{ name: 'Omeprazole 20mg', quantity: 2, price: 130 }] },
        { receipt: 'DEMO-1006', daysAgo: 4, customer: 'Hassan Ali', payment: 'Credit', items: [{ name: 'Cetirizine 10mg', quantity: 1, price: 90 }, { name: 'Paracetamol 500mg', quantity: 1, price: 60 }] },
        { receipt: 'DEMO-1007', daysAgo: 6, customer: 'Grace Njeri', payment: 'M-Pesa', items: [{ name: 'Depo-Provera Injection', quantity: 1, price: 550 }] },
        { receipt: 'DEMO-1008', daysAgo: 7, customer: 'Aisha Mohamed', payment: 'Cash', items: [{ name: 'Paracetamol 500mg', quantity: 1, price: 60 }, { name: 'ORS Sachets', quantity: 2, price: 70 }] },
        { receipt: 'DEMO-1009', daysAgo: 8, customer: 'Walk-in customer', payment: 'M-Pesa', items: [{ name: 'Amoxicillin 500mg', quantity: 2, price: 240 }] },
        { receipt: 'DEMO-1010', daysAgo: 9, customer: 'Otieno Odhiambo', payment: 'Credit', items: [{ name: 'Omeprazole 20mg', quantity: 1, price: 130 }, { name: 'Vitamin C 500mg', quantity: 1, price: 150 }] },
        { receipt: 'DEMO-1011', daysAgo: 10, customer: 'Wanjiku Kamau', payment: 'Cash', items: [{ name: 'Cetirizine 10mg', quantity: 2, price: 90 }] },
        { receipt: 'DEMO-1012', daysAgo: 11, customer: 'Walk-in customer', payment: 'M-Pesa', items: [{ name: 'Artemether-Lumefantrine 20/120mg', quantity: 1, price: 320 }, { name: 'Paracetamol 500mg', quantity: 2, price: 60 }] },
        { receipt: 'DEMO-1013', daysAgo: 12, customer: 'Hassan Ali', payment: 'Cash', items: [{ name: 'ORS Sachets', quantity: 4, price: 70 }] },
        { receipt: 'DEMO-1014', daysAgo: 13, customer: 'Grace Njeri', payment: 'M-Pesa', items: [{ name: 'Vitamin C 500mg', quantity: 2, price: 150 }] },
        { receipt: 'DEMO-1015', daysAgo: 14, customer: 'Walk-in customer', payment: 'Cash', items: [{ name: 'Depo-Provera Injection', quantity: 1, price: 550 }, { name: 'Paracetamol 500mg', quantity: 1, price: 60 }] },
        { receipt: 'DEMO-1016', daysAgo: 16, customer: 'Aisha Mohamed', payment: 'M-Pesa', items: [{ name: 'Omeprazole 20mg', quantity: 2, price: 130 }] },
        { receipt: 'DEMO-1017', daysAgo: 18, customer: 'Walk-in customer', payment: 'Cash', items: [{ name: 'Amoxicillin 500mg', quantity: 1, price: 240 }, { name: 'Cetirizine 10mg', quantity: 1, price: 90 }] },
        { receipt: 'DEMO-1018', daysAgo: 20, customer: 'Otieno Odhiambo', payment: 'Credit', items: [{ name: 'ORS Sachets', quantity: 2, price: 70 }, { name: 'Vitamin C 500mg', quantity: 1, price: 150 }] },
        { receipt: 'DEMO-1019', daysAgo: 22, customer: 'Walk-in customer', payment: 'M-Pesa', items: [{ name: 'Paracetamol 500mg', quantity: 3, price: 60 }] },
        { receipt: 'DEMO-1020', daysAgo: 25, customer: 'Wanjiku Kamau', payment: 'Cash', items: [{ name: 'Artemether-Lumefantrine 20/120mg', quantity: 1, price: 320 }] },
      ]
      let seeded = 0; let skipped = 0
      for (const spec of saleSpecs) {
        if ((await sql`SELECT id FROM duka_sales WHERE user_id = ${user.id} AND receipt_number = ${spec.receipt} LIMIT 1`)[0]) { skipped += 1; continue }
        const products = []
        for (const item of spec.items) {
          const product = (await sql`SELECT id, name, unit FROM duka_products WHERE user_id = ${user.id} AND LOWER(name) = LOWER(${item.name}) AND active = TRUE LIMIT 1`)[0]
          if (!product) return json(res, 400, { error: 'Load pharmacy sample stock before loading sample sales' })
          products.push({ ...item, product, unitPriceCents: parseAmountCents(String(item.price)), lineTotalCents: item.quantity * parseAmountCents(String(item.price)) })
        }
        const customer = (await sql`SELECT id, full_name FROM duka_customers WHERE user_id = ${user.id} AND LOWER(full_name) = LOWER(${spec.customer}) AND active = TRUE LIMIT 1`)[0]
        const totalCents = products.reduce((sum, item) => sum + item.lineTotalCents, 0); const saleId = randomUUID(); const createdAt = new Date(Date.now() - spec.daysAgo * 86400000).toISOString()
        const queries = [sql`INSERT INTO duka_sales (id, user_id, receipt_number, customer_id, customer_name, payment_method, total_cents, created_at) VALUES (${saleId}, ${user.id}, ${spec.receipt}, ${customer?.id || null}, ${customer?.full_name || spec.customer}, ${spec.payment}, ${totalCents}, ${createdAt})`]
        for (const item of products) {
          queries.push(sql`UPDATE duka_inventory SET quantity = GREATEST(quantity - ${item.quantity}, 0), status = CASE WHEN GREATEST(quantity - ${item.quantity}, 0) <= 0 THEN 'Out of stock' WHEN GREATEST(quantity - ${item.quantity}, 0) <= reorder_level THEN 'Low' ELSE 'Healthy' END, updated_at = NOW() WHERE user_id = ${user.id} AND product_id = ${item.product.id}`)
          queries.push(sql`INSERT INTO duka_sale_items (id, user_id, sale_id, product_id, product_name, quantity, unit_price_cents, line_total_cents, created_at) VALUES (${randomUUID()}, ${user.id}, ${saleId}, ${item.product.id}, ${item.product.name}, ${item.quantity}, ${item.unitPriceCents}, ${item.lineTotalCents}, ${createdAt})`)
        }
        if (spec.payment === 'Credit' && customer?.id) queries.push(sql`UPDATE duka_customers SET credit_customer = TRUE, credit_balance_cents = credit_balance_cents + ${totalCents}, lifetime_spend_cents = lifetime_spend_cents + ${totalCents}, updated_at = NOW() WHERE id = ${customer.id} AND user_id = ${user.id}`)
        else if (customer?.id) queries.push(sql`UPDATE duka_customers SET lifetime_spend_cents = lifetime_spend_cents + ${totalCents}, updated_at = NOW() WHERE id = ${customer.id} AND user_id = ${user.id}`)
        if (spec.payment === 'Credit' && customer?.id) queries.push(sql`INSERT INTO duka_customer_debt_entries (id, user_id, customer_id, type, amount_cents, method, note, created_at) VALUES (${randomUUID()}, ${user.id}, ${customer.id}, 'credit', ${totalCents}, 'Credit', ${`Sample sale ${spec.receipt}`}, ${createdAt})`)
        await sql.transaction(queries); seeded += 1
      }
      await recordActivity(user.id, 'pharmacy_sample_sales_loaded', { seeded, skipped })
      return json(res, 201, { ok: true, seeded, skipped, message: seeded ? `${seeded} sample sales loaded` : 'Sample sales already loaded' })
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
