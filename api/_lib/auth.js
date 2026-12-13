import { neon } from '@neondatabase/serverless'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { parseCookies } from './http.js'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is not configured')

export const sql = neon(databaseUrl)
const scryptAsync = promisify(scrypt)

export const ensureAuthSchema = async () => {
  await sql`
    CREATE TABLE IF NOT EXISTS duka_users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL UNIQUE,
      shop_name TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_user_notifications (
      user_id TEXT PRIMARY KEY REFERENCES duka_users(id) ON DELETE CASCADE,
      sms_reminders BOOLEAN NOT NULL DEFAULT TRUE,
      family_planning_reminders BOOLEAN NOT NULL DEFAULT TRUE,
      login_alerts BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_account_activity (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS duka_account_activity_user_created_idx ON duka_account_activity (user_id, created_at DESC)`
  await sql`
    CREATE TABLE IF NOT EXISTS duka_suppliers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      products TEXT NOT NULL DEFAULT '',
      payment_terms TEXT NOT NULL DEFAULT 'Cash on delivery',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, name)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_products (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sku TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'unit',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, name)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_supplier_products (
      supplier_id TEXT NOT NULL REFERENCES duka_suppliers(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES duka_products(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (supplier_id, product_id)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_supplier_supplies (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      supplier_id TEXT NOT NULL REFERENCES duka_suppliers(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`ALTER TABLE duka_supplier_supplies ADD COLUMN IF NOT EXISTS product_id TEXT REFERENCES duka_products(id)`
  await sql`ALTER TABLE duka_supplier_supplies ADD COLUMN IF NOT EXISTS quantity INTEGER CHECK (quantity IS NULL OR quantity > 0)`
  await sql`ALTER TABLE duka_supplier_supplies ADD COLUMN IF NOT EXISTS unit_cost_cents INTEGER CHECK (unit_cost_cents IS NULL OR unit_cost_cents > 0)`
  await sql`
    CREATE TABLE IF NOT EXISTS duka_supplier_payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      supplier_id TEXT NOT NULL REFERENCES duka_suppliers(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      method TEXT NOT NULL DEFAULT 'Cash',
      note TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS duka_suppliers_user_active_idx ON duka_suppliers (user_id, active, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS duka_supplier_products_product_idx ON duka_supplier_products (product_id, user_id)`
  await sql`CREATE INDEX IF NOT EXISTS duka_supplier_supplies_supplier_created_idx ON duka_supplier_supplies (supplier_id, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS duka_supplier_payments_supplier_created_idx ON duka_supplier_payments (supplier_id, created_at DESC)`
  await sql`
    CREATE TABLE IF NOT EXISTS duka_inventory (
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES duka_products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      status TEXT NOT NULL DEFAULT 'Healthy',
      shelf_location TEXT NOT NULL DEFAULT '',
      reorder_level INTEGER NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, product_id)
    )
  `
  await sql`
    CREATE TABLE IF NOT EXISTS duka_supplier_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES duka_products(id) ON DELETE RESTRICT,
      supplier_id TEXT REFERENCES duka_suppliers(id) ON DELETE SET NULL,
      supplier_name TEXT NOT NULL DEFAULT '',
      supplier_phone TEXT NOT NULL DEFAULT '',
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      status TEXT NOT NULL DEFAULT 'Placed',
      message_status TEXT NOT NULL DEFAULT 'not_configured',
      message_reference TEXT NOT NULL DEFAULT '',
      message_body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `
  await sql`CREATE INDEX IF NOT EXISTS duka_supplier_orders_user_created_idx ON duka_supplier_orders (user_id, created_at DESC)`
  await sql`CREATE INDEX IF NOT EXISTS duka_supplier_orders_product_created_idx ON duka_supplier_orders (product_id, created_at DESC)`
  await ensureCustomerSchema()
  await ensureSalesSchema()
}

let salesSchemaPromise
export const ensureSalesSchema = () => {
  if (!salesSchemaPromise) salesSchemaPromise = (async () => {
    await ensureCustomerSchema()
    await sql`
      CREATE TABLE IF NOT EXISTS duka_sales (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
        receipt_number TEXT NOT NULL,
        customer_id TEXT REFERENCES duka_customers(id) ON DELETE SET NULL,
        customer_name TEXT NOT NULL DEFAULT 'Walk-in customer',
        payment_method TEXT NOT NULL DEFAULT 'Cash',
        total_cents INTEGER NOT NULL CHECK (total_cents > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, receipt_number)
      )
    `
    await sql`
      CREATE TABLE IF NOT EXISTS duka_sale_items (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
        sale_id TEXT NOT NULL REFERENCES duka_sales(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES duka_products(id) ON DELETE RESTRICT,
        product_name TEXT NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents > 0),
        line_total_cents INTEGER NOT NULL CHECK (line_total_cents > 0),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
    await sql`CREATE INDEX IF NOT EXISTS duka_sales_user_created_idx ON duka_sales (user_id, created_at DESC)`
    await sql`CREATE INDEX IF NOT EXISTS duka_sales_user_payment_idx ON duka_sales (user_id, payment_method, created_at DESC)`
    await sql`CREATE INDEX IF NOT EXISTS duka_sale_items_sale_idx ON duka_sale_items (sale_id, created_at DESC)`
    await sql`CREATE INDEX IF NOT EXISTS duka_sale_items_user_product_idx ON duka_sale_items (user_id, product_id, created_at DESC)`
  })().catch((error) => { salesSchemaPromise = undefined; throw error })
  return salesSchemaPromise
}

let customerSchemaPromise
export const ensureCustomerSchema = () => {
  if (!customerSchemaPromise) customerSchemaPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS duka_customers (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        location TEXT NOT NULL DEFAULT '',
        credit_customer BOOLEAN NOT NULL DEFAULT FALSE,
        credit_balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (credit_balance_cents >= 0),
        family_planning BOOLEAN NOT NULL DEFAULT FALSE,
        next_family_planning_date DATE,
        sms_reminders BOOLEAN NOT NULL DEFAULT FALSE,
        lifetime_spend_cents INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_spend_cents >= 0),
        active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, phone, full_name)
      )
    `
    await sql`
      CREATE TABLE IF NOT EXISTS duka_customer_debt_entries (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
        customer_id TEXT NOT NULL REFERENCES duka_customers(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('credit', 'payment')),
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        method TEXT NOT NULL DEFAULT 'Cash',
        note TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
    await sql`
      CREATE TABLE IF NOT EXISTS duka_customer_visits (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES duka_users(id) ON DELETE CASCADE,
        customer_id TEXT NOT NULL REFERENCES duka_customers(id) ON DELETE CASCADE,
        visit_date DATE NOT NULL,
        status TEXT NOT NULL DEFAULT 'Completed',
        notes TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `
    await sql`CREATE INDEX IF NOT EXISTS duka_customers_user_active_name_idx ON duka_customers (user_id, active, full_name)`
    await sql`CREATE INDEX IF NOT EXISTS duka_customers_user_credit_idx ON duka_customers (user_id, credit_customer, credit_balance_cents DESC)`
    await sql`CREATE INDEX IF NOT EXISTS duka_customers_user_family_idx ON duka_customers (user_id, family_planning, next_family_planning_date)`
    await sql`CREATE INDEX IF NOT EXISTS duka_customer_debt_customer_created_idx ON duka_customer_debt_entries (customer_id, created_at DESC)`
    await sql`CREATE INDEX IF NOT EXISTS duka_customer_visits_customer_date_idx ON duka_customer_visits (customer_id, visit_date DESC)`
  })().catch((error) => { customerSchemaPromise = undefined; throw error })
  return customerSchemaPromise
}

export const normalizePhone = (value = '') => {
  const phone = String(value).replace(/[\s()-]/g, '')
  if (phone.startsWith('07')) return `+254${phone.slice(1)}`
  if (phone.startsWith('254')) return `+${phone}`
  return phone
}

export const hashPin = async (pin) => {
  const salt = randomBytes(16).toString('hex')
  const hash = (await scryptAsync(pin, salt, 64)).toString('hex')
  return `${salt}:${hash}`
}

export const verifyPin = async (pin, stored) => {
  const [salt, expectedHex] = String(stored).split(':')
  if (!salt || !expectedHex) return false
  const actual = await scryptAsync(pin, salt, 64)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

const hashToken = (token) => createHash('sha256').update(token).digest('hex')

export const createSession = async (userId) => {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
  await sql`INSERT INTO duka_auth_sessions (token_hash, user_id, expires_at) VALUES (${hashToken(token)}, ${userId}, ${expiresAt})`
  return token
}

export const getSession = async (req) => {
  const token = parseCookies(req).duka_session
  if (!token) return null
  const rows = await sql`
    SELECT u.id, u.full_name, u.phone, u.shop_name, s.token_hash
    FROM duka_auth_sessions s
    JOIN duka_users u ON u.id = s.user_id
    WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > NOW()
    LIMIT 1
  `
  return rows[0] || null
}

export const deleteSession = async (req) => {
  const token = parseCookies(req).duka_session
  if (token) await sql`DELETE FROM duka_auth_sessions WHERE token_hash = ${hashToken(token)}`
}

export const publicUser = (user) => ({ id: user.id, fullName: user.full_name, phone: user.phone, shopName: user.shop_name })

export const getAuthenticatedUser = async (req) => getSession(req)

export const recordActivity = async (userId, eventType, metadata = {}) => {
  await sql`INSERT INTO duka_account_activity (id, user_id, event_type, metadata) VALUES (${randomUUID()}, ${userId}, ${eventType}, ${JSON.stringify(metadata)}::jsonb)`
}

export const publicNotifications = (row = {}) => ({
  smsReminders: row.sms_reminders ?? true,
  familyPlanningReminders: row.family_planning_reminders ?? true,
  loginAlerts: row.login_alerts ?? true,
})

export const validateCredentials = ({ phone, pin }) => {
  const normalizedPhone = normalizePhone(phone)
  if (!/^\+?[0-9]{9,15}$/.test(normalizedPhone)) return 'Enter a valid phone number'
  if (!/^\d{4}$/.test(String(pin || ''))) return 'PIN must be 4 digits'
  return null
}

export { hashToken, randomUUID }
