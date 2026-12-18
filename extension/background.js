import { NOTE_FIELDS, pageKey } from "./lib/extract.js";

// Adds "Use as Finish", "Use as Lead Time" and the rest to the right click menu for highlighted text. The
// text is kept for that page only, for this browser session, and filled into the Web Clipper when it opens.

const ROOT = "studio-anju";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: ROOT, title: "Studio Anju Web Clipper", contexts: ["selection"] });
    for (const field of NOTE_FIELDS) chrome.contextMenus.create({ id: `${ROOT}:${field.id}`, parentId: ROOT, title: `Use as ${field.label}`, contexts: ["selection"] });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const fieldId = String(info.menuItemId).split(":")[1];
  const field = NOTE_FIELDS.find((f) => f.id === fieldId);
  const value = (info.selectionText ?? "").replace(/\s+/g, " ").trim();
  if (!field || !value || !info.pageUrl) return;
  const key = `notes:${pageKey(info.pageUrl)}`;
  const stored = (await chrome.storage.session.get(key))[key] ?? {};
  stored[field.id] = value.slice(0, field.max);
  await chrome.storage.session.set({ [key]: stored });
  if (tab?.id != null) {
    // A plain count on the toolbar button shows how many details are waiting for this page.
    await chrome.action.setBadgeBackgroundColor({ color: "#141311" });
    await chrome.action.setBadgeText({ tabId: tab.id, text: String(Object.keys(stored).length) });
  }
});
