import { randomUUID, recordActivity, sql } from './auth.js'
import { cleanText, requireUser } from './profile.js'

export { sql, randomUUID, recordActivity, cleanText, requireUser }

export const supplierIdFromRequest = (req) => cleanText(req.query?.id || req.url?.split('/suppliers/')[1]?.split('/')[0], 80)

export const parseAmountCents = (value) => {
  const normalized = String(value ?? '').replace(/[\s,]|KES/gi, '')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  const cents = Math.round(Number(normalized) * 100)
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}

export const formatAmount = (cents) => `KES ${(Number(cents || 0) / 100).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

export const publicSupplier = (row) => ({
  id: row.id,
  initials: initials(row.name),
  name: row.name,
  phone: row.phone,
  products: row.products,
  paymentTerms: row.payment_terms,
  active: row.active,
  suppliedCents: Number(row.supplied_cents || 0),
  paidCents: Number(row.paid_cents || 0),
  balanceCents: Number(row.balance_cents || 0),
  supplied: formatAmount(row.supplied_cents),
  paid: formatAmount(row.paid_cents),
  balance: formatAmount(row.balance_cents),
  status: Number(row.balance_cents || 0) > 0 ? 'Owed' : 'Paid',
})

export const supplierSummaryQuery = (userId, supplierId = null) => sql`
  SELECT s.id, s.name, s.phone, s.products, s.payment_terms, s.active,
    COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_supplies x WHERE x.supplier_id = s.id AND x.user_id = ${userId}), 0) AS supplied_cents,
    COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_payments x WHERE x.supplier_id = s.id AND x.user_id = ${userId}), 0) AS paid_cents,
    COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_supplies x WHERE x.supplier_id = s.id AND x.user_id = ${userId}), 0) -
    COALESCE((SELECT SUM(amount_cents) FROM duka_supplier_payments x WHERE x.supplier_id = s.id AND x.user_id = ${userId}), 0) AS balance_cents
  FROM duka_suppliers s
  WHERE s.user_id = ${userId} ${supplierId ? sql`AND s.id = ${supplierId}` : sql``}
  ORDER BY s.created_at DESC
`
