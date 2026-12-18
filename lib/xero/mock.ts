import { XERO_API_URL, XERO_CONNECTIONS_URL, XERO_TOKEN_URL } from "./config";

// A pretend Xero, used when XERO_MOCK=1 outside production. It keeps what it is sent in memory and answers
// in Xero's shapes, so the whole flow can be run locally and in browser tests without a Xero account.

type Doc = Record<string, unknown> & { InvoiceID: string; Type: string; Status: string; Total: number; AmountPaid: number; Payments: Record<string, unknown>[] };
type State = { contacts: Record<string, unknown>[]; documents: Doc[]; trackingOptions: string[]; sequence: number; requests: { method: string; path: string; key: string | null }[] };

const state = ((globalThis as { __xeroMock?: State }).__xeroMock ??= { contacts: [], documents: [], trackingOptions: [], sequence: 0, requests: [] });
const id = (prefix: string) => `${prefix}-${String(++state.sequence).padStart(4, "0")}`;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const invalid = (message: string) => json({ Type: "ValidationException", Message: "A validation exception occurred", Elements: [{ ValidationErrors: [{ Message: message }] }] }, 400);

export const MOCK_TENANT = { id: "mock-connection", tenantId: "mock-tenant", tenantName: "Demo Company (AU)", tenantType: "ORGANISATION" };

// Marks an invoice or bill as paid, as if the money had arrived. Used by tests.
export function mockPay(xeroInvoiceId: string, amount?: number): boolean {
  const doc = state.documents.find((d) => d.InvoiceID === xeroInvoiceId);
  if (!doc) return false;
  const paying = amount ?? doc.Total - doc.AmountPaid;
  doc.AmountPaid = Math.round((doc.AmountPaid + paying) * 100) / 100;
  doc.Payments.push({ PaymentID: id("pay"), Date: `/Date(${Date.now()}+0000)/`, Amount: paying });
  doc.Status = doc.AmountPaid >= doc.Total ? "PAID" : "AUTHORISED";
  return true;
}
export const mockRequests = () => state.requests;

export async function mockXeroFetch(url: string, init: RequestInit): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (url === XERO_TOKEN_URL) return json({ access_token: `mock-access-${Date.now()}`, refresh_token: `mock-refresh-${Date.now()}`, expires_in: 1800 });
  if (url === XERO_CONNECTIONS_URL) return json([MOCK_TENANT]);
  if (url.startsWith(`${XERO_CONNECTIONS_URL}/`)) return new Response(null, { status: 204 });
  if (!url.startsWith(XERO_API_URL)) return json({ Message: "Unknown address" }, 404);

  const { pathname, searchParams } = new URL(url);
  const path = pathname.slice(new URL(XERO_API_URL).pathname.length);
  const headers = new Headers(init.headers);
  const key = headers.get("Idempotency-Key");
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  // A repeat of a request already carried out is not carried out again.
  const repeat = key ? state.requests.some((r) => r.key === key && r.method === method && r.path === path) : false;
  state.requests.push({ method, path, key });

  if (path === "/Organisation") return json({ Organisations: [{ Name: MOCK_TENANT.tenantName, BaseCurrency: "AUD" }] });
  if (path === "/Accounts")
    return json({
      Accounts: [
        { AccountID: "acc-200", Code: "200", Name: "Sales", Type: "REVENUE", Status: "ACTIVE" },
        { AccountID: "acc-260", Code: "260", Name: "Other Revenue", Type: "REVENUE", Status: "ACTIVE" },
        { AccountID: "acc-310", Code: "310", Name: "Cost of Goods Sold", Type: "DIRECTCOSTS", Status: "ACTIVE" },
        { AccountID: "acc-429", Code: "429", Name: "General Expenses", Type: "EXPENSE", Status: "ACTIVE" },
        { AccountID: "acc-090", Code: "090", Name: "Business Bank Account", Type: "BANK", Status: "ACTIVE" },
        { AccountID: "acc-615", Code: "615", Name: "Card Payments Clearing", Type: "CURRLIAB", Status: "ACTIVE", EnablePaymentsToAccount: true },
      ],
    });
  if (path === "/TaxRates")
    return json({
      TaxRates: [
        { Name: "GST on Income", TaxType: "OUTPUT", Status: "ACTIVE", CanApplyToRevenue: true, CanApplyToExpenses: false, EffectiveRate: 10 },
        { Name: "GST on Expenses", TaxType: "INPUT", Status: "ACTIVE", CanApplyToRevenue: false, CanApplyToExpenses: true, EffectiveRate: 10 },
        { Name: "GST Free Income", TaxType: "EXEMPTOUTPUT", Status: "ACTIVE", CanApplyToRevenue: true, CanApplyToExpenses: false, EffectiveRate: 0 },
      ],
    });
  if (path === "/TrackingCategories") return json({ TrackingCategories: [{ TrackingCategoryID: "track-1", Name: "Project", Status: "ACTIVE", Options: state.trackingOptions.map((Name) => ({ Name, Status: "ACTIVE" })) }] });
  if (path === "/TrackingCategories/track-1/Options") {
    const name = String(body.Name ?? (body.Options as { Name?: string }[] | undefined)?.[0]?.Name ?? "");
    if (name && !state.trackingOptions.includes(name)) state.trackingOptions.push(name);
    return json({ Options: [{ Name: name, Status: "ACTIVE" }] });
  }
  if (path === "/BrandingThemes") return json({ BrandingThemes: [{ BrandingThemeID: "theme-1", Name: "Standard" }] });

  if (path === "/Contacts") {
    if (method === "GET") {
      const wanted = /Name=="((?:[^"]|"")*)"/.exec(searchParams.get("where") ?? "")?.[1]?.replace(/""/g, '"');
      return json({ Contacts: state.contacts.filter((c) => !wanted || String(c.Name).toLowerCase() === wanted.toLowerCase()) });
    }
    const sent = (body.Contacts as Record<string, unknown>[] | undefined)?.[0] ?? {};
    if (!sent.Name) return invalid("Contact name cannot be empty");
    const contact = { ...sent, ContactID: id("contact") };
    state.contacts.push(contact);
    return json({ Contacts: [contact] });
  }

  const document = /^\/Invoices\/([^/]+)(\/OnlineInvoice)?$/.exec(path);
  if (document) {
    const doc = state.documents.find((d) => d.InvoiceID === document[1]);
    if (!doc) return json({ Message: "The resource you're looking for cannot be found" }, 404);
    if (document[2]) return json({ OnlineInvoices: [{ OnlineInvoiceUrl: `https://in.xero.com/mock/${doc.InvoiceID}` }] });
    return json({ Invoices: [doc] });
  }
  if (path === "/Invoices" && method !== "GET") {
    const sent = (body.Invoices as Record<string, unknown>[] | undefined)?.[0] ?? {};
    const lines = (sent.LineItems as { Quantity: number; UnitAmount: number; AccountCode?: string; TaxType?: string }[] | undefined) ?? [];
    if (!lines.length) return invalid("One or more line items must be specified");
    if (lines.some((l) => !l.AccountCode || !l.TaxType)) return invalid("Account code and tax type must be specified");
    const total = Math.round(lines.reduce((sum, l) => sum + l.Quantity * l.UnitAmount, 0) * 100) / 100;
    if (total < 0) return invalid("Invoice total must not be negative");
    const existing = state.documents.find((d) => d.InvoiceID === sent.InvoiceID) ?? (repeat ? state.documents.find((d) => d.__key === key) : undefined);
    if (existing) {
      if (!repeat) Object.assign(existing, sent, { Total: total });
      return json({ Invoices: [existing] });
    }
    const doc: Doc = {
      ...sent,
      InvoiceID: id("inv"),
      InvoiceNumber: sent.Type === "ACCREC" ? `INV-${String(state.documents.filter((d) => d.Type === "ACCREC").length + 1).padStart(4, "0")}` : (sent.InvoiceNumber ?? ""),
      Type: String(sent.Type),
      Status: String(sent.Status ?? "DRAFT"),
      Total: total,
      AmountPaid: 0,
      Payments: [],
      __key: key,
    };
    state.documents.push(doc);
    return json({ Invoices: [doc] });
  }
  if (path === "/BatchPayments" && method !== "GET") {
    const sent = (body.BatchPayments as Record<string, unknown>[] | undefined)?.[0] ?? {};
    const lines = (sent.Payments as { Invoice: { InvoiceID: string }; Amount: number }[] | undefined) ?? [];
    if (!(sent.Account as { AccountID?: string } | undefined)?.AccountID) return invalid("A bank account must be specified");
    for (const line of lines) {
      const doc = state.documents.find((d) => d.InvoiceID === line.Invoice.InvoiceID);
      if (!doc || doc.Status !== "AUTHORISED") return invalid("Payments can only be made against approved bills");
    }
    if (!repeat) for (const line of lines) mockPay(line.Invoice.InvoiceID, line.Amount);
    return json({ BatchPayments: [{ BatchPaymentID: id("batch"), ...sent }] });
  }
  if (path === "/Payments" && method !== "GET") {
    const sent = (body.Payments as { Invoice?: { InvoiceID?: string }; Account?: { AccountID?: string }; Amount?: number }[] | undefined)?.[0] ?? {};
    if (!sent.Account?.AccountID) return invalid("An account must be specified");
    const doc = state.documents.find((d) => d.InvoiceID === sent.Invoice?.InvoiceID);
    if (!doc || doc.Status !== "AUTHORISED") return invalid("Payments can only be made against approved invoices");
    const amount = Number(sent.Amount ?? 0);
    if (!(amount > 0) || Math.round((doc.AmountPaid + amount) * 100) > Math.round(doc.Total * 100)) return invalid("Payment amount exceeds the amount outstanding on this document");
    if (repeat) {
      const earlier = doc.Payments.find((p) => p.__key === key);
      return json({ Payments: [{ PaymentID: earlier?.PaymentID ?? "pay-repeat", Amount: amount }] });
    }
    mockPay(doc.InvoiceID, amount);
    const made = doc.Payments.at(-1)!;
    made.__key = key;
    return json({ Payments: [{ PaymentID: made.PaymentID, Amount: amount, Status: "AUTHORISED" }] });
  }
  return json({ Message: `The pretend Xero does not handle ${method} ${path}` }, 404);
}
