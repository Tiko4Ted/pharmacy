<script setup>
import { computed, h, onMounted, ref } from 'vue'
import { jsPDF } from 'jspdf'
import {
  PhArrowLeft as ArrowLeft,
  PhArrowRight as ArrowRight,
  PhBell as Bell,
  PhCalendarBlank as CalendarBlank,
  PhCube as Box,
  PhCheck as Check,
  PhCaretRight as CaretRight,
  PhChartLineUp as ChartLineUp,
  PhCreditCard as CreditCard,
  PhDeviceMobile as DeviceMobile,
  PhDownloadSimple as DownloadSimple,
  PhHouse as House,
  PhMagnifyingGlass as MagnifyingGlass,
  PhList as List,
  PhPackage as Package,
  PhX as Close,
  PhPlus as Plus,
  PhReceipt as Receipt,
  PhShoppingCart as ShoppingCart,
  PhSignOut as SignOut,
  PhStorefront as Storefront,
  PhTruck as Truck,
  PhUser as User,
  PhUsers as Users,
  PhUsersThree as UsersThree,
  PhWarning as Warning,
} from '@phosphor-icons/vue'

const currentScreen = ref('login')
const toast = ref('')
const search = ref('')
const menuOpen = ref(false)
const loginPhone = ref('')
const loginPin = ref('')
const loginLoading = ref(false)
const loginError = ref('')
const accountFullName = ref('')
const accountPhone = ref('')
const accountShopName = ref('')
const accountTermsAccepted = ref(false)
const accountPin = ref('')
const accountPinConfirmation = ref('')
const pinStage = ref('create')
const accountLoading = ref(false)
const accountError = ref('')
const currentUser = ref(null)
const profileLoading = ref(false)
const profileError = ref('')
const personalName = ref('')
const personalPhone = ref('')
const shopName = ref('')
const currentPin = ref('')
const newPin = ref('')
const confirmNewPin = ref('')
const notificationSettings = ref({ smsReminders: true, familyPlanningReminders: true, loginAlerts: true })
const activities = ref([])
const debtPaymentOpen = ref(false)
const debtPaymentAmount = ref('')
const debtPaymentLoading = ref(false)
const customerList = ref([])
const customerLoading = ref(false)
const customerError = ref('')
const customerSeedLoading = ref(false)
const customerForm = ref({ fullName: '', phone: '', location: '', creditCustomer: false, familyPlanning: false, nextFamilyPlanningDate: '', smsReminders: true })
const customerSaveLoading = ref(false)
const customerSaveError = ref('')
const salesList = ref([])
const salesLoading = ref(false)
const salesError = ref('')
const salesPaymentFilter = ref('')
const saleDraftItems = ref([])
const saleDraftProductId = ref('')
const saleDraftQuantity = ref('1')
const saleDraftUnitPrice = ref('')
const saleDraftCustomerId = ref('')
const saleDraftPaymentMethod = ref('M-Pesa')
const saleLoading = ref(false)
const saleError = ref('')
const salesSeedLoading = ref(false)
const lastSale = ref(null)
const dashboardLoading = ref(false)
const dashboardError = ref('')
const dashboardData = ref({ todaySales: 'KES 0', yesterdayChange: 'No sales yet', receipts: 0, mpesaToday: 'KES 0', mpesaShare: '0% of sales', debts: 'KES 0', debtCustomers: 0, weeklyTotal: 'KES 0', weeklyChange: '0% vs previous week', weeklySales: [], topProducts: [], recentSales: [] })
const reportType = ref('customers')
const reportStartDate = ref('')
const reportEndDate = ref('')
const reportSearch = ref('')
const reportPayment = ref('')
const reportFamilyPlanning = ref(false)
const reportLowStock = ref(false)
const reportLoading = ref(false)
const reportError = ref('')
const reportData = ref({ title: 'Customer report', columns: [], rows: [], summary: [], generatedAt: '' })
const familyPlanningDate = ref('2026-12-18')
const scheduleVisitOpen = ref(false)
const scheduleDate = ref('2026-12-18')
const customerFilter = ref('all')
const showAllVisits = ref(false)
const openVisitNote = ref(null)

// Local-only fixture data for UI review. This is intentionally static until the API layer is added.
const mockData = {
  shop: { owner: 'Wanjiku Kamau', name: 'Corner Shop', phone: '+254 712 345 678' },
  dashboard: {
    todaySales: 'KES 48,650', yesterdayChange: '+12% vs yesterday', receipts: 23,
    mpesaToday: 'KES 31,200', mpesaShare: '64% of sales', debts: 'KES 86,400', debtCustomers: 23,
    weeklySales: [28, 36, 31, 48, 42, 58, 48],
    weeklyLabels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'],
    topProducts: [
      { name: 'Paracetamol 500mg', units: 96, revenue: 'KES 4,800' },
      { name: 'ORS Sachets', units: 42, revenue: 'KES 2,940' },
      { name: 'Artemether-Lumefantrine 20/120mg', units: 28, revenue: 'KES 6,720' },
    ],
  },
  sales: [
    { initials: 'WK', name: 'Wanjiku Kamau', receipt: '#RC-2048 · 4:12 PM · 6 items', amount: 'KES 1,850', badge: 'M-Pesa' },
    { initials: 'OO', name: 'Otieno Odhiambo', receipt: '#RC-2047 · 3:40 PM · 3 items', amount: 'KES 620', badge: 'Cash' },
    { initials: 'AM', name: 'Aisha Mohamed', receipt: '#RC-2046 · 2:55 PM · 11 items', amount: 'KES 3,400', badge: 'Credit' },
    { initials: 'KC', name: 'Kiprono Cheruiyot', receipt: '#RC-2045 · 1:28 PM · 8 items', amount: 'KES 2,780', badge: 'M-Pesa' },
    { initials: 'HA', name: 'Hassan Ali', receipt: '#RC-2044 · 12:15 PM · 4 items', amount: 'KES 950', badge: 'Cash' },
  ],
  customers: [
    ['WK', 'Wanjiku Kamau', '0712 345 678 · Kawagware', 'KES 0', 'Cleared'],
    ['OO', 'Otieno Odhiambo', '0722 910 442 · Kilimani', 'KES 4,200', 'Owing'],
    ['AM', 'Aisha Mohamed', '0733 218 905 · Eastleigh', 'KES 12,500', 'Owing'],
    ['MN', 'Mwangi Njoroge', '0745 673 009 · Githurai', 'KES 9,800', 'Overdue'],
    ['HA', 'Hassan Ali', '0711 802 664 · South B', 'KES 15,000', 'Owing'],
  ],
  suppliers: [
    { initials: 'UG', name: 'Unga Group Ltd', receipt: 'Maize & wheat flour', amount: 'KES 62,000', badge: 'Owed' },
    { initials: 'BA', name: 'Bidco Africa', receipt: 'Cooking oil, soap', amount: 'KES 48,500', badge: 'Owed' },
    { initials: 'BD', name: 'Brookside Dairy', receipt: 'Milk, yoghurt', amount: 'KES 0', badge: 'Paid' },
    { initials: 'KC', name: 'Kenafric Industries', receipt: 'Biscuits, sweets', amount: 'KES 22,300', badge: 'Owed' },
  ],
  stock: [
    ['P5', 'Paracetamol 500mg', 'Price KES 50 · 100 tablets', '4 packs left', 'Low'],
    ['OR', 'ORS Sachets', 'Price KES 70 · 20 sachets', '6 packs left', 'Reorder'],
    ['AL', 'Artemether-Lumefantrine 20/120mg', 'Price KES 240 · 6 tablets', '2 packs left', 'Low'],
    ['AM', 'Amoxicillin 500mg', 'Price KES 180 · 21 capsules', '0 packs left', 'Out'],
    ['DP', 'Depo-Provera Injection', 'Price KES 450 · 1 dose', '9 doses left', 'Healthy'],
  ],
}

const selectedCustomer = ref({ initials: 'OO', name: 'Otieno Odhiambo', contact: '0722 910 442 · Kilimani', balance: 'KES 4,200', status: 'Owing', familyPlanning: true, nextReminder: '18 Dec 2026', visits: [{ date: '22 Oct 2026', label: 'Visit 1', status: 'Completed', notes: 'Started monthly treatment. Client requested afternoon reminders.' }, { date: '20 Nov 2026', label: 'Visit 2', status: 'Completed', notes: 'Client arrived 2 days late and was taking antibiotics. Pharmacist advised follow-up before treatment.' }, { date: '18 Dec 2026', label: 'Upcoming', status: 'Scheduled', notes: '' }, { date: '20 Sep 2026', label: 'Visit 0', status: 'Completed', notes: 'Initial family planning counselling and treatment collection.' }, { date: '20 Aug 2026', label: 'Visit 0', status: 'Completed', notes: 'Client enrolled in the family planning reminder programme.' }] })
const supplierPaymentOpen = ref(false)
const supplierPaymentAmount = ref('')
const supplierPaymentMethod = ref('Cash')
const supplierSupplyOpen = ref(false)
const supplierSupplyDescription = ref('')
const supplierSupplyAmount = ref('')
const supplierSupplyProductId = ref('')
const supplierSupplyQuantity = ref('')
const supplierSupplyUnitCost = ref('')
const productList = ref([])
const newProductName = ref('')
const supplierList = ref([])
const supplierLoading = ref(false)
const supplierError = ref('')
const newSupplierName = ref('')
const newSupplierPhone = ref('')
const newSupplierProducts = ref('')
const newSupplierTerms = ref('Cash on delivery')
const stockList = ref([])
const stockLoading = ref(false)
const stockError = ref('')
const stockEditOpen = ref(null)
const stockEditQuantity = ref('')
const stockEditStatus = ref('Healthy')
const stockEditShelf = ref('')
const stockEditReorder = ref('10')
const orderOpen = ref(null)
const orderQuantity = ref('')
const orderSupplierMode = ref('existing')
const orderSupplierId = ref('')
const orderNewSupplierName = ref('')
const orderNewSupplierPhone = ref('')
const orderOneTimeSupplierName = ref('')
const orderOneTimeSupplierPhone = ref('')
const orderLoading = ref(false)
const orderError = ref('')
const stockEntryProductName = ref('')
const stockEntrySku = ref('')
const stockEntryUnit = ref('pack')
const stockEntryQuantity = ref('')
const stockEntryUnitCost = ref('')
const stockEntryShelf = ref('')
const stockEntryReorder = ref('10')
const stockEntrySupplierId = ref('')
const stockEntryLoading = ref(false)
const stockEntryError = ref('')
const seedLoading = ref(false)
const selectedSupplier = ref({ initials: 'UG', name: 'Unga Group Ltd', contact: 'Maize and wheat flour supplier', balance: 'KES 62,000', status: 'Owed', supplies: [{ date: '08 Dec 2026', description: 'Pharmacy stock delivery', total: 'KES 84,000' }, { date: '25 Nov 2026', description: 'Flour and wellness products', total: 'KES 36,500' }], payments: [{ date: '10 Dec 2026', method: 'M-Pesa', amount: 'KES 22,000' }, { date: '02 Dec 2026', method: 'Bank transfer', amount: 'KES 15,000' }] })

const screens = [
  'create-account', 'create-pin', 'login', 'profile', 'profile-personal', 'profile-shop', 'profile-pin', 'profile-notifications', 'profile-activity', 'dashboard', 'sales',
  'new-sale', 'payment-received', 'customers', 'customer-detail', 'add-customer', 'suppliers',
  'add-supplier', 'supplier-detail', 'stock', 'add-stock', 'reports',
]

const screenIndex = computed(() => screens.indexOf(currentScreen.value))
const isAppScreen = computed(() => screenIndex.value >= 3)
const userName = computed(() => currentUser.value?.fullName || 'Shop owner')
const userShop = computed(() => currentUser.value?.shopName || 'Your shop')
const userInitials = computed(() => userName.value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U')

const navigate = (screen) => {
  currentScreen.value = screen
  search.value = ''
  menuOpen.value = false
  if (screen !== 'customer-detail') debtPaymentOpen.value = false
  if (screen !== 'supplier-detail') supplierPaymentOpen.value = false
  if (screen !== 'supplier-detail') supplierSupplyOpen.value = false
  if (screen === 'customers') loadCustomers()
  if (screen === 'dashboard') loadDashboard()
  if (screen === 'sales') { loadSales(); loadProducts() }
  if (screen === 'new-sale') { loadProducts(); loadCustomers() }
  if (screen === 'suppliers') loadSuppliers()
  if (screen === 'stock') { loadStock(); loadSuppliers() }
  if (screen === 'add-stock') loadSuppliers()
  if (screen === 'reports') loadReport()
  window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'auto' }))
}

const loadCustomers = async () => {
  customerLoading.value = true; customerError.value = ''
  try {
    const response = await fetch(`/api/customers?filter=${encodeURIComponent(customerFilter.value)}&limit=100`, { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load customers')
    customerList.value = payload.customers || []
  } catch (error) { customerError.value = error instanceof TypeError ? 'Unable to reach the customer service.' : error.message } finally { customerLoading.value = false }
}

const seedSampleCustomers = async () => {
  if (customerSeedLoading.value) return
  customerSeedLoading.value = true; customerError.value = ''
  try {
    const response = await fetch('/api/customers?resource=seed', { method: 'POST', credentials: 'include' }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load sample customers')
    await loadCustomers(); showToast(payload.message || 'Sample customers loaded')
  } catch (error) { customerError.value = error instanceof TypeError ? 'Unable to reach the customer service.' : error.message } finally { customerSeedLoading.value = false }
}

const loadSales = async () => {
  salesLoading.value = true; salesError.value = ''
  try {
    const query = new URLSearchParams({ resource: 'sales', limit: '100' }); if (salesPaymentFilter.value) query.set('payment', salesPaymentFilter.value)
    const response = await fetch(`/api/products?${query.toString()}`, { credentials: 'include' }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load sales'); salesList.value = payload.items || []
  } catch (error) { salesError.value = error instanceof TypeError ? 'Unable to reach the sales service.' : error.message } finally { salesLoading.value = false }
}

const seedSampleSales = async () => {
  if (salesSeedLoading.value) return
  salesSeedLoading.value = true; salesError.value = ''
  try {
    const response = await fetch('/api/products?resource=seed-sales', { method: 'POST', credentials: 'include' }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load sample sales')
    await loadSales(); await loadDashboard(); showToast(payload.message || 'Sample sales loaded')
  } catch (error) { salesError.value = error instanceof TypeError ? 'Unable to reach the sales service.' : error.message } finally { salesSeedLoading.value = false }
}

const loadDashboard = async () => {
  dashboardLoading.value = true; dashboardError.value = ''
  try { const response = await fetch('/api/products?resource=dashboard', { credentials: 'include' }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load dashboard'); dashboardData.value = payload.dashboard } catch (error) { dashboardError.value = error instanceof TypeError ? 'Unable to reach the dashboard service.' : error.message } finally { dashboardLoading.value = false }
}

const loadReport = async () => {
  reportLoading.value = true; reportError.value = ''
  try {
    const query = new URLSearchParams({ resource: 'reports', type: reportType.value, search: reportSearch.value, startDate: reportStartDate.value, endDate: reportEndDate.value, payment: reportPayment.value, familyPlanning: String(reportFamilyPlanning.value), lowStock: String(reportLowStock.value) })
    const response = await fetch(`/api/products?${query.toString()}`, { credentials: 'include' }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to load report'); reportData.value = payload.report
  } catch (error) { reportError.value = error instanceof TypeError ? 'Unable to reach the reports service.' : error.message } finally { reportLoading.value = false }
}

const reportFilterSummary = computed(() => {
  const filters = []
  if (reportStartDate.value) filters.push(`From ${reportStartDate.value}`)
  if (reportEndDate.value) filters.push(`To ${reportEndDate.value}`)
  if (reportSearch.value) filters.push(`Search: ${reportSearch.value}`)
  if (reportPayment.value) filters.push(reportPayment.value)
  if (reportFamilyPlanning.value) filters.push('Family planning only')
  if (reportLowStock.value) filters.push('Low stock only')
  return filters.length ? filters.join(' · ') : 'All available records'
})

const reportSlug = computed(() => reportType.value.replace(/[^a-z0-9]+/gi, '-').toLowerCase())

const downloadReportPdf = async () => {
  await loadReport()
  if (reportError.value || !reportData.value.rows.length) return
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth(); const pageHeight = doc.internal.pageSize.getHeight(); const margin = 34; const usableWidth = pageWidth - margin * 2
  let y = margin
  const generated = new Date(reportData.value.generatedAt || Date.now()).toLocaleString('en-KE')
  const drawHeader = () => { doc.setFillColor(24, 75, 67); doc.rect(0, 0, pageWidth, 70, 'F'); doc.setTextColor(255, 255, 255); doc.setFontSize(19); doc.setFont('helvetica', 'bold'); doc.text(reportData.value.title, margin, 31); doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(`Duka Manager · Generated ${generated}`, margin, 51); doc.setTextColor(31, 41, 55); y = 94 }
  const drawFooter = () => { doc.setFontSize(8); doc.setTextColor(107, 114, 128); doc.text(`Filters: ${reportFilterSummary.value}`, margin, pageHeight - 18); doc.text(`Page ${doc.getNumberOfPages()}`, pageWidth - margin - 40, pageHeight - 18) }
  drawHeader(); doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(reportFilterSummary.value, margin, y); y += 24
  const summaryWidth = usableWidth / Math.max(reportData.value.summary.length, 1)
  reportData.value.summary.forEach((item, index) => { const x = margin + index * summaryWidth; doc.setFillColor(245, 247, 246); doc.roundedRect(x, y, summaryWidth - 8, 42, 5, 5, 'F'); doc.setFontSize(8); doc.setTextColor(107, 114, 128); doc.text(item.label, x + 9, y + 15); doc.setFontSize(12); doc.setFont('helvetica', 'bold'); doc.setTextColor(24, 75, 67); doc.text(item.value, x + 9, y + 32); doc.setFont('helvetica', 'normal') }); y += 60
  const columnCount = reportData.value.columns.length; const columnWidth = usableWidth / columnCount; const lineHeight = 10
  const drawTableHeader = () => { doc.setFillColor(24, 75, 67); doc.rect(margin, y, usableWidth, 24, 'F'); doc.setFontSize(8); doc.setFont('helvetica', 'bold'); doc.setTextColor(255, 255, 255); reportData.value.columns.forEach((column, index) => doc.text(column, margin + index * columnWidth + 6, y + 16, { maxWidth: columnWidth - 12 })); y += 24; doc.setFont('helvetica', 'normal') }
  drawTableHeader()
  reportData.value.rows.forEach((row, rowIndex) => {
    const wrapped = row.map((cell) => doc.splitTextToSize(String(cell ?? '-'), columnWidth - 12)); const rowHeight = Math.max(...wrapped.map((lines) => lines.length), 1) * lineHeight + 8
    if (y + rowHeight > pageHeight - 35) { drawFooter(); doc.addPage(); drawHeader(); drawTableHeader() }
    if (rowIndex % 2 === 0) { doc.setFillColor(248, 250, 249); doc.rect(margin, y, usableWidth, rowHeight, 'F') }
    doc.setFontSize(7.5); doc.setTextColor(31, 41, 55); wrapped.forEach((lines, index) => doc.text(lines, margin + index * columnWidth + 6, y + 15, { maxWidth: columnWidth - 12 })); y += rowHeight
  })
  drawFooter(); doc.save(`duka-manager-${reportSlug.value}-report-${new Date().toISOString().slice(0, 10)}.pdf`)
}

const addSaleItem = () => {
  const product = productList.value.find((row) => row.id === saleDraftProductId.value); const quantity = Number.parseInt(saleDraftQuantity.value, 10); const unitPrice = saleDraftUnitPrice.value
  if (!product || !Number.isSafeInteger(quantity) || quantity <= 0 || !unitPrice) { saleError.value = 'Select a product, quantity, and selling price.'; return }
  saleDraftItems.value = [...saleDraftItems.value, { productId: product.id, productName: product.name, quantity, unitPrice }]; saleDraftProductId.value = ''; saleDraftQuantity.value = '1'; saleDraftUnitPrice.value = ''; saleError.value = ''
}

const removeSaleItem = (index) => { saleDraftItems.value = saleDraftItems.value.filter((_, itemIndex) => itemIndex !== index) }
const saleDraftTotal = computed(() => saleDraftItems.value.reduce((sum, item) => sum + (Number.parseFloat(String(item.unitPrice).replace(/[^0-9.]/g, '')) || 0) * item.quantity, 0))
const completeSale = async () => {
  if (saleLoading.value) return; saleError.value = ''; if (!saleDraftItems.value.length) { saleError.value = 'Add at least one product to the sale.'; return }
  saleLoading.value = true
  try {
    const response = await fetch('/api/products?resource=sales', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ items: saleDraftItems.value, customerId: saleDraftCustomerId.value, paymentMethod: saleDraftPaymentMethod.value }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || 'Unable to complete sale')
    lastSale.value = payload.sale; saleDraftItems.value = []; saleDraftCustomerId.value = ''; saleDraftPaymentMethod.value = 'M-Pesa'; showToast('Sale completed successfully'); navigate('payment-received')
  } catch (error) { saleError.value = error instanceof TypeError ? 'Unable to reach the sales service.' : error.message } finally { saleLoading.value = false }
}

const loadSuppliers = async () => {
  supplierLoading.value = true
  supplierError.value = ''
  try {
    const response = await fetch('/api/suppliers', { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load suppliers')
    supplierList.value = payload.suppliers
  } catch (error) {
    supplierError.value = error instanceof TypeError ? 'Unable to reach the supplier service.' : error.message
  } finally {
    supplierLoading.value = false
  }
}

const loadProducts = async () => {
  try {
    const response = await fetch('/api/products', { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (response.ok) productList.value = payload.products
  } catch { /* supplier screen reports its own save errors */ }
}

const loadStock = async () => {
  stockLoading.value = true; stockError.value = ''
  try {
    const response = await fetch('/api/products?resource=stock', { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load stock')
    stockList.value = payload.stock
  } catch (error) { stockError.value = error instanceof TypeError ? 'Unable to reach the stock service.' : error.message } finally { stockLoading.value = false }
}

const seedSampleData = async () => {
  seedLoading.value = true; stockError.value = ''
  try {
    const response = await fetch('/api/products?resource=seed', { method: 'POST', credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load sample data')
    await loadStock(); await loadSuppliers()
    showToast(`${payload.stockSeeded} pharmacy stock items loaded`)
  } catch (error) { stockError.value = error instanceof TypeError ? 'Unable to reach the sample data service.' : error.message } finally { seedLoading.value = false }
}

const saveStockEntry = async () => {
  stockEntryLoading.value = true; stockEntryError.value = ''
  try {
    const response = await fetch('/api/products?resource=stock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ productName: stockEntryProductName.value, sku: stockEntrySku.value, unit: stockEntryUnit.value, quantity: stockEntryQuantity.value, unitCost: stockEntryUnitCost.value, shelfLocation: stockEntryShelf.value, reorderLevel: stockEntryReorder.value, supplierId: stockEntrySupplierId.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to save stock entry')
    stockEntryProductName.value = ''; stockEntrySku.value = ''; stockEntryQuantity.value = ''; stockEntryUnitCost.value = ''; stockEntryShelf.value = ''; stockEntrySupplierId.value = ''
    showToast('Stock saved successfully'); navigate('stock')
  } catch (error) { stockEntryError.value = error instanceof TypeError ? 'Unable to reach the stock service.' : error.message } finally { stockEntryLoading.value = false }
}

const beginStockEdit = (item) => { orderOpen.value = null; stockEditOpen.value = item.productId; stockEditQuantity.value = String(item.quantity); stockEditStatus.value = item.status; stockEditShelf.value = item.shelfLocation; stockEditReorder.value = String(item.reorderLevel) }
const updateStock = async (item) => {
  stockError.value = ''
  try {
    const response = await fetch(`/api/products?resource=stock&productId=${encodeURIComponent(item.productId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ quantity: stockEditQuantity.value, status: stockEditStatus.value, shelfLocation: stockEditShelf.value, reorderLevel: stockEditReorder.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to update stock')
    stockList.value = stockList.value.map((row) => row.productId === item.productId ? payload.stock : row); stockEditOpen.value = null; showToast('Inventory updated')
  } catch (error) { stockError.value = error instanceof TypeError ? 'Unable to reach the stock service.' : error.message }
}

const beginOrder = async (item) => { stockEditOpen.value = null; orderOpen.value = item.productId; orderQuantity.value = ''; orderSupplierMode.value = 'existing'; orderSupplierId.value = ''; orderError.value = ''; await loadSuppliers() }
const placeOrder = async (item) => {
  orderLoading.value = true; orderError.value = ''
  try {
    const body = { productId: item.productId, quantity: orderQuantity.value }
    if (orderSupplierMode.value === 'existing') body.supplierId = orderSupplierId.value
    if (orderSupplierMode.value === 'new') body.newSupplier = { name: orderNewSupplierName.value, phone: orderNewSupplierPhone.value }
    if (orderSupplierMode.value === 'one-time') body.oneTimeSupplier = { name: orderOneTimeSupplierName.value, phone: orderOneTimeSupplierPhone.value }
    const response = await fetch('/api/products?resource=orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to place order')
    orderOpen.value = null; showToast(payload.order.messageStatus === 'sent' ? 'Order placed and supplier notified' : 'Order saved; messaging is not configured')
  } catch (error) { orderError.value = error instanceof TypeError ? 'Unable to reach the ordering service.' : error.message } finally { orderLoading.value = false }
}

const createProduct = async () => {
  supplierError.value = ''
  try {
    const response = await fetch('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ name: newProductName.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to create product')
    productList.value = [...productList.value, payload.product].sort((a, b) => a.name.localeCompare(b.name))
    supplierSupplyProductId.value = payload.product.id
    newProductName.value = ''
    showToast('Product added')
  } catch (error) { supplierError.value = error instanceof TypeError ? 'Unable to reach the product service.' : error.message }
}

const createSupplier = async () => {
  supplierError.value = ''
  supplierLoading.value = true
  try {
    const response = await fetch('/api/suppliers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ name: newSupplierName.value, phone: newSupplierPhone.value, products: newSupplierProducts.value, paymentTerms: newSupplierTerms.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to create supplier')
    supplierList.value = [payload.supplier, ...supplierList.value]
    newSupplierName.value = ''; newSupplierPhone.value = ''; newSupplierProducts.value = ''; newSupplierTerms.value = 'Cash on delivery'
    showToast('Supplier added')
    navigate('suppliers')
  } catch (error) {
    supplierError.value = error instanceof TypeError ? 'Unable to reach the supplier service.' : error.message
  } finally {
    supplierLoading.value = false
  }
}

const login = async () => {
  if (loginLoading.value) return
  loginError.value = ''
  loginLoading.value = true
  try {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ phone: loginPhone.value, pin: loginPin.value }),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to log in')
    currentUser.value = payload.user
    navigate('dashboard')
  } catch (error) {
    loginError.value = error instanceof TypeError ? 'Unable to reach the login service. Check your connection and try again.' : error.message
  } finally {
    loginLoading.value = false
  }
}

const loadSession = async () => {
  try {
    const response = await fetch('/api/auth/me', { credentials: 'include' })
    if (!response.ok) return
    const payload = await response.json()
    currentUser.value = payload.user
    if (currentScreen.value === 'login') navigate('dashboard')
  } catch {
    // The login screen remains available when the session service is unreachable.
  }
}

const loadProfile = async (screen) => {
  profileError.value = ''
  if (screen === 'profile-pin') return
  profileLoading.value = true
  try {
    const endpoint = { 'profile-personal': 'personal', 'profile-shop': 'shop', 'profile-notifications': 'notifications', 'profile-activity': 'activity' }[screen]
    const response = await fetch(`/api/profile/${endpoint}`, { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load profile')
    if (screen === 'profile-personal') {
      personalName.value = payload.user.fullName
      personalPhone.value = payload.user.phone
    } else if (screen === 'profile-shop') {
      shopName.value = payload.shop.shopName
    } else if (screen === 'profile-notifications') {
      notificationSettings.value = payload.notifications
    } else if (screen === 'profile-activity') {
      activities.value = payload.activities
    }
  } catch (error) {
    profileError.value = error instanceof TypeError ? 'Unable to reach the profile service.' : error.message
  } finally {
    profileLoading.value = false
  }
}

const logout = async () => {
  try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }) } finally { currentUser.value = null; navigate('login') }
}

const openProfileSection = (screen) => {
  navigate(screen)
  loadProfile(screen)
}

const savePersonal = async () => {
  await saveProfile('/api/profile/personal', { fullName: personalName.value, phone: personalPhone.value }, (payload) => { currentUser.value = payload.user })
}

const saveShop = async () => {
  await saveProfile('/api/profile/shop', { shopName: shopName.value }, (payload) => { currentUser.value = payload.user })
}

const savePin = async () => {
  if (newPin.value !== confirmNewPin.value) { profileError.value = 'The new PINs do not match.'; return }
  await saveProfile('/api/profile/pin', { currentPin: currentPin.value, newPin: newPin.value }, () => { currentPin.value = ''; newPin.value = ''; confirmNewPin.value = '' }, 'POST')
}

const saveNotifications = async () => {
  await saveProfile('/api/profile/notifications', notificationSettings.value, (payload) => { notificationSettings.value = payload.notifications })
}

const saveProfile = async (endpoint, body, onSuccess, method = 'PATCH') => {
  profileError.value = ''
  profileLoading.value = true
  try {
    const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(body) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to save changes')
    onSuccess(payload)
    showToast('Changes saved')
  } catch (error) {
    profileError.value = error instanceof TypeError ? 'Unable to reach the profile service.' : error.message
  } finally {
    profileLoading.value = false
  }
}

const continueAccountSetup = () => {
  accountError.value = ''
  if (!accountFullName.value.trim() || !accountPhone.value.trim() || !accountShopName.value.trim()) {
    accountError.value = 'Enter your full name, phone number, and shop name.'
    return
  }
  if (!accountTermsAccepted.value) {
    accountError.value = 'Accept the Terms and Conditions to continue.'
    return
  }
  accountPin.value = ''
  accountPinConfirmation.value = ''
  pinStage.value = 'create'
  navigate('create-pin')
}

const handlePinKey = (key) => {
  const target = pinStage.value === 'create' ? accountPin : accountPinConfirmation
  if (key === '⌫') target.value = target.value.slice(0, -1)
  else if (/^\d$/.test(String(key)) && target.value.length < 4) target.value += key
  accountError.value = ''
}

const createAccount = async () => {
  accountError.value = ''
  if (pinStage.value === 'create') {
    if (accountPin.value.length !== 4) {
      accountError.value = 'Enter all 4 digits of your PIN.'
      return
    }
    pinStage.value = 'confirm'
    accountPinConfirmation.value = ''
    return
  }
  if (accountPinConfirmation.value.length !== 4) {
    accountError.value = 'Confirm all 4 digits of your PIN.'
    return
  }
  if (accountPinConfirmation.value !== accountPin.value) {
    accountError.value = 'The PINs do not match. Try again.'
    accountPinConfirmation.value = ''
    return
  }
  if (accountLoading.value) return
  accountLoading.value = true
  try {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ fullName: accountFullName.value, phone: accountPhone.value, shopName: accountShopName.value, pin: accountPin.value }),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to create account')
    currentUser.value = payload.user
    navigate('dashboard')
  } catch (error) {
    accountError.value = error instanceof TypeError ? 'Unable to reach the account service. Check your connection and try again.' : error.message
  } finally {
    accountLoading.value = false
  }
}

onMounted(loadSession)

const openCustomer = async (customer) => {
  customerError.value = ''
  try {
    const response = await fetch(`/api/customers?customerId=${encodeURIComponent(customer.id)}`, { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load customer')
    const detail = payload.customer
    selectedCustomer.value = { id: detail.id, initials: detail.initials, name: detail.fullName, contact: [detail.phone, detail.location].filter(Boolean).join(' · '), balance: detail.balance, status: detail.status, familyPlanning: detail.familyPlanning, nextReminder: formatDate(detail.nextFamilyPlanningDate), visits: payload.visits || [], debtEntries: payload.debtEntries || [] }
    showAllVisits.value = false; openVisitNote.value = null; scheduleDate.value = detail.nextFamilyPlanningDate || ''
    navigate('customer-detail')
  } catch (error) { customerError.value = error instanceof TypeError ? 'Unable to reach the customer service.' : error.message }
}

const openSupplier = async (supplier) => {
  supplierError.value = ''
  supplierLoading.value = true
  try {
    const response = await fetch(`/api/suppliers?supplierId=${encodeURIComponent(supplier.id)}`, { credentials: 'include' })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to load supplier')
    selectedSupplier.value = payload.supplier
    await loadProducts()
    supplierSupplyProductId.value = productList.value.find((product) => payload.supplier.products?.some?.((linked) => linked.id === product.id))?.id || productList.value[0]?.id || ''
    navigate('supplier-detail')
  } catch (error) {
    supplierError.value = error instanceof TypeError ? 'Unable to reach the supplier service.' : error.message
  } finally {
    supplierLoading.value = false
  }
}

const recordSupplierPayment = async () => {
  supplierError.value = ''
  try {
    const response = await fetch(`/api/suppliers?supplierId=${encodeURIComponent(selectedSupplier.value.id)}&resource=payments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ amount: supplierPaymentAmount.value, method: supplierPaymentMethod.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to record payment')
    selectedSupplier.value = { ...selectedSupplier.value, ...payload.supplier, payments: [payload.payment, ...(selectedSupplier.value.payments || [])] }
    supplierPaymentAmount.value = ''; supplierPaymentOpen.value = false
    showToast('Supplier payment recorded and balance updated')
  } catch (error) { supplierError.value = error instanceof TypeError ? 'Unable to reach the supplier service.' : error.message }
}

const recordSupplierSupply = async () => {
  supplierError.value = ''
  try {
    const response = await fetch(`/api/suppliers?supplierId=${encodeURIComponent(selectedSupplier.value.id)}&resource=supplies`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ productId: supplierSupplyProductId.value, description: supplierSupplyDescription.value, quantity: supplierSupplyQuantity.value, unitCost: supplierSupplyUnitCost.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to record supply')
    selectedSupplier.value = { ...selectedSupplier.value, ...payload.supplier, supplies: [payload.supply, ...(selectedSupplier.value.supplies || [])] }
    supplierSupplyDescription.value = ''; supplierSupplyQuantity.value = ''; supplierSupplyUnitCost.value = ''; supplierSupplyOpen.value = false
    showToast('Supply recorded and balance updated')
  } catch (error) { supplierError.value = error instanceof TypeError ? 'Unable to reach the supplier service.' : error.message }
}

const isFamilyPlanning = (row) => ['Otieno Odhiambo', 'Aisha Mohamed'].includes(row[1])
const setCustomerFilter = (filter) => { customerFilter.value = filter; loadCustomers() }
const toggleVisitNote = (index) => { openVisitNote.value = openVisitNote.value === index ? null : index }
const formatDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not scheduled'
const scheduleFamilyPlanningVisit = async () => {
  if (!scheduleDate.value || !selectedCustomer.value.id) return
  const response = await fetch(`/api/customers?customerId=${encodeURIComponent(selectedCustomer.value.id)}&resource=visits`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ date: scheduleDate.value, status: 'Scheduled' }) })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) return showToast(payload.error || 'Unable to schedule visit')
  selectedCustomer.value.nextReminder = formatDate(scheduleDate.value); selectedCustomer.value.visits = [payload.visit, ...selectedCustomer.value.visits.filter((visit) => visit.status !== 'Scheduled')]; scheduleVisitOpen.value = false; showToast('Family planning date scheduled')
}

const toggleMenu = () => { menuOpen.value = !menuOpen.value }
const closeMenu = () => { menuOpen.value = false }

const showToast = (message) => {
  toast.value = message
  window.clearTimeout(showToast.timer)
  showToast.timer = window.setTimeout(() => { toast.value = '' }, 2400)
}

const recordDebtPayment = async () => {
  if (!debtPaymentAmount.value || debtPaymentLoading.value || !selectedCustomer.value.id) return
  debtPaymentLoading.value = true
  try {
    const response = await fetch(`/api/customers?customerId=${encodeURIComponent(selectedCustomer.value.id)}&resource=payments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ amount: debtPaymentAmount.value }) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to record debt payment')
    selectedCustomer.value.balance = payload.customer.balance; selectedCustomer.value.status = payload.customer.status; selectedCustomer.value.debtEntries = [payload.payment, ...(selectedCustomer.value.debtEntries || [])]; debtPaymentAmount.value = ''; debtPaymentOpen.value = false; showToast('Debt payment recorded and balance updated')
  } catch (error) { showToast(error instanceof TypeError ? 'Unable to reach the customer service.' : error.message) } finally { debtPaymentLoading.value = false }
}

const saveCustomer = async () => {
  if (customerSaveLoading.value) return
  customerSaveLoading.value = true; customerSaveError.value = ''
  try {
    const response = await fetch('/api/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(customerForm.value) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(payload.error || 'Unable to save customer')
    customerForm.value = { fullName: '', phone: '', location: '', creditCustomer: false, familyPlanning: false, nextFamilyPlanningDate: '', smsReminders: true }
    await loadCustomers(); showToast('Customer saved successfully'); navigate('customers')
  } catch (error) { customerSaveError.value = error instanceof TypeError ? 'Unable to reach the customer service.' : error.message } finally { customerSaveLoading.value = false }
}

const filteredCustomers = computed(() => customerList.value.filter((customer) => `${customer.fullName} ${customer.phone} ${customer.location}`.toLowerCase().includes(search.value.toLowerCase())))

const filteredStock = computed(() => {
  return mockData.stock.filter((row) => row.join(' ').toLowerCase().includes(search.value.toLowerCase()))
})

const filteredSales = computed(() => salesList.value.filter((row) => Object.values(row).join(' ').toLowerCase().includes(search.value.toLowerCase())))
const setSalesPaymentFilter = (payment) => { salesPaymentFilter.value = payment; loadSales() }
const filteredSuppliers = computed(() => supplierList.value.filter((supplier) => `${supplier.name} ${supplier.phone} ${supplier.products}`.toLowerCase().includes(search.value.toLowerCase())))
const visibleVisits = computed(() => {
  const visits = [...selectedCustomer.value.visits].sort((a, b) => new Date(a.date) - new Date(b.date))
  return showAllVisits.value ? visits : visits.slice(-3)
})

const statusClass = (status) => status === 'Cleared' ? 'status cleared' : status === 'Overdue' ? 'status overdue' : 'status owing'
const icon = (component, props = {}) => h(component, { size: 20, ...props })
const AppHeader = { props: ['title', 'subtitle', 'back', 'homeHeader'], emits: ['back', 'menu'], setup(props, { emit }) { return () => h('div', { class: ['page-header', { 'home-header': props.homeHeader }] }, [props.back !== false ? h('button', { class: 'back-button', onClick: () => emit('back') }, [icon(ArrowLeft)]) : null, h('div', [h('h1', props.title), h('p', props.subtitle)]), h('button', { class: 'page-menu-trigger', 'aria-label': 'Open menu', onClick: () => emit('menu') }, [icon(List, { size: 21 })])]) } }
const PageHeader = { props: ['title', 'subtitle', 'placeholder', 'modelValue'], emits: ['update:modelValue', 'menu'], setup(props, { emit }) { return () => h('div', { class: 'page-header' }, [h('div', [h('h1', props.title), h('p', props.subtitle)]), h('button', { class: 'page-menu-trigger', 'aria-label': 'Open menu', onClick: () => emit('menu') }, [icon(List, { size: 21 })]), h('div', { class: 'search-field' }, [icon(MagnifyingGlass, { size: 19 }), h('input', { placeholder: props.placeholder, value: props.modelValue, onInput: event => emit('update:modelValue', event.target.value) })])]) } }
const ListRow = { props: ['icon', 'label'], emits: ['click'], setup(props, { emit }) { return () => h('button', { class: 'list-row', onClick: () => emit('click') }, [icon(props.icon, { size: 21 }), h('span', props.label), icon(CaretRight, { size: 18 })]) } }
const QuickAction = { props: ['icon', 'label'], setup(props, { emit }) { return () => h('button', { class: 'quick-action', onClick: () => emit('click') }, [h('span', [icon(props.icon, { size: 22 })]), h('small', props.label)]) } }
const MetricCard = { props: ['label', 'value', 'note', 'icon', 'warning'], setup(props) { return () => h('div', { class: 'metric-card' }, [h('span', { class: ['metric-icon', { warning: props.warning }] }, [icon(props.icon, { size: 19 })]), h('small', props.label), h('strong', props.value), h('em', { class: { warning: props.warning } }, props.note)]) } }
const SaleRow = { props: ['initials', 'name', 'receipt', 'amount', 'badge'], setup(props) { return () => h('div', { class: 'customer-row' }, [h('div', { class: 'avatar' }, props.initials), h('div', { class: 'row-main' }, [h('strong', props.name), h('small', props.receipt)]), h('div', { class: 'row-side' }, [h('strong', props.amount), h('small', { class: 'status owing' }, props.badge)])]) } }
const ItemRow = { props: ['name', 'detail', 'count'], setup(props) { return () => h('div', { class: 'item-row' }, [h('div', [h('strong', props.name), h('small', props.detail)]), h('div', { class: 'stepper' }, [h('button', '−'), h('b', props.count), h('button', '+')])]) } }
const FormField = { props: ['label', 'placeholder'], setup(props) { return () => h('label', [props.label, h('input', { placeholder: props.placeholder })]) } }
const ReceiptLine = { props: ['label', 'amount', 'strong'], setup(props) { return () => h('div', { class: ['receipt-line', { strong: props.strong }] }, [h('span', props.label), h('strong', props.amount)]) } }
</script>

<template>
  <div class="app-frame">
    <header v-if="isAppScreen" class="desktop-header">
      <div class="brand-lockup"><span class="brand-mark">C</span><span>Duka Manager</span></div>
      <button class="desktop-menu-trigger" @click="toggleMenu"><List :size="19" weight="regular" /> Menu</button>
      <div class="desktop-header-actions"><span class="desktop-user">A</span><button class="desktop-share">Share prototype</button></div>
    </header>

    <main class="stage">
      <section v-if="currentScreen === 'create-account'" class="auth-screen">
        <div class="auth-mark">C</div>
        <h1>Create Account</h1><p>Sign up to start managing your shop</p>
        <label>Full name<input v-model.trim="accountFullName" autocomplete="name" placeholder="e.g. Wanjiku Kamau" :disabled="accountLoading" /></label>
        <label>Phone number<input v-model.trim="accountPhone" inputmode="tel" autocomplete="tel" placeholder="+254 7XX XXX XXX" :disabled="accountLoading" /></label>
        <label>Shop name<input v-model.trim="accountShopName" autocomplete="organization" placeholder="e.g. Corner Pharmacy" :disabled="accountLoading" /></label>
        <label class="check-row"><input v-model="accountTermsAccepted" type="checkbox" :disabled="accountLoading" /> <span>I accept the Terms and Conditions</span></label>
        <p v-if="accountError" class="form-error" role="alert">{{ accountError }}</p>
        <button class="primary-button" :disabled="accountLoading" @click="continueAccountSetup">Continue <ArrowRight :size="18" /></button>
        <button class="text-button" @click="navigate('login')">Already have an account? Log in</button>
      </section>

      <section v-else-if="currentScreen === 'create-pin'" class="auth-screen pin-screen">
        <div class="auth-mark">C</div><h1>{{ pinStage === 'create' ? 'Create PIN' : 'Confirm PIN' }}</h1><p>{{ pinStage === 'create' ? 'Choose a 4-digit PIN to protect your shop' : 'Enter the same PIN again to confirm' }}</p>
        <div class="pin-dots"><i v-for="index in 4" :key="index" :class="{ filled: index <= (pinStage === 'create' ? accountPin.length : accountPinConfirmation.length) }"></i></div>
        <div class="keypad"><button v-for="key in [1,2,3,4,5,6,7,8,9,'',0,'⌫']" :key="key" :disabled="accountLoading || key === ''" @click="handlePinKey(key)">{{ key }}</button></div>
        <p v-if="accountError" class="form-error" role="alert">{{ accountError }}</p>
        <button class="primary-button" :disabled="accountLoading" @click="createAccount">{{ accountLoading ? 'Creating account...' : pinStage === 'create' ? 'Continue' : 'Finish setup' }} <Check v-if="pinStage === 'confirm' && !accountLoading" :size="18" /><ArrowRight v-else-if="!accountLoading" :size="18" /></button>
        <button class="text-button" :disabled="accountLoading" @click="pinStage === 'confirm' ? (pinStage = 'create', accountPinConfirmation = '') : navigate('create-account')">Back</button>
      </section>

      <section v-else-if="currentScreen === 'login'" class="auth-screen login-screen">
        <div class="auth-mark">C</div><h1>Welcome back!</h1><p>Log in to your shop</p>
        <label>Phone number<input v-model.trim="loginPhone" inputmode="tel" autocomplete="tel" placeholder="+254 7XX XXX XXX" :disabled="loginLoading" /></label>
        <label>PIN<input v-model="loginPin" inputmode="numeric" autocomplete="current-password" maxlength="4" placeholder="Enter 4-digit PIN" type="password" :disabled="loginLoading" @keyup.enter="login" /></label>
        <p v-if="loginError" class="form-error" role="alert">{{ loginError }}</p>
        <button class="forgot-button">Forgot PIN?</button>
        <button class="primary-button" :disabled="loginLoading" @click="login">{{ loginLoading ? 'Checking account...' : 'Log in' }} <ArrowRight v-if="!loginLoading" :size="18" /></button>
        <button class="download-button" @click="showToast('APK download link will be connected in the release setup.')"><DownloadSimple :size="18" /> Download Android app</button>
        <button class="text-button" @click="navigate('create-account')">Create a new account</button>
      </section>

      <section v-else-if="currentScreen === 'profile'" class="product-screen">
        <AppHeader title="Menu" subtitle="Manage your shop" :back="false" @menu="toggleMenu" />
        <div class="profile-hero"><div class="avatar avatar-large">{{ userInitials }}</div><div><h2>{{ userName }}</h2><p>Owner · {{ userShop }}</p></div></div>
        <div class="list-card profile-list">
          <ListRow :icon="User" label="Personal details" @click="openProfileSection('profile-personal')" /><ListRow :icon="Storefront" label="Shop details" @click="openProfileSection('profile-shop')" /><ListRow :icon="CreditCard" label="Change PIN" @click="openProfileSection('profile-pin')" /><ListRow :icon="Bell" label="Notifications" @click="openProfileSection('profile-notifications')" /><ListRow :icon="ChartLineUp" label="Account activity" @click="openProfileSection('profile-activity')" />
        </div><button class="list-card logout-row" @click="logout"><SignOut :size="21" /> Log out</button>
      </section>

      <section v-else-if="currentScreen === 'profile-personal'" class="product-screen">
        <AppHeader title="Personal details" subtitle="Keep your account information current" @back="navigate('profile')" @menu="toggleMenu" />
        <label>Full name<input v-model.trim="personalName" autocomplete="name" :disabled="profileLoading" /></label>
        <label>Phone number<input v-model.trim="personalPhone" inputmode="tel" autocomplete="tel" :disabled="profileLoading" /></label>
        <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p><button class="primary-button" :disabled="profileLoading" @click="savePersonal">{{ profileLoading ? 'Saving...' : 'Save changes' }} <Check :size="18" /></button>
      </section>

      <section v-else-if="currentScreen === 'profile-shop'" class="product-screen">
        <AppHeader title="Shop details" subtitle="Manage the shop identity on your account" @back="navigate('profile')" @menu="toggleMenu" />
        <label>Shop name<input v-model.trim="shopName" autocomplete="organization" :disabled="profileLoading" /></label>
        <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p><button class="primary-button" :disabled="profileLoading" @click="saveShop">{{ profileLoading ? 'Saving...' : 'Save changes' }} <Check :size="18" /></button>
      </section>

      <section v-else-if="currentScreen === 'profile-pin'" class="product-screen">
        <AppHeader title="Change PIN" subtitle="Use a new 4-digit PIN you do not reuse elsewhere" @back="navigate('profile')" @menu="toggleMenu" />
        <label>Current PIN<input v-model="currentPin" inputmode="numeric" maxlength="4" type="password" autocomplete="current-password" :disabled="profileLoading" /></label>
        <label>New PIN<input v-model="newPin" inputmode="numeric" maxlength="4" type="password" autocomplete="new-password" :disabled="profileLoading" /></label>
        <label>Confirm new PIN<input v-model="confirmNewPin" inputmode="numeric" maxlength="4" type="password" autocomplete="new-password" :disabled="profileLoading" /></label>
        <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p><button class="primary-button" :disabled="profileLoading" @click="savePin">{{ profileLoading ? 'Updating...' : 'Update PIN' }} <Check :size="18" /></button>
      </section>

      <section v-else-if="currentScreen === 'profile-notifications'" class="product-screen">
        <AppHeader title="Notifications" subtitle="Choose how Duka Manager keeps you informed" @back="navigate('profile')" @menu="toggleMenu" />
        <div class="list-card profile-list"><label class="check-row"><input v-model="notificationSettings.smsReminders" type="checkbox" :disabled="profileLoading" /><span>SMS reminders</span></label><label class="check-row"><input v-model="notificationSettings.familyPlanningReminders" type="checkbox" :disabled="profileLoading" /><span>Family planning reminders</span></label><label class="check-row"><input v-model="notificationSettings.loginAlerts" type="checkbox" :disabled="profileLoading" /><span>Login alerts</span></label></div>
        <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p><button class="primary-button" :disabled="profileLoading" @click="saveNotifications">{{ profileLoading ? 'Saving...' : 'Save preferences' }} <Check :size="18" /></button>
      </section>

      <section v-else-if="currentScreen === 'profile-activity'" class="product-screen">
        <AppHeader title="Account activity" subtitle="Recent security and profile events" @back="navigate('profile')" @menu="toggleMenu" />
        <div class="list-card ledger-list"><div v-for="activity in activities" :key="`${activity.type}-${activity.createdAt}`" class="ledger-row"><div><strong>{{ activity.label }}</strong><small>{{ new Date(activity.createdAt).toLocaleString('en-GB') }}</small></div><ChartLineUp :size="18" /></div><p v-if="!profileLoading && !activities.length" class="empty-state">No account activity yet.</p></div>
        <p v-if="profileError" class="form-error" role="alert">{{ profileError }}</p>
      </section>

      <section v-else-if="currentScreen === 'dashboard'" class="product-screen dashboard-screen">
        <AppHeader :title="`Good afternoon, ${userName.split(' ')[0]}`" subtitle="Here’s what’s happening in your shop today" :back="false" home-header @menu="toggleMenu" />
        <p v-if="dashboardError" class="form-error" role="alert">{{ dashboardError }}</p><div class="sales-hero"><span>Today’s sales</span><strong>{{ dashboardData.todaySales }}</strong><small>{{ dashboardData.yesterdayChange }} · {{ dashboardData.receipts }} receipts</small></div>
        <div class="quick-actions"><QuickAction :icon="UsersThree" label="Customer" @click="navigate('customers')" /><QuickAction :icon="Truck" label="Supplier" @click="navigate('suppliers')" /><QuickAction :icon="Package" label="Stock In" @click="navigate('stock')" /></div>
        <div class="metric-grid"><MetricCard label="M-Pesa payments" :value="dashboardData.mpesaToday" :note="dashboardData.mpesaShare" :icon="DeviceMobile" /><MetricCard label="Debts" :value="dashboardData.debts" :note="`${dashboardData.debtCustomers} customers`" :icon="Warning" warning /></div>
        <div class="finance-summary"><div><span>Outstanding debts</span><strong>{{ dashboardData.debts }}</strong><small>{{ dashboardData.debtCustomers }} customers currently taking credit</small></div><button @click="navigate('customers')">View debts <CaretRight :size="16" /></button></div>
        <div class="analytics-card"><div class="analytics-heading"><div><strong>Sales this week</strong><small>{{ dashboardData.weeklyTotal }} total</small></div><span>{{ dashboardData.weeklyChange }}</span></div><div class="bar-chart"><div v-for="day in dashboardData.weeklySales" :key="day.label + day.valueCents" class="bar-column"><div class="bar" :style="{ height: `${day.height}px` }"></div><small>{{ day.label }}</small></div></div></div>
        <div class="section-heading"><h3>Top products</h3><button @click="navigate('stock')">View stock</button></div>
        <div class="list-card top-products"><div v-for="product in dashboardData.topProducts" :key="product.name" class="product-row"><div><strong>{{ product.name }}</strong><small>{{ product.units }} units sold</small></div><strong>{{ product.revenue }}</strong></div><p v-if="!dashboardData.topProducts.length" class="empty-state">No product sales recorded yet.</p></div>
        <div class="section-heading"><h3>Recent sales</h3><button @click="navigate('sales')">View all</button></div>
        <div class="list-card"><SaleRow v-for="sale in dashboardData.recentSales" :key="sale.id" :initials="sale.productName.slice(0, 2).toUpperCase()" :name="sale.productName" :receipt="`${sale.receiptNumber} · ${sale.quantity} sold · ${sale.customerName}`" :amount="sale.lineTotal" :badge="sale.paymentMethod" /><p v-if="!dashboardData.recentSales.length" class="empty-state">No recent sales recorded yet.</p></div>
      </section>

      <section v-else-if="currentScreen === 'sales'" class="product-screen">
        <PageHeader title="Sales" :subtitle="`${salesList.length} sold products`" placeholder="Search product or receipt..." v-model="search" @menu="toggleMenu" />
        <button class="text-button seed-customers-button" :disabled="salesSeedLoading" @click="seedSampleSales">{{ salesSeedLoading ? 'Loading sample sales...' : 'Load pharmacy sample sales' }}</button>
        <div class="metric-grid"><MetricCard label="Sold products" :value="salesList.reduce((sum, sale) => sum + sale.quantity, 0)" note="loaded records" :icon="Package" /><MetricCard label="Sales value" :value="`KES ${(salesList.reduce((sum, sale) => sum + sale.lineTotalCents, 0) / 100).toLocaleString('en-KE')}`" note="selected view" :icon="Receipt" /></div>
        <div class="filter-row"><button :class="{ active: salesPaymentFilter === '' }" @click="setSalesPaymentFilter('')">All</button><button :class="{ active: salesPaymentFilter === 'M-Pesa' }" @click="setSalesPaymentFilter('M-Pesa')">M-Pesa</button><button :class="{ active: salesPaymentFilter === 'Cash' }" @click="setSalesPaymentFilter('Cash')">Cash</button><button :class="{ active: salesPaymentFilter === 'Credit' }" @click="setSalesPaymentFilter('Credit')">Credit</button></div>
        <p v-if="salesError" class="form-error" role="alert">{{ salesError }}</p><div v-if="salesLoading" class="empty-state">Loading sales...</div><div v-else-if="!filteredSales.length" class="empty-state">No sold products yet. Record a sale to see product-level history.</div><div v-else class="list-card"><SaleRow v-for="sale in filteredSales" :key="sale.id" :initials="sale.productName.slice(0, 2).toUpperCase()" :name="sale.productName" :receipt="`${sale.receiptNumber} · ${sale.quantity} sold · ${sale.customerName}`" :amount="sale.lineTotal" :badge="sale.paymentMethod" /></div>
      </section>

      <section v-else-if="currentScreen === 'new-sale'" class="product-screen">
        <AppHeader title="New Sale" subtitle="Add sold products to the receipt" @back="navigate('dashboard')" @menu="toggleMenu" />
        <label>Customer (optional)<select v-model="saleDraftCustomerId"><option value="">Walk-in customer</option><option v-for="customer in customerList" :key="customer.id" :value="customer.id">{{ customer.fullName }}{{ customer.balanceCents > 0 ? ' · Credit balance' : '' }}</option></select></label>
        <div class="sale-item-entry"><label>Product<select v-model="saleDraftProductId"><option value="" disabled>Select product</option><option v-for="product in productList" :key="product.id" :value="product.id">{{ product.name }}</option></select></label><div class="sale-entry-grid"><label>Quantity<input v-model="saleDraftQuantity" inputmode="numeric" /></label><label>Price per unit<input v-model="saleDraftUnitPrice" inputmode="decimal" placeholder="KES" /></label></div><button class="secondary-button" type="button" @click="addSaleItem">Add product</button></div>
        <div class="section-heading"><h3>Sold products ({{ saleDraftItems.length }})</h3><span class="muted-caption">{{ `KES ${saleDraftTotal.toLocaleString('en-KE')}` }}</span></div><div v-if="!saleDraftItems.length" class="empty-state compact-empty">Add products to build this sale.</div><div v-else class="list-card item-list"><div v-for="(item, index) in saleDraftItems" :key="`${item.productId}-${index}`" class="item-row"><div><strong>{{ item.productName }}</strong><small>{{ item.quantity }} × KES {{ Number.parseFloat(item.unitPrice).toLocaleString('en-KE') }}</small></div><button class="remove-item" type="button" @click="removeSaleItem(index)">Remove</button></div></div>
        <p class="field-label">Payment method</p><div class="filter-row"><button :class="{ active: saleDraftPaymentMethod === 'M-Pesa' }" @click="saleDraftPaymentMethod = 'M-Pesa'">M-Pesa</button><button :class="{ active: saleDraftPaymentMethod === 'Cash' }" @click="saleDraftPaymentMethod = 'Cash'">Cash</button><button :class="{ active: saleDraftPaymentMethod === 'Credit' }" @click="saleDraftPaymentMethod = 'Credit'">Credit</button></div><p v-if="saleError" class="form-error" role="alert">{{ saleError }}</p><button class="primary-button" :disabled="saleLoading" @click="completeSale">{{ saleLoading ? 'Completing...' : 'Complete sale' }} <Check :size="18" /></button>
      </section>

      <section v-else-if="currentScreen === 'payment-received'" class="auth-screen payment-screen"><div class="success-mark"><Check :size="40" /></div><h1>Sale completed</h1><strong class="payment-amount">{{ lastSale?.total || 'KES 0' }}</strong><p>{{ lastSale?.paymentMethod || 'Payment' }} · {{ lastSale?.receiptNumber || 'Receipt' }}</p><div class="receipt-card"><ReceiptLine v-for="item in lastSale?.items || []" :key="item.id" :label="`${item.productName} × ${item.quantity}`" :amount="item.lineTotal" /><hr /><ReceiptLine label="Customer" :amount="lastSale?.customerName || 'Walk-in customer'" /><ReceiptLine label="Total paid" :amount="lastSale?.total || 'KES 0'" strong /></div><button class="primary-button" @click="navigate('sales')">View sales</button></section>

      <section v-else-if="currentScreen === 'customers'" class="product-screen"><PageHeader title="Customers" :subtitle="`${customerList.length} customers`" placeholder="Search name or phone..." v-model="search" @menu="toggleMenu" /><button class="text-button seed-customers-button" :disabled="customerSeedLoading" @click="seedSampleCustomers">{{ customerSeedLoading ? 'Loading sample customers...' : 'Load pharmacy sample customers' }}</button><div class="filter-row"><button :class="{ active: customerFilter === 'all' }" @click="setCustomerFilter('all')">All</button><button :class="{ active: customerFilter === 'family-planning' }" @click="setCustomerFilter('family-planning')">Family planning</button><button :class="{ active: customerFilter === 'credit' }" @click="setCustomerFilter('credit')">With credit</button><button :class="{ active: customerFilter === 'top-buyers' }" @click="setCustomerFilter('top-buyers')">Top buyers</button></div><p v-if="customerError" class="form-error" role="alert">{{ customerError }}</p><div v-if="customerLoading" class="empty-state">Loading customers...</div><div v-else-if="!filteredCustomers.length" class="empty-state">No customers match this view.</div><div v-else class="list-card"><button v-for="customer in filteredCustomers" :key="customer.id" class="customer-row customer-button" @click="openCustomer(customer)"><div class="avatar">{{ customer.initials }}</div><div class="row-main"><strong>{{ customer.fullName }}</strong><small>{{ [customer.phone, customer.location].filter(Boolean).join(' · ') || 'No contact details' }}</small><small v-if="customer.familyPlanning" class="reminder-label">Family planning client</small></div><div class="row-side"><strong :class="{ debt: customer.balanceCents > 0 }">{{ customer.balance }}</strong><small :class="statusClass(customer.status)">{{ customer.status }}</small></div><CaretRight :size="17" /></button></div></section>

      <section v-else-if="currentScreen === 'customer-detail'" class="product-screen"><AppHeader :title="selectedCustomer.name" :subtitle="selectedCustomer.contact" @back="navigate('customers')" @menu="toggleMenu" /><div class="customer-detail-hero"><div class="avatar avatar-large">{{ selectedCustomer.initials }}</div><div><span>Current debt balance</span><strong>{{ selectedCustomer.balance }}</strong><small>{{ selectedCustomer.status }}</small></div></div><div class="detail-actions"><button class="primary-button" @click="debtPaymentOpen = !debtPaymentOpen"><CreditCard :size="18" /> Record debt payment</button></div><div v-if="debtPaymentOpen" class="payment-entry list-card"><label>Payment amount<input v-model="debtPaymentAmount" placeholder="e.g. KES 1,500" /></label><button class="primary-button" :disabled="debtPaymentLoading" @click="recordDebtPayment">{{ debtPaymentLoading ? 'Updating...' : 'Update balance' }}</button></div><div v-if="selectedCustomer.familyPlanning" class="reminder-card"><div><strong>Family planning client</strong><small>Next appointment: {{ selectedCustomer.nextReminder }}</small></div><span class="status cleared">Reminders on</span></div><div v-if="selectedCustomer.familyPlanning" class="visit-card"><div class="section-heading"><h3>Family planning visits</h3><button @click="scheduleVisitOpen = !scheduleVisitOpen"><CalendarBlank :size="16" /> Schedule new date</button></div><div v-if="scheduleVisitOpen" class="schedule-entry"><label>Next visit date<input v-model="scheduleDate" type="date" /></label><button class="primary-button" @click="scheduleFamilyPlanningVisit">Save date</button></div><div class="visit-list"> <div v-for="(visit, index) in visibleVisits" :key="`${visit.date}-${index}`" class="visit-row"><span class="visit-number">{{ index + 1 }}</span><div class="visit-main"><strong>{{ visit.label }}</strong><small>{{ visit.date }} · {{ visit.status }}</small><button v-if="visit.notes" class="notes-button" @click="toggleVisitNote(index)">Read notes</button><p v-if="visit.notes && openVisitNote === index" class="visit-note">{{ visit.notes }}</p></div></div></div><button v-if="selectedCustomer.visits.length > 3" class="show-more-button" @click="showAllVisits = !showAllVisits">{{ showAllVisits ? 'Show fewer visits' : `Show all ${selectedCustomer.visits.length} visits` }}</button></div><div class="section-heading"><h3>Debt history</h3><span class="muted-caption">Balance updates automatically</span></div><div class="list-card ledger-list"><div v-for="entry in selectedCustomer.debtEntries || []" :key="entry.id" class="ledger-row"><div><strong>{{ entry.type === 'payment' ? 'Debt payment' : 'Credit sale' }}</strong><small>{{ new Date(entry.createdAt).toLocaleDateString('en-GB') }} · {{ entry.method }}</small></div><strong :class="entry.type === 'payment' ? 'credit-paid' : 'debt'">{{ entry.type === 'payment' ? '−' : '+' }} {{ entry.amount }}</strong></div><p v-if="!(selectedCustomer.debtEntries || []).length" class="empty-state">No debt activity recorded yet.</p></div></section>

      <section v-else-if="currentScreen === 'add-customer'" class="product-screen"><AppHeader title="Add Customer" subtitle="New customer record" @back="navigate('customers')" @menu="toggleMenu" /><label>Full name<input v-model.trim="customerForm.fullName" placeholder="e.g. Otieno Odhiambo" :disabled="customerSaveLoading" /></label><label>Phone number<input v-model.trim="customerForm.phone" inputmode="tel" placeholder="+254 7XX XXX XXX" :disabled="customerSaveLoading" /></label><label>Location<input v-model.trim="customerForm.location" placeholder="e.g. Kilimani" :disabled="customerSaveLoading" /></label><label class="check-row"><input v-model="customerForm.creditCustomer" type="checkbox" :disabled="customerSaveLoading" /> <span>Credit customer</span></label><label class="check-row"><input v-model="customerForm.familyPlanning" type="checkbox" :disabled="customerSaveLoading" /> <span>Family planning client</span></label><label v-if="customerForm.familyPlanning" class="date-field">Next family planning date<input v-model="customerForm.nextFamilyPlanningDate" type="date" :disabled="customerSaveLoading" /></label><label v-if="customerForm.familyPlanning" class="check-row"><input v-model="customerForm.smsReminders" type="checkbox" :disabled="customerSaveLoading" /> <span>SMS reminders with consent</span></label><p v-if="customerSaveError" class="form-error" role="alert">{{ customerSaveError }}</p><button class="primary-button" :disabled="customerSaveLoading" @click="saveCustomer">{{ customerSaveLoading ? 'Saving...' : 'Save customer' }} <Check :size="18" /></button></section>

      <section v-else-if="currentScreen === 'suppliers'" class="product-screen"><PageHeader title="Suppliers" :subtitle="`${supplierList.length} active suppliers`" placeholder="Search supplier or product..." v-model="search" @menu="toggleMenu" /><div class="metric-grid"><MetricCard label="Amount owed" :value="`KES ${(supplierList.reduce((sum, supplier) => sum + supplier.balanceCents, 0) / 100).toLocaleString('en-KE')}`" :note="`${supplierList.filter((supplier) => supplier.balanceCents > 0).length} suppliers`" :icon="Warning" warning /><MetricCard label="Suppliers" :value="supplierList.length" note="in your shop" :icon="Truck" /></div><p v-if="supplierError" class="form-error" role="alert">{{ supplierError }}</p><div v-if="supplierLoading" class="empty-state">Loading suppliers...</div><div v-else-if="!filteredSuppliers.length" class="empty-state">No suppliers yet. Add your first supplier to start tracking deliveries and payments.</div><div v-else class="list-card"><SaleRow v-for="supplier in filteredSuppliers" :key="supplier.id" :initials="supplier.initials" :name="supplier.name" :receipt="supplier.products || supplier.phone || 'Supplier'" :amount="supplier.balance" :badge="supplier.status" @click="openSupplier(supplier)" /></div></section>

      <section v-else-if="currentScreen === 'supplier-detail'" class="product-screen">
        <AppHeader :title="selectedSupplier.name" :subtitle="selectedSupplier.phone || 'Supplier details'" @back="navigate('suppliers')" @menu="toggleMenu" />
        <div class="customer-detail-hero supplier-detail-hero"><div class="avatar avatar-large">{{ selectedSupplier.initials }}</div><div><span>Supplier balance owed</span><strong>{{ selectedSupplier.balance }}</strong><small>{{ selectedSupplier.status }}</small></div></div>
        <p v-if="supplierError" class="form-error" role="alert">{{ supplierError }}</p>
        <div class="detail-actions supplier-actions"><button class="primary-button" @click="supplierPaymentOpen = !supplierPaymentOpen"><CreditCard :size="18" /> Record supplier payment</button></div>
        <div v-if="supplierPaymentOpen" class="payment-entry list-card"><label>Payment amount<input v-model="supplierPaymentAmount" inputmode="decimal" placeholder="e.g. 10000" /></label><label>Payment method<select v-model="supplierPaymentMethod"><option>Cash</option><option>M-Pesa</option><option>Bank transfer</option></select></label><button class="primary-button" @click="recordSupplierPayment">Update supplier balance</button></div>
        <div class="section-heading"><h3>Supply history</h3><button @click="supplierSupplyOpen = !supplierSupplyOpen">Record supply</button></div>
        <div v-if="supplierSupplyOpen" class="payment-entry list-card"><label>Product<select v-model="supplierSupplyProductId"><option value="" disabled>Select product</option><option v-for="product in productList" :key="product.id" :value="product.id">{{ product.name }}</option></select></label><label>New product name<input v-model.trim="newProductName" placeholder="e.g. Paracetamol 500mg" /></label><button class="text-button" @click="createProduct">Add product to catalogue</button><label>Description<input v-model="supplierSupplyDescription" placeholder="e.g. Pharmacy stock delivery" /></label><label>Quantity received<input v-model="supplierSupplyQuantity" inputmode="numeric" placeholder="e.g. 24" /></label><label>Unit cost<input v-model="supplierSupplyUnitCost" inputmode="decimal" placeholder="e.g. 350" /></label><button class="primary-button" @click="recordSupplierSupply">Save supply</button></div>
        <div class="list-card ledger-list"><div v-for="supply in selectedSupplier.supplies" :key="supply.id" class="ledger-row"><div><strong>{{ supply.productName || supply.description }}</strong><small>{{ supply.quantity ? `${supply.quantity} units · ` : '' }}{{ new Date(supply.createdAt).toLocaleDateString('en-GB') }}</small></div><strong class="debt">{{ supply.amount }}</strong></div><p v-if="!selectedSupplier.supplies?.length" class="empty-state">No supplies recorded yet.</p></div>
        <div class="section-heading"><h3>Payment history</h3><span class="muted-caption">Partial payments retained</span></div><div class="list-card ledger-list"><div v-for="payment in selectedSupplier.payments" :key="payment.id" class="ledger-row"><div><strong>Supplier payment</strong><small>{{ new Date(payment.createdAt).toLocaleDateString('en-GB') }} · {{ payment.method }}</small></div><strong class="credit-paid">− {{ payment.amount }}</strong></div><p v-if="!selectedSupplier.payments?.length" class="empty-state">No payments recorded yet.</p></div>
      </section>

      <section v-else-if="currentScreen === 'add-supplier'" class="product-screen"><AppHeader title="Add Supplier" subtitle="New supplier record" @back="navigate('suppliers')" @menu="toggleMenu" /><label>Supplier name<input v-model.trim="newSupplierName" placeholder="e.g. Mediplus Pharmacy Wholesalers" :disabled="supplierLoading" /></label><label>Contact phone<input v-model.trim="newSupplierPhone" inputmode="tel" placeholder="+254 7XX XXX XXX" :disabled="supplierLoading" /></label><label>Products supplied<input v-model.trim="newSupplierProducts" placeholder="e.g. Medicines and medical supplies" :disabled="supplierLoading" /></label><label>Payment terms<select v-model="newSupplierTerms" :disabled="supplierLoading"><option>Cash on delivery</option><option>7 days credit</option><option>30 days credit</option></select></label><p v-if="supplierError" class="form-error" role="alert">{{ supplierError }}</p><button class="primary-button" :disabled="supplierLoading" @click="createSupplier">{{ supplierLoading ? 'Saving...' : 'Save supplier' }} <Check :size="18" /></button></section>

      <section v-else-if="currentScreen === 'stock'" class="product-screen">
        <PageHeader title="Stock" :subtitle="`${stockList.length} products`" placeholder="Search product..." v-model="search" @menu="toggleMenu" />
        <button class="text-button" :disabled="seedLoading" @click="seedSampleData">{{ seedLoading ? 'Loading sample data...' : 'Load pharmacy sample data' }}</button>
        <div class="metric-grid"><MetricCard label="Products" :value="stockList.length" note="in your catalogue" :icon="Box" /><MetricCard label="Low stock" :value="stockList.filter((item) => item.quantity <= item.reorderLevel).length" note="restock soon" :icon="Warning" warning /></div>
        <p v-if="stockError" class="form-error" role="alert">{{ stockError }}</p><div v-if="stockLoading" class="empty-state">Loading stock...</div><div v-else-if="!stockList.length" class="empty-state">No products yet. Add a product when recording a supplier order.</div>
        <div v-else class="list-card"><div v-for="item in stockList.filter((row) => `${row.name} ${row.sku} ${row.shelfLocation}`.toLowerCase().includes(search.toLowerCase()))" :key="item.productId" class="stock-list-item"><div class="customer-row stock-row" :class="{ 'is-expanded': stockEditOpen === item.productId || orderOpen === item.productId }"><div class="avatar">{{ item.name.slice(0, 2).toUpperCase() }}</div><div class="row-main"><strong>{{ item.name }}</strong><small>{{ item.quantity }} {{ item.unit }} remaining · {{ item.shelfLocation || 'Shelf not assigned' }}</small><small class="status" :class="{ overdue: item.status === 'Out of stock', owing: item.status === 'Low' }">{{ item.status }}</small></div><div class="row-actions"><button type="button" class="stock-action edit-action" :class="{ active: stockEditOpen === item.productId }" @click="beginStockEdit(item)">Edit</button><button type="button" class="stock-action order-action" :class="{ active: orderOpen === item.productId }" @click="beginOrder(item)">Order</button></div></div><div v-if="stockEditOpen === item.productId" class="stock-detail-panel"><div class="stock-panel-heading"><strong>Update {{ item.name }}</strong><button type="button" class="panel-close" aria-label="Close edit form" @click="stockEditOpen = null">Close</button></div><label>Remaining quantity<input v-model="stockEditQuantity" inputmode="numeric" /></label><label>Status<select v-model="stockEditStatus"><option>Healthy</option><option>Low</option><option>Out of stock</option></select></label><label>Shelf location (optional)<input v-model="stockEditShelf" placeholder="e.g. Shelf A3" /></label><label>Reorder level<input v-model="stockEditReorder" inputmode="numeric" /></label><button class="primary-button" @click="updateStock(item)">Save inventory</button></div><div v-if="orderOpen === item.productId" class="stock-detail-panel"><div class="stock-panel-heading"><strong>Order {{ item.name }}</strong><button type="button" class="panel-close" aria-label="Close order form" @click="orderOpen = null">Close</button></div><label>Quantity to order<input v-model="orderQuantity" inputmode="numeric" placeholder="e.g. 24" /></label><label>Supplier<select v-model="orderSupplierMode"><option value="existing">Existing supplier</option><option value="new">New supplier (save to list)</option><option value="one-time">One-time supplier</option></select></label><label v-if="orderSupplierMode === 'existing'">Choose supplier<select v-model="orderSupplierId"><option value="" disabled>Select supplier</option><option v-for="supplier in supplierList" :key="supplier.id" :value="supplier.id">{{ supplier.name }} · {{ supplier.phone || 'No phone' }}</option></select></label><template v-if="orderSupplierMode === 'new'"><label>Supplier name<input v-model="orderNewSupplierName" /></label><label>Supplier phone<input v-model="orderNewSupplierPhone" inputmode="tel" /></label></template><template v-if="orderSupplierMode === 'one-time'"><label>Contact name (optional)<input v-model="orderOneTimeSupplierName" /></label><label>Contact phone (optional)<input v-model="orderOneTimeSupplierPhone" inputmode="tel" /></label></template><p v-if="orderError" class="form-error" role="alert">{{ orderError }}</p><button class="primary-button" :disabled="orderLoading" @click="placeOrder(item)">{{ orderLoading ? 'Placing...' : 'Place order' }} <Check :size="18" /></button></div></div></div>
      </section>
      <section v-else-if="currentScreen === 'reports'" class="product-screen report-screen">
        <AppHeader title="Reports" subtitle="Build a custom PDF from your live records" @back="navigate('dashboard')" @menu="toggleMenu" />
        <div class="list-card report-builder">
          <div class="section-heading"><div><h3>Custom report</h3><span class="muted-caption">Customers, stock, sales, or suppliers</span></div><ChartLineUp :size="22" /></div>
          <label>Report type<select v-model="reportType"><option value="customers">Customers</option><option value="stock">Stock</option><option value="sales">Sales</option><option value="suppliers">Suppliers</option></select></label>
          <div class="report-date-grid"><label>From date<input v-model="reportStartDate" type="date" /></label><label>To date<input v-model="reportEndDate" type="date" /></label></div>
          <label>Search records<input v-model.trim="reportSearch" placeholder="Name, product, phone, receipt, or SKU" @keyup.enter="loadReport" /></label>
          <label v-if="reportType === 'sales'">Payment method<select v-model="reportPayment"><option value="">All payment methods</option><option>Cash</option><option>M-Pesa</option><option>Credit</option></select></label>
          <label v-if="reportType === 'customers'" class="check-row"><input v-model="reportFamilyPlanning" type="checkbox" /> <span>Family planning clients only</span></label>
          <label v-if="reportType === 'stock'" class="check-row"><input v-model="reportLowStock" type="checkbox" /> <span>Low and out-of-stock items only</span></label>
          <div class="report-actions"><button class="secondary-button" :disabled="reportLoading" @click="loadReport">{{ reportLoading ? 'Loading...' : 'Preview report' }}</button><button class="primary-button" :disabled="reportLoading || !reportData.rows.length" @click="downloadReportPdf"><DownloadSimple :size="18" /> Download PDF</button></div>
        </div>
        <p v-if="reportError" class="form-error" role="alert">{{ reportError }}</p>
        <div v-if="reportLoading" class="empty-state">Loading live report...</div>
        <div v-else class="report-preview"><div class="section-heading"><div><h3>{{ reportData.title }}</h3><span class="muted-caption">{{ reportFilterSummary }} · {{ reportData.rows.length }} records</span></div></div><div class="report-summary"><div v-for="item in reportData.summary" :key="item.label"><small>{{ item.label }}</small><strong>{{ item.value }}</strong></div></div><div v-if="reportData.rows.length" class="list-card report-table"><div class="report-table-row report-table-head" :style="{ '--report-columns': reportData.columns.length }"><strong v-for="column in reportData.columns" :key="column">{{ column }}</strong></div><div v-for="(row, rowIndex) in reportData.rows.slice(0, 100)" :key="rowIndex" class="report-table-row" :style="{ '--report-columns': reportData.columns.length }"><span v-for="(cell, cellIndex) in row" :key="`${rowIndex}-${cellIndex}`">{{ cell }}</span></div><p v-if="reportData.rows.length > 100" class="muted-caption report-limit">Preview shows the first 100 rows. The PDF includes all {{ reportData.rows.length }} rows.</p></div><div v-else class="empty-state">No records match these filters.</div></div>
      </section>
      <section v-else-if="currentScreen === 'add-stock'" class="product-screen"><AppHeader title="Stock In" subtitle="Record incoming stock" @back="navigate('stock')" @menu="toggleMenu" /><label>Product name<input v-model.trim="stockEntryProductName" placeholder="e.g. Paracetamol 500mg" :disabled="stockEntryLoading" /></label><label>SKU (optional)<input v-model.trim="stockEntrySku" placeholder="e.g. PCM-500" :disabled="stockEntryLoading" /></label><label>Unit<select v-model="stockEntryUnit" :disabled="stockEntryLoading"><option>pack</option><option>piece</option><option>bottle</option><option>box</option><option>dose</option></select></label><label>Quantity received<input v-model="stockEntryQuantity" inputmode="numeric" placeholder="e.g. 24" :disabled="stockEntryLoading" /></label><label>Cost per unit (optional)<input v-model="stockEntryUnitCost" inputmode="decimal" placeholder="e.g. 35" :disabled="stockEntryLoading" /></label><label>Shelf location (optional)<input v-model.trim="stockEntryShelf" placeholder="e.g. Shelf A3" :disabled="stockEntryLoading" /></label><label>Reorder level<input v-model="stockEntryReorder" inputmode="numeric" :disabled="stockEntryLoading" /></label><label>Supplier (optional)<select v-model="stockEntrySupplierId" :disabled="stockEntryLoading"><option value="">No supplier / one-time stock</option><option v-for="supplier in supplierList" :key="supplier.id" :value="supplier.id">{{ supplier.name }}</option></select></label><p v-if="stockEntryError" class="form-error" role="alert">{{ stockEntryError }}</p><button class="primary-button" :disabled="stockEntryLoading" @click="saveStockEntry">{{ stockEntryLoading ? 'Saving...' : 'Save stock entry' }} <Check :size="18" /></button></section>
    </main>

    <button v-if="currentScreen === 'dashboard' || currentScreen === 'sales'" class="home-fab" aria-label="Record a sale" @click="navigate('new-sale')"><ShoppingCart :size="21" weight="bold" /><span>Record sale</span></button>
    <button v-if="currentScreen === 'customers'" class="home-fab customer-fab" aria-label="Add customer" @click="navigate('add-customer')"><Plus :size="21" weight="bold" /><span>Add customer</span></button>
    <button v-if="currentScreen === 'suppliers'" class="home-fab" aria-label="Add supplier" @click="navigate('add-supplier')"><Plus :size="21" weight="bold" /><span>Add supplier</span></button>
    <button v-if="currentScreen === 'stock'" class="home-fab" aria-label="Record stock in" @click="navigate('add-stock')"><Plus :size="21" weight="bold" /><span>Stock in</span></button>
    <nav v-if="isAppScreen" class="bottom-nav"><button @click="navigate('dashboard')" :class="{ selected: currentScreen === 'dashboard' }"><House :size="20" />Home</button><button @click="navigate('sales')" :class="{ selected: currentScreen === 'sales' }"><ShoppingCart :size="20" />Sales</button><button @click="navigate('customers')" :class="{ selected: currentScreen === 'customers' }"><UsersThree :size="20" />Customers</button><button @click="navigate('stock')" :class="{ selected: currentScreen === 'stock' }"><Package :size="20" />Stock</button><button @click="navigate('suppliers')" :class="{ selected: currentScreen === 'suppliers' }"><Truck :size="20" />Suppliers</button></nav>
    <div v-if="menuOpen" class="menu-layer" @click.self="closeMenu">
      <aside class="menu-drawer" aria-label="Shop navigation">
        <div class="drawer-heading"><div class="brand-lockup"><span class="brand-mark">C</span><strong>Duka Manager</strong></div><button class="drawer-close" aria-label="Close menu" @click="closeMenu"><Close :size="21" weight="regular" /></button></div>
        <div class="drawer-profile"><div class="avatar">{{ userInitials }}</div><div><strong>{{ userName }}</strong><small>{{ userShop }}</small></div></div>
        <p class="drawer-label">Shop menu</p>
        <button class="drawer-row" @click="navigate('dashboard')"><House :size="20" weight="regular" /><span>Dashboard</span><CaretRight :size="17" /></button>
        <button class="drawer-row" @click="navigate('sales')"><Receipt :size="20" weight="regular" /><span>Sales</span><CaretRight :size="17" /></button>
        <button class="drawer-row" @click="navigate('customers')"><UsersThree :size="20" weight="regular" /><span>Customers</span><CaretRight :size="17" /></button>
        <button class="drawer-row" @click="navigate('suppliers')"><Truck :size="20" weight="regular" /><span>Suppliers</span><CaretRight :size="17" /></button>
        <button class="drawer-row" @click="navigate('stock')"><Package :size="20" weight="regular" /><span>Stock</span><CaretRight :size="17" /></button>
        <button class="drawer-row" @click="navigate('reports')"><ChartLineUp :size="20" weight="regular" /><span>Reports</span><CaretRight :size="17" /></button>
        <div class="drawer-divider"></div>
        <button class="drawer-row" @click="navigate('profile')"><User :size="20" weight="regular" /><span>Profile and settings</span><CaretRight :size="17" /></button>
        <button class="drawer-logout" @click="logout"><SignOut :size="20" weight="regular" /><span>Log out</span></button>
      </aside>
    </div>
    <div v-if="toast" class="toast">{{ toast }}</div>
  </div>
</template>

