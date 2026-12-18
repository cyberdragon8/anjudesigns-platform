import { expect, test } from "@playwright/test";
import { people, signIn } from "./fixtures";

// Runs with AI_MOCK=1, so every answer is the same canned text with a link to the Search help article.

const shown = { visible: true } as const;
const question = { id: "q1", role: "user", parts: [{ type: "text", text: "Which projects are in the Selection stage?" }] };

test("ask ai: a starter question streams an answer with a link that closes the palette and opens it", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page, people.admin.email);
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toBeVisible();

  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Search" });
  await expect(palette).toBeVisible();
  const search = palette.getByRole("button", { name: "Search", exact: true });
  const askMode = palette.getByRole("button", { name: "Ask AI", exact: true });
  await expect(search).toHaveAttribute("aria-pressed", "true");

  // Tab switches to Ask AI and back again.
  await palette.getByRole("combobox").press("Tab");
  await expect(askMode).toHaveAttribute("aria-pressed", "true");
  const box = palette.getByRole("textbox", { name: "Ask AI a question" });
  await expect(box).toBeFocused();
  await box.press("Tab");
  await expect(search).toHaveAttribute("aria-pressed", "true");
  await askMode.click();
  await expect(askMode).toHaveAttribute("aria-pressed", "true");

  // With nothing asked yet, suggested questions for the page are offered.
  const starters = palette.getByRole("list", { name: "Suggested questions" });
  await expect(starters.getByRole("button")).toHaveCount(4);
  await starters.getByRole("button", { name: "Which projects are in the Selection stage?" }).click();

  const log = palette.getByRole("log", { name: "Ask AI conversation" });
  await expect(log).toContainText("Which projects are in the Selection stage?");
  await expect(log).toContainText("This is a sample answer, because AI is switched off here.");
  await expect(log).toContainText("Answers come from your studio's own projects");
  // Bold is shown as bold, not as asterisks.
  await expect(log.locator("strong", { hasText: "Which projects are in the Selection stage?" })).toBeVisible();
  await expect(log).not.toContainText("**");
  await expect(palette.getByRole("link", { name: "Open Search Help" })).toBeVisible();
  await expect(palette.getByRole("button", { name: "New Question" })).toBeVisible();
  await expect(palette).toContainText("AI can make mistakes");

  // A follow up keeps the conversation.
  await box.fill("How do I add a supplier?");
  await box.press("Enter");
  await expect(log.locator("strong", { hasText: "How do I add a supplier?" })).toBeVisible();
  await expect(log).toContainText("Which projects are in the Selection stage?");

  // New Question starts again.
  await palette.getByRole("button", { name: "New Question" }).click();
  await expect(log).toBeHidden();
  await expect(starters).toBeVisible();

  // A question typed in Search is offered to Ask AI first.
  await search.click();
  await palette.getByRole("combobox").fill("what is waiting on the client");
  const offer = palette.getByRole("option", { name: "Ask AI: what is waiting on the client" });
  await expect(offer).toBeVisible();
  await expect(offer).toHaveAttribute("aria-selected", "true");
  await palette.getByRole("combobox").press("Enter");
  await expect(askMode).toHaveAttribute("aria-pressed", "true");
  await expect(log.locator("strong", { hasText: "what is waiting on the client" })).toBeVisible();

  // The link in the answer closes the palette and opens the article.
  await log.getByRole("link", { name: "Search and Quick Actions" }).last().click();
  await page.waitForURL("**/help/search");
  await expect(palette).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 }).filter(shown)).toHaveText("Search and Quick Actions");

  // Closing ended the conversation, and the palette opens in Search again.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(palette.getByRole("button", { name: "Search", exact: true })).toHaveAttribute("aria-pressed", "true");
  await palette.getByRole("button", { name: "Ask AI", exact: true }).click();
  await expect(palette.getByRole("list", { name: "Suggested questions" })).toBeVisible();
});

test("ask ai: clients are refused and signed out people must sign in", async ({ page, request }) => {
  // The request fixture carries no session.
  const signedOut = await request.post("/api/ask", { data: { messages: [question] } });
  expect(signedOut.status()).toBe(401);

  await signIn(page, people.client.email);
  const refused = await page.request.post("/api/ask", { data: { messages: [question], pathname: "/portal" } });
  expect(refused.status()).toBe(403);
  expect(await refused.text()).not.toContain("sample answer");
});
