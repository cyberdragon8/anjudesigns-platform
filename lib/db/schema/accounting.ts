import { boolean, date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./auth";
import { suppliers } from "./catalogue";
import { supplierRequests } from "./orders";
import { clients, projects } from "./projects";
import { roomSlots } from "./selection";
import { studios } from "./studio";

const studioId = () =>
  uuid("studio_id")
    .notNull()
    .references(() => studios.id, { onDelete: "cascade" });
const stamp = (name: string) => timestamp(name, { withTimezone: true });

// A studio's link to its Xero organisation. One per studio. Tokens are encrypted with CREDENTIALS_KEY.
export const xeroConnections = pgTable("xero_connections", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  // connected, or needs_reconnect when Xero has stopped accepting the saved sign in.
  status: text("status").notNull().default("connected"),
  // Xero's id for this app's link to the organisation, used to disconnect.
  connectionId: text("connection_id"),
  tenantId: text("tenant_id").notNull(),
  tenantName: text("tenant_name").notNull(),
  accessTokenEncrypted: text("access_token_encrypted").notNull(),
  refreshTokenEncrypted: text("refresh_token_encrypted").notNull(),
  accessExpiresAt: stamp("access_expires_at").notNull(),
  // How the studio's records map onto its Xero accounts. Empty until chosen on the settings screen.
  salesAccountCode: text("sales_account_code"),
  purchasesAccountCode: text("purchases_account_code"),
  salesTaxType: text("sales_tax_type"),
  purchasesTaxType: text("purchases_tax_type"),
  // The bank account supplier batch payments are made from.
  bankAccountId: text("bank_account_id"),
  // The account card payments are recorded against in Xero, usually a clearing account for the payment provider.
  cardAccountId: text("card_account_id"),
  // A Xero tracking category that gets one option per project, so reports can be split by project.
  trackingCategoryName: text("tracking_category_name"),
  brandingThemeId: text("branding_theme_id"),
  // Whether client invoices arrive in Xero already approved, or as drafts for the bookkeeper to approve.
  approveInvoices: boolean("approve_invoices").notNull().default(false),
  connectedBy: text("connected_by").references(() => users.id, { onDelete: "set null" }),
  connectedAt: stamp("connected_at").notNull().defaultNow(),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// How the studio runs its books: GST registration, how often it lodges a BAS, and the defaults for new
// invoices. One row per studio. Until a studio saves this, the defaults below apply.
export const studioFinanceSettings = pgTable("studio_finance_settings", {
  studioId: uuid("studio_id")
    .primaryKey()
    .references(() => studios.id, { onDelete: "cascade" }),
  // Registered studios charge and claim GST at 10%. Unregistered studios have no GST in their figures.
  gstRegistered: boolean("gst_registered").notNull().default(true),
  // quarterly or monthly.
  basPeriod: text("bas_period").notNull().default("quarterly"),
  // Days from the invoice date to the due date on new client invoices.
  paymentTermsDays: integer("payment_terms_days").notNull().default(14),
  // The deposit suggested on a new invoice, in basis points (5000 = 50%).
  depositPercentBps: integer("deposit_percent_bps").notNull().default(5000),
  // The month the financial year starts, 1 to 12. July in Australia.
  financialYearStartMonth: integer("financial_year_start_month").notNull().default(7),
  updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: stamp("updated_at").notNull().defaultNow(),
});

// Which Xero contact a client or supplier is.
export const xeroLinks = pgTable(
  "xero_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    kind: text("kind").notNull(), // client or supplier
    localId: uuid("local_id").notNull(),
    xeroId: text("xero_id").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("xero_links_local_idx").on(t.studioId, t.kind, t.localId)],
);

// An invoice to a client. Amounts include GST and never show trade cost.
export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // deposit, progress, final, time (extra design hours) or variation
    // draft: only here. in_xero: sent to Xero and waiting on payment. part_paid, paid, voided: as Xero reports.
    status: text("status").notNull().default("draft"),
    title: text("title").notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    totalCents: integer("total_cents").notNull(),
    amountPaidCents: integer("amount_paid_cents").notNull().default(0),
    xeroInvoiceId: text("xero_invoice_id"),
    xeroNumber: text("xero_number"),
    xeroStatus: text("xero_status"),
    // The page where the client can view and pay the invoice.
    onlineUrl: text("online_url"),
    syncedAt: stamp("synced_at"),
    syncError: text("sync_error"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("invoices_project_idx").on(t.projectId, t.createdAt), index("invoices_xero_idx").on(t.xeroInvoiceId)],
);

export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    slotId: uuid("slot_id").references(() => roomSlots.id, { onDelete: "set null" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    // For one, including GST. Negative on the line that takes off amounts already invoiced.
    unitCents: integer("unit_cents").notNull(),
    // True for a line that is not one of the project's selected items, such as extra design hours. These are
    // left out when working out how much of the selections has been invoiced.
    offSchedule: boolean("off_schedule").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("invoice_lines_idx").on(t.invoiceId)],
);

// A supplier's bill for an order. Amounts are what the studio pays, including GST.
export const bills = pgTable(
  "bills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    supplierId: uuid("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    // The purchase order this bill is for.
    requestId: uuid("request_id").references(() => supplierRequests.id, { onDelete: "set null" }),
    // draft: only here. in_xero: in Xero awaiting approval. approved: approved to pay. part_paid, paid, voided.
    status: text("status").notNull().default("draft"),
    // The number on the supplier's own invoice.
    supplierReference: text("supplier_reference").notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    totalCents: integer("total_cents").notNull(),
    amountPaidCents: integer("amount_paid_cents").notNull().default(0),
    xeroInvoiceId: text("xero_invoice_id"),
    xeroStatus: text("xero_status"),
    xeroBatchPaymentId: text("xero_batch_payment_id"),
    syncedAt: stamp("synced_at"),
    syncError: text("sync_error"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: stamp("created_at").notNull().defaultNow(),
    updatedAt: stamp("updated_at").notNull().defaultNow(),
  },
  (t) => [index("bills_project_idx").on(t.projectId, t.createdAt), index("bills_xero_idx").on(t.xeroInvoiceId), uniqueIndex("bills_request_idx").on(t.requestId)],
);

export const billLines = pgTable(
  "bill_lines",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    unitCents: integer("unit_cents").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("bill_lines_idx").on(t.billId)],
);

// Each payment Xero has recorded against an invoice or a bill.
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
    billId: uuid("bill_id").references(() => bills.id, { onDelete: "cascade" }),
    xeroPaymentId: text("xero_payment_id").notNull(),
    paidOn: date("paid_on").notNull(),
    amountCents: integer("amount_cents").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payments_xero_idx").on(t.studioId, t.xeroPaymentId)],
);

// What was sent to and read from Xero, and whether it worked. Shown on the accounting settings screen.
export const xeroSyncLog = pgTable(
  "xero_sync_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    studioId: studioId(),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ok: boolean("ok").notNull(),
    message: text("message").notNull(),
    createdAt: stamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("xero_sync_log_idx").on(t.studioId, t.createdAt)],
);
