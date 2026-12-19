import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { db } from "../lib/db";
import { pricingRules, supplierCredentials, suppliers } from "../lib/db/schema";
import { eq } from "drizzle-orm";
import { config } from "dotenv";
import { people, productCard, signIn } from "./fixtures";

config({ path: ".env.local" });

const shown = { visible: true } as const;
const form = (page: Page, name: string) => page.getByRole("form", { name }).filter(shown);
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter(shown);
// A row of the supplier's discount rules table, found by the brand or category it applies to.
const ruleRow = (page: Page, name: string) => page.getByRole("table", { name: "Trade discount rules" }).filter(shown).getByRole("row").filter({ has: page.getByRole("cell", { name, exact: true }) });

async function addSupplier(page: Page, name: string, discount: string) {
  await page.goto("/suppliers/new");
  const f = form(page, "Supplier details");
  await f.getByLabel("Supplier Name").fill(name);
  await f.getByLabel("Trade Discount (%)").fill(discount);
  await f.getByRole("button", { name: "Add Supplier" }).click();
  await page.waitForURL(/\/suppliers\/[0-9a-f-]{36}$/);
  return page.url();
}

test("suppliers: validation, discount rules, import settings and trade login", async ({ page }) => {
  await signIn(page, people.pm.email);
  await page.goto("/suppliers/new");
  const f = form(page, "Supplier details");
  await f.getByLabel("Trade Discount (%)").fill("140");
  await f.getByLabel("Website").fill("maker");
  await f.getByLabel("Email for Orders").fill("orders@");
  await f.getByLabel("Usual Lead Time (Days)").fill("-3");
  await f.getByRole("button", { name: "Add Supplier" }).click();
  await expect(text(page, "Enter the supplier's name")).toBeVisible();
  await expect(text(page, "Enter a percentage between 0 and 95")).toBeVisible();
  await expect(text(page, "Enter a full web link starting with https://")).toBeVisible();
  await expect(text(page, "Enter an email address like name@example.com")).toBeVisible();
  await expect(text(page, "Enter a number of days between 0 and 365")).toBeVisible();

  const url = await addSupplier(page, "Maker and Co", "10");
  const supplierId = url.split("/").pop()!;
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toHaveText("Maker and Co");
  await expect(text(page, "Everything else from this supplier")).toBeVisible();

  // Discount rules
  const rule = form(page, "Add a discount rule");
  await rule.getByRole("button", { name: "Add Rule" }).click();
  await expect(text(page, "Enter the brand or category this applies to")).toBeVisible();
  await rule.getByLabel("Applies To").selectOption("category");
  await rule.getByLabel("Brand or Category Name").fill("Lighting");
  await rule.getByLabel("Discount (%)").fill("25");
  await rule.getByRole("button", { name: "Add Rule" }).click();
  await expect(ruleRow(page, "Lighting")).toContainText("Category");
  await expect(ruleRow(page, "Lighting")).toContainText("$1,000 retail becomes $750 trade");
  await rule.getByLabel("Applies To").selectOption("brand");
  await rule.getByLabel("Brand or Category Name").fill("Coco");
  await rule.getByLabel("Discount (%)").fill("40");
  await rule.getByRole("button", { name: "Add Rule" }).click();
  await expect(ruleRow(page, "Coco")).toContainText("Brand");
  await expect(ruleRow(page, "Coco")).toContainText("40% off");

  // Import settings: bad and internal addresses are refused, and the proxy cannot be switched on until connected.
  const settings = form(page, "Import settings");
  await settings.getByLabel("Pages to Start From").fill("not a link");
  await settings.getByLabel("Most Products per Import").fill("0");
  await settings.getByRole("button", { name: "Save Import Settings" }).click();
  await expect(text(page, "Each line must be a full web link")).toBeVisible();
  await expect(text(page, "Enter a limit between 1 and 5,000")).toBeVisible();
  await settings.getByLabel("Most Products per Import").fill("200");
  await settings.getByLabel("Pages to Start From").fill("http://169.254.169.254/latest/");
  await settings.getByRole("button", { name: "Save Import Settings" }).click();
  await expect(text(page, "That address cannot be reached.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Import Products Now" }).filter(shown)).toBeDisabled();
  await settings.getByLabel("Pages to Start From").fill("https://example.com");
  await settings.getByLabel("Use the Proxy for This Supplier").check();
  await settings.getByRole("button", { name: "Save Import Settings" }).click();
  await expect(text(page, "The proxy is not connected yet. Contact support")).toBeVisible();
  await settings.getByLabel("Use the Proxy for This Supplier").uncheck();
  await settings.getByLabel("Check for Changes").selectOption("weekly");
  await settings.getByRole("button", { name: "Save Import Settings" }).click();
  await expect(text(page, "Import settings saved")).toBeVisible();
  await expect(page.getByRole("button", { name: "Import Products Now" }).filter(shown)).toBeEnabled();

  // Trade login: stored encrypted, never shown again. It sits folded away under Product Import.
  await page.getByText("Trade Portal Login", { exact: true }).filter(shown).click();
  const login = form(page, "Trade login");
  await login.getByRole("button", { name: "Save Trade Login" }).click();
  await expect(text(page, "Enter the username or email for the trade account")).toBeVisible();
  await login.getByLabel("Username or Email").fill("studio@example.com");
  await login.getByLabel("Password").fill("s3cret-Trade-Pass");
  await login.getByRole("button", { name: "Save Trade Login" }).click();
  await expect(text(page, /A login was saved on/)).toBeVisible();
  await expect(form(page, "Trade login").getByLabel("Password")).toHaveValue("");
  expect(await page.content()).not.toContain("s3cret-Trade-Pass");
  const [stored] = await db.select().from(supplierCredentials).where(eq(supplierCredentials.supplierId, supplierId));
  expect(stored.passwordEncrypted.startsWith("v1.")).toBe(true);
  expect(JSON.stringify(stored)).not.toContain("s3cret-Trade-Pass");
  expect(JSON.stringify(stored)).not.toContain("studio@example.com");
});

test("suppliers list: rows open inline with contact, pricing, catalogue and access", async ({ page }) => {
  await signIn(page, people.pm.email);
  const name = `Inline Row Supplier ${Date.now()}`;
  const supplierId = (await addSupplier(page, name, "20")).split("/").pop()!;
  const [supplier] = await db.select({ studioId: suppliers.studioId }).from(suppliers).where(eq(suppliers.id, supplierId));
  await db.update(suppliers).set({ phone: "07 3000 1234", contactName: "Robin Trade", freightNote: "Free over $500" }).where(eq(suppliers.id, supplierId));
  await db.insert(pricingRules).values({ studioId: supplier.studioId, supplierId, matchType: "brand", matchValue: "Coco", discountBps: 3500 });

  await page.goto("/suppliers");
  const list = page.getByRole("table", { name: "Suppliers" });
  const row = list.getByRole("row").filter({ hasText: name }).first();
  // Quiet words instead of coloured badges.
  await expect(list.locator("[data-slot=pill]")).toHaveCount(0);
  await expect(row).toContainText("Needs Order Email");
  await expect(row).toContainText("In Use");
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("[data-guide='suppliers.row']").first()).toBeVisible();

  // The actions menu and inline edits do not open the row.
  await row.getByRole("button", { name: `Actions for ${name}` }).click();
  const menu = page.getByRole("menu", { name: `Actions for ${name}` });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await row.getByRole("button", { name: `Edit Lead time for ${name}` }).click();
  await page.keyboard.press("Escape");
  await expect(row).toHaveAttribute("aria-expanded", "false");

  // Clicking the row opens its details below it, and the address remembers it.
  await row.getByText(name, { exact: true }).click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page).toHaveURL(new RegExp(`[?&]open=${supplierId}`));
  const detail = page.getByRole("region", { name: `${name} details` });
  await expect(detail).toBeVisible();
  await expect(detail).toHaveAttribute("data-guide", "suppliers.detail");
  for (const heading of ["Contact", "Pricing", "Catalogue", "Access"]) await expect(detail.getByRole("heading", { name: heading })).toBeVisible();
  await expect(detail).toContainText("Stock checks and orders have nowhere to go");
  await expect(detail).toContainText("Robin Trade");
  await expect(detail).toContainText("07 3000 1234");
  await expect(detail).toContainText("Free over $500");
  await expect(detail).toContainText("Coco");
  await expect(detail).toContainText("35% off");
  await expect(detail.getByRole("link", { name: /view in catalogue/ })).toHaveAttribute("href", `/catalogue?supplier=${supplierId}`);
  await expect(detail.getByRole("link", { name: "Open Full Page" })).toHaveAttribute("href", `/suppliers/${supplierId}`);
  await expect(detail.getByRole("button", { name: "Import Now" })).toBeDisabled();

  // Every value edits in place. The order email is set right there, and the row's health clears.
  await detail.getByRole("button", { name: `Edit Order email for ${name}` }).click();
  const emailField = detail.getByLabel(`Order email for ${name}`, { exact: true });
  await emailField.fill("orders@");
  await emailField.press("Enter");
  await expect(detail.getByText("Enter an email address like name@example.com")).toBeVisible();
  await emailField.fill("Orders@Inline.example.com");
  await emailField.press("Enter");
  await expect(detail.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  await detail.getByRole("button", { name: `Edit Contact person for ${name}` }).click();
  await detail.getByLabel(`Contact person for ${name}`, { exact: true }).fill("Sam Trade");
  await detail.getByLabel(`Contact person for ${name}`, { exact: true }).press("Enter");
  await expect(detail).toContainText("Sam Trade");
  await detail.getByRole("button", { name: `Edit Freight for ${name}` }).click();
  await detail.getByLabel(`Freight for ${name}`, { exact: true }).fill("Changed freight");
  await detail.getByLabel(`Freight for ${name}`, { exact: true }).press("Escape");
  await expect(detail).toContainText("Free over $500");
  await detail.getByRole("button", { name: "Manage Rules" }).click();
  await expect(page.getByRole("dialog", { name: "Trade Discount Rules" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Trade Discount Rules" })).toBeHidden();
  await expect(detail).toContainText("orders@inline.example.com");
  await expect(row).toContainText("Ready");
  await expect(row).not.toContainText("Needs Order Email");

  // A refresh keeps it open; Enter on the focused row closes it. Only one is open at a time.
  await page.reload();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(detail).toBeVisible();
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(page).not.toHaveURL(/open=/);
  await page.keyboard.press(" ");
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(list.locator("tr[aria-expanded=true]")).toHaveCount(1);

  // Pause from the panel shows quietly on the row.
  await detail.getByRole("button", { name: "Pause Supplier" }).click();
  await expect(text(page, `${name} is paused`)).toBeVisible();
  await expect(row).toContainText("Paused");
  await detail.getByRole("button", { name: "Resume Supplier" }).click();
  await expect(row).toContainText("In Use");
});

test("catalogue: manual products, trade cost precedence, price list import and isolation", async ({ page }) => {
  await signIn(page, people.pm.email);
  const supplierUrl = await addSupplier(page, "Pricing Supplier", "10");
  const supplierId = supplierUrl.split("/").pop()!;
  const rule = form(page, "Add a discount rule");
  for (const [type, value, discount] of [["category", "Lighting", "25"], ["brand", "Coco", "40"]] as const) {
    await rule.getByLabel("Applies To").selectOption(type);
    await rule.getByLabel("Brand or Category Name").fill(value);
    await rule.getByLabel("Discount (%)").fill(discount);
    await rule.getByRole("button", { name: "Add Rule" }).click();
    await expect(ruleRow(page, value)).toContainText(type === "brand" ? "Brand" : "Category");
  }

  // Add a product by hand, with validation.
  await page.goto(`/catalogue/new?supplier=${supplierId}`);
  const product = form(page, "Product details");
  await product.getByLabel("Retail Price (AUD)").fill("two grand");
  await product.getByLabel("Width (mm)").fill("2.2");
  await product.getByRole("button", { name: "Add Product" }).click();
  await expect(text(page, "Enter the product name")).toBeVisible();
  await expect(text(page, "Enter an amount like 45000 or 45,000.50")).toBeVisible();
  await expect(text(page, "Enter millimetres between 1 and 20,000")).toBeVisible();
  await product.getByLabel("Product Name").fill("Brass Pendant");
  await product.getByLabel("Category").fill("lighting");
  await product.getByLabel("Retail Price (AUD)").fill("2000");
  await product.getByLabel("Width (mm)").fill("450");
  await product.getByRole("button", { name: "Add Product" }).click();
  await page.waitForURL(/\/catalogue\/[0-9a-f-]{36}$/);

  // Category rule: 25% off $2,000.
  const figure = (label: string) => page.locator("dl > div", { hasText: label }).locator("dd").filter(shown);
  await expect(figure("Costs You")).toHaveText("$1,500");
  await expect(figure("Margin at Retail")).toHaveText("$500 (25%)");
  await expect(text(page, "Cost based on: Category discount rule, 25% off retail")).toBeVisible();

  // Brand rule beats category rule: 40% off.
  const details = form(page, "Product details");
  await details.getByLabel("Brand").fill("Coco");
  await details.getByRole("button", { name: "Save Product" }).click();
  await expect(text(page, "Product saved")).toBeVisible();
  await expect(figure("Costs You")).toHaveText("$1,200");
  await expect(text(page, "Cost based on: Brand discount rule, 40% off retail")).toBeVisible();

  // A trade price entered by hand beats every rule, and is recorded in price history.
  const prices = form(page, "Prices for Standard");
  await prices.getByLabel("Trade Price (AUD)").fill("abc");
  await prices.getByRole("button", { name: "Save Prices" }).click();
  await expect(text(page, "Enter an amount like 45000 or 45,000.50")).toBeVisible();
  await prices.getByLabel("Trade Price (AUD)").fill("999.90");
  await prices.getByRole("button", { name: "Save Prices" }).click();
  await expect(text(page, "Prices saved")).toBeVisible();
  await expect(figure("Costs You")).toHaveText("$999.90");
  await expect(text(page, /Cost based on: Supplier trade price/)).toBeVisible();
  await expect(page.getByRole("row").filter(shown)).toHaveCount(3);

  // Adding the same product again is refused rather than duplicated.
  await page.goto(`/catalogue/new?supplier=${supplierId}`);
  await form(page, "Product details").getByLabel("Product Name").fill("Brass Pendant");
  await form(page, "Product details").getByRole("button", { name: "Add Product" }).click();
  await expect(text(page, "This supplier already has a product with that name or code")).toBeVisible();

  // Price list import: checked first, saved only on confirm, and safe to run twice.
  const csv = `name,sku,variant,brand,category,retail_price,trade_price,width_mm\nLinen Sofa,LS-3,3 Seater,Maker,Sofas,"3,499.00",,2200\nLinen Sofa,LS-2,2 Seater,Maker,Sofas,2899,1700,\n,,,,,100,,\nOak Table,OT-1,,,Tables,cheap,,\n`;
  await page.goto(`/catalogue/import?supplier=${supplierId}`);
  await page.getByRole("button", { name: "Check This File" }).filter(shown).click();
  await expect(text(page, "Choose a CSV file")).toBeVisible();
  await page.getByLabel("Price List File").filter(shown).setInputFiles({ name: "prices.xlsx", mimeType: "application/vnd.ms-excel", buffer: Buffer.from("x") });
  await expect(text(page, "Choose a file that ends in .csv")).toBeVisible();
  await page.getByLabel("Price List File").filter(shown).setInputFiles({ name: "prices.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check This File" }).filter(shown).click();
  await expect(text(page, "2 products with 3 options, from 4 rows. Nothing has been saved yet.")).toBeVisible();
  await expect(text(page, "Missing product name. Row skipped.")).toBeVisible();
  await expect(text(page, /"cheap" is not a valid retail price/)).toBeVisible();
  await page.goto(`/catalogue?supplier=${supplierId}`);
  await expect(page.getByRole("status").filter(shown).first()).toHaveText("1 product");

  await page.goto(`/catalogue/import?supplier=${supplierId}`);
  await page.getByLabel("Price List File").filter(shown).setInputFiles({ name: "prices.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Check This File" }).filter(shown).click();
  await page.getByRole("button", { name: "Import 2 Products" }).filter(shown).click();
  await page.waitForURL(/\/catalogue\?supplier=/);
  await expect(page.getByRole("status").filter(shown).first()).toHaveText("3 products");
  // Supplier discount of 10% on the sofa's lowest price, where no trade price or rule applies to the cheapest option.
  await expect(productCard(page, "Linen Sofa")).toContainText("From $2,899 retail");

  await page.goto(`/catalogue/import?supplier=${supplierId}`);
  await page.getByLabel("Price List File").filter(shown).setInputFiles({ name: "prices.csv", mimeType: "text/csv", buffer: Buffer.from(csv.replace("2899", "2999")) });
  await page.getByRole("button", { name: "Check This File" }).filter(shown).click();
  await page.getByRole("button", { name: "Import 2 Products" }).filter(shown).click();
  await page.waitForURL(/\/catalogue\?supplier=/);
  await expect(page.getByRole("status").filter(shown).first()).toHaveText("3 products");

  // Search and filters.
  const search = page.getByRole("search", { name: "Filter products" }).filter(shown);
  await search.getByLabel("Search", { exact: true }).fill("LS-2");
  // Enter with no suggestion highlighted searches straight away. Suggestions may cover the Search button on a phone.
  await search.getByLabel("Search", { exact: true }).press("Enter");
  await expect(page.getByRole("status").filter(shown).first()).toHaveText("1 product");
  await productCard(page, "Linen Sofa").click();
  await expect(text(page, "Seater, code LS-2")).toBeVisible();
  await expect(text(page, "$2,999").first()).toBeVisible();
  await expect(text(page, /Cost based on: Supplier discount, 10% off retail/)).toBeVisible();

  // Another studio's supplier cannot be opened or used.
  const [anjuStudioSupplier] = await db.insert(suppliers).values({ studioId: JSON.parse(readFileSync("/tmp/studioanju-e2e-state.json", "utf8")).otherStudioId, name: "Other Studio Supplier" }).returning();
  await page.goto(`/suppliers/${anjuStudioSupplier.id}`);
  await expect(text(page, "That page is not here.")).toBeVisible();
  await page.goto("/suppliers");
  await expect(text(page, "Other Studio Supplier")).toHaveCount(0);
});

test("clients cannot see suppliers or the catalogue", async ({ page }) => {
  await signIn(page, people.client.email);
  await expect(page.getByRole("link", { name: "Catalogue", exact: true }).filter(shown)).toHaveCount(0);
  for (const path of ["/catalogue", "/suppliers", "/catalogue/new", "/catalogue/import"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
});
