# Pharmacy Dashboard QA Checklist

## Preconditions
- Backend running on `http://localhost:5000`
- Frontend running on `http://localhost:3000`
- Pharmacist account exists
- DB migrations applied including `pharmacy_dashboard_v2_migration.sql`

## A. Pharmacy Onboarding
- [ ] Register pharmacy profile with valid +251 phone and unique license.
- [ ] Upload logo file.
- [ ] Upload license file.
- [ ] Pick location from map and save coordinates.
- [ ] Set working days and hours.
- [ ] Verify status badge shows pending/verified/rejected/suspended as expected.

## B. Inventory Tests
- [ ] Add stock with batch number.
- [ ] Add same batch again and verify quantity merges.
- [ ] Add stock with supplier and barcode.
- [ ] Edit quantity/price/threshold.
- [ ] Soft delete item.
- [ ] Restore deleted item.
- [ ] Verify inventory history records adjustment details.
- [ ] Filter by low stock.
- [ ] Filter by expiring soon.
- [ ] Filter by expired.
- [ ] Filter by supplier.
- [ ] Filter by batch number.
- [ ] Sort by expiry, quantity, price.

## C. FIFO and Expiry Logic
- [ ] Create two batches for same medicine (different expiry dates).
- [ ] Create reservation and verify deduction starts from oldest-expiring valid batch.
- [ ] Ensure expired batch is never deducted/dispensed.

## D. Reservation Workflow
- [ ] Pending -> Confirmed.
- [ ] Confirmed -> Ready for pickup.
- [ ] Ready for pickup -> Completed only when payment completed.
- [ ] Reject reservation with reason.
- [ ] Reject restores stock transactionally.
- [ ] Cancel restores stock transactionally.
- [ ] Expired reservation job restores stock.
- [ ] Search reservation by number.
- [ ] Search reservation by patient phone/name.
- [ ] Filter by status and date range.

## E. Payment Workflow
- [ ] Mark manual cash payment from reservations page.
- [ ] Verify payment status badge updates (cash pending/cash paid/paid online/failed).
- [ ] Verify reservation cannot complete when unpaid.
- [ ] Verify completion succeeds once paid.

## F. Prescription Workflow
- [ ] Pharmacy receives sent prescription.
- [ ] Accept prescription.
- [ ] Reject prescription with reason.
- [ ] Dispense accepted prescription.
- [ ] Verify inventory deduction on dispense.
- [ ] Verify expired prescription cannot be dispensed.

## G. Alerts
- [ ] Low stock alert appears for threshold breach.
- [ ] Expiring alert appears before threshold day.
- [ ] Acknowledge low-stock alert.
- [ ] Mark expiring item unavailable.
- [ ] Verify alert deduplication behavior (no duplicate daily spam).

## H. Reports and Analytics
- [ ] View analytics for 7/30/90 days.
- [ ] Export sales CSV.
- [ ] Export inventory CSV.
- [ ] Validate CSV rows and fields.

## I. Staff Management
- [ ] Invite staff with role `staff`.
- [ ] Invite staff with role `cashier`.
- [ ] Activate/deactivate staff.
- [ ] Remove staff account.
- [ ] Verify role permissions enforce inventory/payment boundaries.

## J. Security Tests
- [ ] Unverified pharmacy cannot access inventory/reservation/prescription/payment actions.
- [ ] Suspended pharmacy cannot access operational actions.
- [ ] Pharmacist cannot modify another pharmacy's inventory/reservations.
- [ ] Auth required for file access under `/uploads/:filename`.
- [ ] Confirm audit logs are generated for inventory/reservation/prescription/payment actions.

## K. Performance Smoke
- [ ] Seed ~500 inventory rows for one pharmacy.
- [ ] Open inventory page and confirm acceptable response/render time.
- [ ] Use search/filter/sort under 500 rows and confirm responsiveness.
