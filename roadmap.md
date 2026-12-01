# HOUSE OF MOTORCYCLE (بيت الموتسيكلات) — Roadmap (from Master Blueprint V3.1)

- [x] Phase 1 Foundation: auth, branch, roles, RLS, audit log
- [x] Phase 2 CRM: customers + contacts, leads pipeline, assignments/transfer, follow-ups, global search, dashboard
- [x] Phase 3 (part): catalog (brands/models/variants/prices + history), suppliers, vehicle units by chassis, inspection, transfers, movements
- [x] Phase 3 (rest, part): purchase orders with approval, partial receipt by chassis (cost carried to unit)
- [ ] Phase 3 (rest): supplier invoices/returns, stock counts, QR labels
- [x] Phase 4 Sales & Booking: reservations + deposits (auto-confirm on verified deposit, expiry, extend, cancel), multi-unit invoices, discount approvals, receipts with verification, delivery checklist, adjustable sales settings
- [ ] Phase 4 (rest): customer returns after delivery, deposit refunds, printable invoice/receipt
- [x] Phase 5 Finance & Installments: installment contracts + schedules (oldest-first allocation, overdue aging, versioned rescheduling), cashboxes with balances, expenses/owner draws/supplier payments, transfers, shift cash counts, payment verification queue
- [ ] Phase 5 (rest): double-entry chart of accounts/journal, late penalties (awaiting management terms)
- [x] Phase 6 Commissions & After-sales: versioned commission rules, earned on approval / reversed on cancel, payouts from cashbox; paperwork tracking, warranty, complaints/maintenance cases, customer ratings
- [x] Phase 7 Reports & exports: sales by model/category/employee, collections, slow stock, installment aging, profit (cost roles only), CSV export
- [ ] Phase 7 (rest): notifications, PDF export
- [ ] Phase 8 Production: opening balances, Google Sheets import, UAT
- [x] Branches screen prepared (`/admin/branches`): list, add, activate — branch switching in operations and document transfer between branches remain disabled. Vehicle scanning screen prepared (`/scan`) as a placeholder only; scanning is not activated.
- Placeholder values awaiting management (editable in إعدادات البيع والحجز): deposit minimum 2000, reservation 3 days, discount limits sales manager 5% / sales 2% / moderator 1%
- Placeholder commission rules (editable on Commissions page): sales 1%, moderator 0.5%, sales manager 0.5% of invoice total, paid to the invoice creator
- Blocked on management decisions (blueprint §13): commission split between moderator and closer, installment penalties
