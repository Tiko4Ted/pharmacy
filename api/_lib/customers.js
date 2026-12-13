import { ensureCustomerSchema, normalizePhone, randomUUID, recordActivity, sql } from './auth.js'
import { cleanText, requireUser } from './profile.js'
import { json, methodNotAllowed, readJson } from './http.js'

const methods = ['GET', 'POST', 'PATCH']
const filters = new Set(['all', 'family-planning', 'credit', 'top-buyers'])
const validPhone = (value) => !value || /^\+?[0-9]{9,15}$/.test(value.replace(/[\s()-]/g, ''))
const parseMoneyCents = (value) => { const text = String(value ?? '').replace(/[KES,\s]/gi, ''); if (!/^\d+(\.\d{1,2})?$/.test(text)) return 0; const [whole, fraction = ''] = text.split('.'); const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2)); return Number.isSafeInteger(cents) ? cents : 0 }
const money = (cents) => `KES ${(Number(cents || 0) / 100).toLocaleString('en-KE', { maximumFractionDigits: 2 })}`
const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const publicCustomer = (row) => ({ id: row.id, initials: initials(row.full_name), fullName: row.full_name, phone: row.phone, location: row.location, creditCustomer: row.credit_customer, balanceCents: Number(row.credit_balance_cents || 0), balance: money(row.credit_balance_cents), status: Number(row.credit_balance_cents || 0) > 0 ? 'Owing' : 'Cleared', familyPlanning: row.family_planning, nextFamilyPlanningDate: row.next_family_planning_date, smsReminders: row.sms_reminders, lifetimeSpendCents: Number(row.lifetime_spend_cents || 0), createdAt: row.created_at })
const publicEntry = (row) => ({ id: row.id, type: row.type, amountCents: Number(row.amount_cents), amount: money(row.amount_cents), method: row.method, note: row.note, createdAt: row.created_at })
const publicVisit = (row) => ({ id: row.id, date: row.visit_date, status: row.status, notes: row.notes, label: row.status === 'Scheduled' ? 'Upcoming' : 'Visit' })
const getCustomer = async (userId, id) => (await sql`SELECT * FROM duka_customers WHERE id = ${id} AND user_id = ${userId} AND active = TRUE LIMIT 1`)[0]

export default async function customerHandler(req, res) {
  if (!methods.includes(req.method)) return methodNotAllowed(res, methods)
  try {
    await ensureCustomerSchema(); const user = await requireUser(req, res); if (!user) return
    const id = cleanText(req.query?.customerId, 80); const resource = cleanText(req.query?.resource, 20)
    if (resource === 'seed') {
      if (normalizePhone(user.phone) !== '+254716968597') return json(res, 403, { error: 'Seed data is reserved for the test account' })
      if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
      const specs = [
        { name: 'Aisha Mohamed', phone: '+254733218905', location: 'Eastleigh', credit: 12500, family: true, date: '2026-12-18', spend: 86400, visits: [{ date: '2026-09-18', notes: 'Started monthly treatment and requested afternoon reminders.' }, { date: '2026-10-20', notes: 'Client arrived two days late and was under antibiotics.' }, { date: '2026-11-18', notes: 'Treatment collected. Next visit scheduled.' }] },
        { name: 'Otieno Odhiambo', phone: '+254722910442', location: 'Kilimani', credit: 4200, family: true, date: '2026-12-22', spend: 64200, visits: [{ date: '2026-10-22', notes: 'Initial family planning counselling and treatment collection.' }, { date: '2026-11-20', notes: 'Client attended follow-up and reported no side effects.' }] },
        { name: 'Mwangi Njoroge', phone: '+254745673009', location: 'Githurai', credit: 9800, family: false, date: null, spend: 38200, visits: [] },
        { name: 'Wanjiku Kamau', phone: '+254712345678', location: 'Kawangware', credit: 0, family: false, date: null, spend: 128500, visits: [] },
        { name: 'Hassan Ali', phone: '+254711802664', location: 'South B', credit: 15000, family: false, date: null, spend: 29400, visits: [] },
        { name: 'Grace Wambui', phone: '+254701445566', location: 'Roysambu', credit: 0, family: true, date: '2027-01-03', spend: 51700, visits: [{ date: '2026-11-03', notes: 'Monthly treatment collected and next date confirmed.' }] },
      ]
      let seeded = 0
      for (const spec of specs) {
        const rows = await sql`INSERT INTO duka_customers (id, user_id, full_name, phone, location, credit_customer, credit_balance_cents, family_planning, next_family_planning_date, sms_reminders, lifetime_spend_cents) VALUES (${randomUUID()}, ${user.id}, ${spec.name}, ${spec.phone}, ${spec.location}, ${spec.credit > 0}, ${spec.credit * 100}, ${spec.family}, ${spec.date}, ${spec.family}, ${spec.spend * 100}) ON CONFLICT (user_id, phone, full_name) DO NOTHING RETURNING *`
        if (!rows[0]) continue
        seeded += 1
        if (spec.credit > 0) await sql`INSERT INTO duka_customer_debt_entries (id, user_id, customer_id, type, amount_cents, method, note) VALUES (${randomUUID()}, ${user.id}, ${rows[0].id}, 'credit', ${spec.credit * 100}, 'Credit', 'Sample opening balance')`
        for (const visit of spec.visits) await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status, notes) VALUES (${randomUUID()}, ${user.id}, ${rows[0].id}, ${visit.date}, 'Completed', ${visit.notes})`
        if (spec.family) await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status, notes) VALUES (${randomUUID()}, ${user.id}, ${rows[0].id}, ${spec.date}, 'Scheduled', '')`
      }
      await recordActivity(user.id, 'sample_customers_loaded', { seeded }); return json(res, 201, { seeded, message: seeded ? `${seeded} sample customers added` : 'Sample customers already loaded' })
    }
    if (!id) {
      if (req.method === 'POST') {
        const body = await readJson(req); const fullName = cleanText(body.fullName, 120); const phone = cleanText(body.phone, 20).replace(/[\s()-]/g, ''); const location = cleanText(body.location, 120); const credit = Boolean(body.creditCustomer); const family = Boolean(body.familyPlanning); const reminders = Boolean(body.smsReminders && family); const date = family ? cleanText(body.nextFamilyPlanningDate, 10) : ''
        if (fullName.length < 2) return json(res, 400, { error: 'Enter the customer name' }); if (!validPhone(phone)) return json(res, 400, { error: 'Enter a valid customer phone number' }); if (family && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'Select the next family planning date' })
        try { const rows = await sql`INSERT INTO duka_customers (id, user_id, full_name, phone, location, credit_customer, family_planning, next_family_planning_date, sms_reminders) VALUES (${randomUUID()}, ${user.id}, ${fullName}, ${phone}, ${location}, ${credit}, ${family}, ${date || null}, ${reminders}) RETURNING *`; if (family) await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status) VALUES (${randomUUID()}, ${user.id}, ${rows[0].id}, ${date}, 'Scheduled')`; await recordActivity(user.id, 'customer_created', { customerId: rows[0].id }); return json(res, 201, { customer: publicCustomer(rows[0]) }) } catch (error) { if (error.code === '23505') return json(res, 409, { error: 'A customer with that name and phone already exists' }); throw error }
      }
      if (req.method !== 'GET') return methodNotAllowed(res, ['GET', 'POST'])
      const filter = filters.has(req.query?.filter) ? req.query.filter : 'all'; const search = cleanText(req.query?.search, 80); const limit = Math.min(Math.max(Number.parseInt(req.query?.limit || '50', 10) || 50, 1), 100); const like = `%${search}%`
      const rows = filter === 'family-planning'
        ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND family_planning = TRUE AND (full_name ILIKE ${like} OR phone ILIKE ${like}) ORDER BY next_family_planning_date ASC NULLS LAST, full_name ASC LIMIT ${limit}`
        : filter === 'credit'
          ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND credit_customer = TRUE AND (full_name ILIKE ${like} OR phone ILIKE ${like}) ORDER BY credit_balance_cents DESC, full_name ASC LIMIT ${limit}`
          : filter === 'top-buyers'
            ? await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND (full_name ILIKE ${like} OR phone ILIKE ${like}) ORDER BY lifetime_spend_cents DESC, full_name ASC LIMIT ${limit}`
            : await sql`SELECT * FROM duka_customers WHERE user_id = ${user.id} AND active = TRUE AND (full_name ILIKE ${like} OR phone ILIKE ${like}) ORDER BY full_name ASC LIMIT ${limit}`
      return json(res, 200, { customers: rows.map(publicCustomer), limit })
    }
    const customer = await getCustomer(user.id, id); if (!customer) return json(res, 404, { error: 'Customer not found' })
    if (resource === 'payments' && req.method === 'POST') {
      const body = await readJson(req); const amount = parseMoneyCents(body.amount); const method = cleanText(body.method || 'Cash', 30); const note = cleanText(body.note, 200)
      if (!amount) return json(res, 400, { error: 'Enter a valid payment amount' })
      const rows = await sql`WITH updated AS (UPDATE duka_customers SET credit_balance_cents = credit_balance_cents - ${amount}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id} AND credit_balance_cents >= ${amount} RETURNING id) INSERT INTO duka_customer_debt_entries (id, user_id, customer_id, type, amount_cents, method, note) SELECT ${randomUUID()}, ${user.id}, id, 'payment', ${amount}, ${method}, ${note} FROM updated RETURNING id, type, amount_cents, method, note, created_at`
      if (!rows[0]) return json(res, 409, { error: 'Payment is greater than the outstanding customer balance' })
      const updated = await getCustomer(user.id, id); await recordActivity(user.id, 'customer_debt_payment_recorded', { customerId: id, amountCents: amount }); return json(res, 201, { payment: publicEntry(rows[0]), customer: publicCustomer(updated) })
    }
    if (resource === 'visits' && req.method === 'POST') {
      const body = await readJson(req); const date = cleanText(body.date, 10); const status = cleanText(body.status || 'Scheduled', 30) === 'Completed' ? 'Completed' : 'Scheduled'; const notes = cleanText(body.notes, 500)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'Select a valid visit date' })
      const rows = await sql`INSERT INTO duka_customer_visits (id, user_id, customer_id, visit_date, status, notes) VALUES (${randomUUID()}, ${user.id}, ${id}, ${date}, ${status}, ${notes}) RETURNING id, visit_date, status, notes, created_at`; await sql`UPDATE duka_customers SET family_planning = TRUE, next_family_planning_date = ${status === 'Scheduled' ? date : customer.next_family_planning_date}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id}`; await recordActivity(user.id, 'customer_family_planning_visit_recorded', { customerId: id }); return json(res, 201, { visit: publicVisit(rows[0]) })
    }
    if (req.method === 'GET') {
      const [entries, visits] = await Promise.all([sql`SELECT id, type, amount_cents, method, note, created_at FROM duka_customer_debt_entries WHERE customer_id = ${id} AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`, sql`SELECT id, visit_date, status, notes, created_at FROM duka_customer_visits WHERE customer_id = ${id} AND user_id = ${user.id} ORDER BY visit_date DESC, created_at DESC LIMIT 100`]); return json(res, 200, { customer: publicCustomer(customer), debtEntries: entries.map(publicEntry), visits: visits.map(publicVisit) })
    }
    if (req.method === 'PATCH') {
      const body = await readJson(req); const fullName = cleanText(body.fullName ?? customer.full_name, 120); const phone = cleanText(body.phone ?? customer.phone, 20).replace(/[\s()-]/g, ''); const location = cleanText(body.location ?? customer.location, 120); const credit = body.creditCustomer === undefined ? customer.credit_customer : Boolean(body.creditCustomer); const family = body.familyPlanning === undefined ? customer.family_planning : Boolean(body.familyPlanning); const date = family ? cleanText(body.nextFamilyPlanningDate ?? customer.next_family_planning_date, 10) : ''; if (fullName.length < 2 || !validPhone(phone)) return json(res, 400, { error: 'Enter valid customer details' }); if (family && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return json(res, 400, { error: 'Select the next family planning date' }); const rows = await sql`UPDATE duka_customers SET full_name = ${fullName}, phone = ${phone}, location = ${location}, credit_customer = ${credit}, family_planning = ${family}, next_family_planning_date = ${date || null}, sms_reminders = ${Boolean(body.smsReminders && family)}, updated_at = NOW() WHERE id = ${id} AND user_id = ${user.id} RETURNING *`; await recordActivity(user.id, 'customer_updated', { customerId: id }); return json(res, 200, { customer: publicCustomer(rows[0]) })
    }
    return methodNotAllowed(res, ['GET', 'PATCH'])
  } catch (error) { if (error.statusCode === 413) return json(res, 413, { error: error.message }); console.error('customers failed', error); return json(res, 500, { error: 'Unable to manage customer' }) }
}
