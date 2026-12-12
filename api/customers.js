import { ensureCustomerSchema, randomUUID, recordActivity, sql } from './_lib/auth.js'
import { cleanText, requireUser } from './_lib/profile.js'
import { json, methodNotAllowed, readJson } from './_lib/http.js'

const methods = ['GET', 'POST', 'PATCH']
const filters = new Set(['all', 'family-planning', 'credit', 'top-buyers'])
const validPhone = (value) => !value || /^\+?[0-9]{9,15}$/.test(value.replace(/[\s()-]/g, ''))
const parseMoneyCents = (value) => {
  const text = String(value ?? '').replace(/[KES,\s]/gi, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 0
  const [whole, fraction = ''] = text.split('.')
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2))
  return Number.isSafeInteger(cents) ? cents : 0
}
const money = (cents) => `KES ${Number(cents || 0).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const publicCustomer = (row) => ({ id: row.id, initials: initials(row.full_name), fullName: row.full_name, phone: row.phone, location: row.location, creditCustomer: row.credit_customer, balanceCents: Number(row.credit_balance_cents || 0), balance: money(row.credit_balance_cents), status: Number(row.credit_balance_cents || 0) > 0 ? 'Owing' : 'Cleared', familyPlanning: row.family_planning, nextFamilyPlanningDate: row.next_family_planning_date, smsReminders: row.sms_reminders, lifetimeSpendCents: Number(row.lifetime_spend_cents || 0), createdAt: row.created_at })
const publicEntry = (row) => ({ id: row.id, type: row.type, amountCents: Number(row.amount_cents), amount: money(row.amount_cents), method: row.method, note: row.note, createdAt: row.created_at })
const publicVisit = (row) => ({ id: row.id, date: row.visit_date, status: row.status, notes: row.notes, label: row.status === 'Scheduled' ? 'Upcoming' : 'Visit' })

const getCustomer = async (userId, customerId) => {
  const rows = await sql`SELECT * FROM duka_customers WHERE id = ${customerId} AND user_id = ${userId} AND active = TRUE LIMIT 1`
  return rows[0]
}

export default async function handler(req, res) {
  if (!methods.includes(req.method)) return methodNotAllowed(res, methods)
  try {
    await ensureCustomerSchema()
    const user = await requireUser(req, res)
    if (!user) return
    const customerId = cleanText(req.query?.customerId, 80)
    if (!customerId) {
      if (req.method === 'GET') {
        const filter = filters.has(req.query?.filter) ? req.query.filter : 'all'
        const search = cleanText(req.query?.search, 80)
        const limit = Math.min(Math.max(Number.parseInt(req.query?.limit || '50', 10) || 50, 1), 100)
        const rows = filter === 'family-planning'
          ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND family_planning = TRUE AND (full_name ILIKE ${`%${search}%`} OR phone ILIKE ${`%${search}%`}) ORDER BY next_family_planning_date ASC NULLS LAST, full_name ASC LIMIT ${limit}`
          : filter === 'credit'
            ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND credit_customer = TRUE AND (full_name ILIKE ${`%${search}%`} OR phone ILIKE ${`%${search}%`}) ORDER BY credit_balance_cents DESC, full_name ASC LIMIT ${limit}`
            : filter === 'top-buyers'
              ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND (full_name ILIKE ${`%${search}%`} OR phone ILIKE ${`%${search}%`}) ORDER BY lifetime_spend_cents DESC, full_name ASC LIMIT ${limit}`
              : await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND (full_name ILIKE ${`%${search}%`} OR phone ILIKE ${`%${search}%`}) ORDER BY full_name ASC LIMIT ${limit}`
        return json(res, 200, { customers: rows.map(publicCustomer), limit })
      }
      if (req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
      const body = await readJson(req)
      const fullName = cleanText(body.fullName, 120); const phone = cleanText(body.phone, 20).replace(/[\s()-]/g, ''); const location = cleanText(body.location, 120)
      const creditCustomer = Boolean(body.creditCustomer); const familyPlanning = Boolean(body.familyPlanning); const smsReminders = Boolean(body.smsReminders && familyPlanning); const nextDate = familyPlanning ? cleanText(body.nextFamilyPlanningDate, 10) : ''
      if (fullName.length < 2) return json(res, 400, { error: 'Enter the customer name' })
      if (!validPhone(phone)) return json(res, 400, { error: 'Enter a valid customer phone number' })
      if (familyPlanning && !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return json(res, 400, { error: 'Select the next family planning date' })
      try {
        const rows = await sql`INSERT INTO duka_customers (id, user_id, full_name, phone, location, credit_customer, family_planning, next_family_planning_date, sms_reminders) VALUES (${randomUUID()}, ${user.id}, ${fullName}, ${phone}, ${location}, ${creditCustomer}, ${familyPlanning}, ${nextDate || null}, ${smsReminders}) RETURNING *`
        if (familyPlanning) await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status) VALUES (${randomUUID()}, ${user.id}, ${rows[0].id}, ${nextDate}, 'Scheduled')`
        await recordActivity(user.id, 'customer_created', { customerId: rows[0].id })
        return json(res, 201, { customer: publicCustomer(rows[0]) })
      } catch (error) { if (error.code === '23505') return json(res, 409, { error: 'A customer with that name and phone already exists' }); throw error }
    }
    const customer = await getCustomer(user.id, customerId)
    if (!customer) return json(res, 404, { error: 'Customer not found' })
    const resource = cleanText(req.query?.resource, 20)
    if (resource === 'payments' && req.method === 'POST') {
      const body = await readJson(req); const amountCents = parseMoneyCents(body.amount); const method = cleanText(body.method || 'Cash', 30); const note = cleanText(body.note, 200)
      if (!amountCents) return json(res, 400, { error: 'Enter a valid payment amount' })
      const rows = await sql`
        WITH updated AS (
          UPDATE duka_customers SET credit_balance_cents = credit_balance_cents - ${amountCents}, updated_at = NOW()
          WHERE id = ${customerId} AND user_id = ${user.id} AND credit_balance_cents >= ${amountCents}
          RETURNING id
        )
        INSERT INTO duka_customer_debt_entries (id, user_id, customer_id, type, amount_cents, method, note)
        SELECT ${randomUUID()}, ${user.id}, id, 'payment', ${amountCents}, ${method}, ${note} FROM updated
        RETURNING id, type, amount_cents, method, note, created_at
      `
      if (!rows[0]) return json(res, 409, { error: 'Payment is greater than the outstanding customer balance' })
      const updated = await getCustomer(user.id, customerId); await recordActivity(user.id, 'customer_debt_payment_recorded', { customerId, amountCents })
      return json(res, 201, { payment: publicEntry(rows[0]), customer: publicCustomer(updated) })
    }
    if (resource === 'visits' && req.method === 'POST') {
      const body = await readJson(req); const visitDate = cleanText(body.date, 10); const status = cleanText(body.status || 'Scheduled', 30); const notes = cleanText(body.notes, 500)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) return json(res, 400, { error: 'Select a valid visit date' })
      const rows = await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status, notes) VALUES (${randomUUID()}, ${user.id}, ${customerId}, ${visitDate}, ${status === 'Completed' ? 'Completed' : 'Scheduled'}, ${notes}) RETURNING id, visit_date, status, notes, created_at`
      await sql`UPDATE duka_customers SET family_planning = TRUE, next_family_planning_date = ${status === 'Scheduled' ? visitDate : customer.next_family_planning_date}, updated_at = NOW() WHERE id = ${customerId} AND user_id = ${user.id}`
      await recordActivity(user.id, 'customer_family_planning_visit_recorded', { customerId }); return json(res, 201, { visit: publicVisit(rows[0]) })
    }
    if (req.method === 'GET') {
      const [entries, visits] = await Promise.all([
        sql`SELECT id, type, amount_cents, method, note, created_at FROM duka_customer_debt_entries WHERE customer_id = ${customerId} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`,
        sql`SELECT id, visit_date, status, notes, created_at FROM duka_customer_visits WHERE customer_id = ${customerId} AND user_id = ${user.id} ORDER BY visit_date DESC, created_at DESC LIMIT 100`,
      ])
      return json(res, 200, { customer: publicCustomer(customer), debtEntries: entries.map(publicEntry), visits: visits.map(publicVisit) })
    }
    if (req.method === 'PATCH') {
      const body = await readJson(req); const fullName = cleanText(body.fullName ?? customer.full_name, 120); const phone = cleanText(body.phone ?? customer.phone, 20).replace(/[\s()-]/g, ''); const location = cleanText(body.location ?? customer.location, 120)
      const creditCustomer = body.creditCustomer === undefined ? customer.credit_customer : Boolean(body.creditCustomer); const familyPlanning = body.familyPlanning === undefined ? customer.family_planning : Boolean(body.familyPlanning); const nextDate = familyPlanning ? cleanText(body.nextFamilyPlanningDate ?? customer.next_family_planning_date, 10) : ''
      if (fullName.length < 2 || !validPhone(phone)) return json(res, 400, { error: 'Enter valid customer details' })
      if (familyPlanning && !/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) return json(res, 400, { error: 'Select the next family planning date' })
      const rows = await sql`UPDATE duka_customers SET full_name = ${fullName}, phone = ${phone}, location = ${location}, credit_customer = ${creditCustomer}, family_planning = ${familyPlanning}, next_family_planning_date = ${nextDate || null}, sms_reminders = ${Boolean(body.smsReminders && familyPlanning)}, updated_at = NOW() WHERE id = ${customerId} AND user_id = ${user.id} RETURNING *`
      await recordActivity(user.id, 'customer_updated', { customerId }); return json(res, 200, { customer: publicCustomer(rows[0]) })
    }
    return json(res, 405, { error: 'Customer route not found' })
  } catch (error) {
    if (error.statusCode === 413) return json(res, 413, { error: error.message })
    console.error('customers failed', error); return json(res, 500, { error: 'Unable to manage customer' })
  }
}
