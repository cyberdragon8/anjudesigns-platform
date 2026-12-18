import { api, ApiError, clearSettings, loadSettings, saveSettings } from "./lib/api.js";
import { collectPage } from "./lib/collect.js";
import { applyNote, buildClipRequest, extractProduct, MAX_IMAGES, normaliseBaseUrl, NOTE_FIELDS, pageKey } from "./lib/extract.js";

// The Web Clipper's panel. It opens when the designer clicks the toolbar button on a product page, shows
// what it found on that page, and sends what the designer approves to Studio Anju. Nothing is read from a
// page, and nothing is sent, until the designer asks.

const DEFAULT_ADDRESS = "https://app.studioanju.com.au";
const app = document.getElementById("app");

// Builds an element. Text always goes in as text, never as markup, because it comes from other websites.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== "list" && key !== "form") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) if (child != null && child !== false) node.append(child);
  return node;
}

const show = (...nodes) => app.replaceChildren(...nodes.flat().filter(Boolean));
let nextId = 0;

function field(label, control, { hint, name } = {}) {
  const id = `f${nextId++}`;
  control.id = id;
  return el("div", { class: "field" }, el("label", { htmlFor: id }, label), control, hint ? el("p", { class: "hint" }, hint) : null, name ? el("p", { class: "error", hidden: true, "data-error": name, role: "alert" }) : null);
}

// ----- Connect -----

function connectView(message, previous = {}) {
  const address = el("input", { type: "url", value: previous.baseUrl ?? DEFAULT_ADDRESS, autocomplete: "off", spellcheck: false });
  const token = el("input", { type: "password", value: "", autocomplete: "off", spellcheck: false, placeholder: "sac_" });
  const error = el("p", { class: "alert", hidden: !message, role: "alert" }, message ?? "");
  const button = el("button", { class: "button", type: "submit" }, "Connect");

  const form = el(
    "form",
    {
      class: "card",
      "aria-label": "Connect to Studio Anju",
      onsubmit: async (event) => {
        event.preventDefault();
        const baseUrl = normaliseBaseUrl(address.value);
        const fail = (text) => {
          error.textContent = text;
          error.hidden = false;
        };
        if (!baseUrl) return fail("Enter your Studio Anju address, starting with https://");
        if (!/^sac_[A-Za-z0-9_-]{43}$/.test(token.value.trim())) return fail("That does not look like a Web Clipper token. Copy it again from Settings, Web Clipper.");
        button.disabled = true;
        button.textContent = "Connecting";
        try {
          const settings = { baseUrl, token: token.value.trim() };
          await api(settings, "/api/clipper/session");
          await saveSettings(settings);
          start();
        } catch (problem) {
          button.disabled = false;
          button.textContent = "Connect";
          fail(problem instanceof ApiError ? problem.message : "That did not work. Try again.");
        }
      },
    },
    field("Studio Anju Address", address),
    field("Web Clipper Token", token, { hint: "Create one in Studio Anju under Settings, Web Clipper. It is shown once." }),
    error,
    el("div", { class: "actions" }, button),
  );

  show(el("h1", {}, "Connect to Your Studio"), el("p", { class: "quiet" }, "The Web Clipper signs in with a personal token. The token can only clip products, and you can revoke it at any time."), form);
}

// ----- Reading the page -----

async function readPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return null;
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectPage });
    return result?.result ? { tabId: tab.id, raw: result.result } : null;
  } catch {
    // Browser pages, the extension store and PDF viewers cannot be read.
    return null;
  }
}

function messageView(title, text, ...actions) {
  show(el("h1", {}, title), el("p", { class: "quiet" }, text), actions.length ? el("div", { class: "actions" }, actions) : null);
}

const disconnectLink = () =>
  el(
    "button",
    {
      class: "link",
      type: "button",
      onclick: async () => {
        await clearSettings();
        connectView();
      },
    },
    "Disconnect",
  );

async function start() {
  const settings = await loadSettings();
  if (!settings) return connectView();
  messageView("Reading This Page", "Looking for the product on the page you have open.");

  const page = await readPage();
  if (!page || !/^https?:/.test(page.raw.url)) return messageView("This Page Cannot Be Clipped", "Open a product's page on a supplier's website, then click the Web Clipper again.", disconnectLink());

  const key = pageKey(page.raw.url);
  let session;
  try {
    session = await api(settings, `/api/clipper/session?url=${encodeURIComponent(key)}`);
  } catch (problem) {
    if (problem instanceof ApiError && (problem.status === 401 || problem.status === 403)) {
      await clearSettings();
      return connectView(problem.message, settings);
    }
    return messageView("Studio Anju Could Not Be Reached", problem instanceof ApiError ? problem.message : "Try again shortly.", el("button", { class: "button outline", type: "button", onclick: start }, "Try Again"), disconnectLink());
  }

  // A draft is kept for the page while the browser is open, so closing the panel loses nothing.
  const stores = await chrome.storage.session.get([`draft:${key}`, `notes:${key}`]);
  const found = extractProduct(page.raw);
  const saved = stores[`draft:${key}`];
  let draft = { trade: "", ...(saved?.draft ?? found), url: key };
  const notes = stores[`notes:${key}`] ?? {};
  for (const [id, value] of Object.entries(notes)) draft = applyNote(draft, id, value);
  if (Object.keys(notes).length) {
    await chrome.storage.session.remove(`notes:${key}`);
    await chrome.action.setBadgeText({ tabId: page.tabId, text: "" });
  }

  const choice = saved?.choice ?? {
    images: found.images.slice(0, Math.min(MAX_IMAGES, found.namedImages || Math.min(found.images.length, 1))),
    documents: found.documents.map((d) => d.url),
    supplierId: session.matchedSupplierId ?? "",
    newSupplierName: session.matchedSupplierId ? "" : session.suggestedSupplierName,
    destination: "catalogue",
    projectId: "",
    roomId: "",
    slotId: "",
  };
  formView({ settings, session, found, draft, choice, key, selection: page.raw.selection, restored: Boolean(saved) });
}

// ----- The form -----

function formView(state) {
  const { settings, session, found, key } = state;
  let { draft, choice } = state;
  const inputs = {};
  const persist = () => chrome.storage.session.set({ [`draft:${key}`]: { draft, choice } });

  const input = (name, props = {}) => {
    const control = el("input", { type: "text", value: draft[name] ?? "", autocomplete: "off", ...props });
    control.addEventListener("input", () => {
      draft = { ...draft, [name]: control.value };
      persist();
    });
    inputs[name] = control;
    return control;
  };
  const refill = () => {
    for (const [name, control] of Object.entries(inputs)) if (control.value !== (draft[name] ?? "")) control.value = draft[name] ?? "";
  };

  // Pictures. The first one ticked is the main picture.
  const pictureList = el("ul", { class: "pictures", "aria-label": "Pictures found on the page" });
  const pictureNote = el("p", { class: "hint" });
  const drawPictures = () => {
    pictureNote.textContent = choice.images.length ? `${choice.images.length} of up to ${MAX_IMAGES} ticked. The first one ticked is the main picture.` : "No pictures ticked. The product will be saved without one.";
    pictureList.replaceChildren(
      ...found.images.map((url, i) => {
        const on = choice.images.includes(url);
        const box = el("input", {
          type: "checkbox",
          checked: on,
          onchange: () => {
            if (box.checked && choice.images.length >= MAX_IMAGES) {
              box.checked = false;
              pictureNote.textContent = `Up to ${MAX_IMAGES} pictures can be kept. Untick one first.`;
              return;
            }
            choice = { ...choice, images: box.checked ? [...choice.images, url] : choice.images.filter((u) => u !== url) };
            persist();
            drawPictures();
          },
        });
        return el("li", {}, el("label", { class: `picture${on ? " on" : ""}` }, el("img", { src: url, alt: `Picture ${i + 1} from the page`, referrerPolicy: "no-referrer", loading: "lazy" }), el("span", { class: "check" }, box, choice.images[0] === url ? "Main Picture" : on ? "Keep" : "Leave Out")));
      }),
    );
  };
  drawPictures();

  // Highlighted text can be dropped into a field with one click.
  const selectionCard = state.selection
    ? el(
        "section",
        { class: "card", "aria-label": "Highlighted text" },
        el("h2", {}, "Highlighted on the Page"),
        el("p", { class: "quote" }, state.selection),
        el("p", { class: "quiet" }, "Use it as:"),
        el(
          "div",
          { class: "pills" },
          NOTE_FIELDS.map((f) =>
            el(
              "button",
              {
                class: "pill",
                type: "button",
                onclick: () => {
                  draft = applyNote(draft, f.id, state.selection);
                  refill();
                  description.value = draft.description;
                  persist();
                },
              },
              f.label,
            ),
          ),
        ),
      )
    : null;

  const description = el("textarea", { value: draft.description ?? "", rows: 4 });
  description.addEventListener("input", () => {
    draft = { ...draft, description: description.value };
    persist();
  });

  // Supplier: one from the studio's list, or a new one by name.
  const supplier = el("select", {}, el("option", { value: "" }, "Add a New Supplier"), session.suppliers.map((s) => el("option", { value: s.id }, s.name)));
  supplier.value = choice.supplierId;
  const newSupplier = el("input", { type: "text", value: choice.newSupplierName ?? "", autocomplete: "off", maxLength: 120 });
  const newSupplierField = field("New Supplier Name", newSupplier, { hint: "Saved with this website's address", name: "newSupplierName" });
  newSupplierField.hidden = Boolean(choice.supplierId);
  supplier.addEventListener("change", () => {
    choice = { ...choice, supplierId: supplier.value };
    newSupplierField.hidden = Boolean(supplier.value);
    persist();
  });
  newSupplier.addEventListener("input", () => {
    choice = { ...choice, newSupplierName: newSupplier.value };
    persist();
  });

  // Where to send it. A product always goes into the catalogue. It can go onto a project item as well.
  const toItem = el("input", { type: "checkbox", checked: choice.destination === "item" });
  const project = el("select", {}, el("option", { value: "" }, "Choose a Project"), session.projects.map((p) => el("option", { value: p.id }, p.name)));
  const room = el("select", {}, el("option", { value: "" }, "Choose a Room"));
  const item = el("select", {}, el("option", { value: "" }, "Choose an Item"));
  const itemNote = el("p", { class: "hint" });
  const itemFields = el("div", { class: "row", hidden: choice.destination !== "item" }, field("Project", project), field("Room", room), field("Item", item, { name: "slotId" }), itemNote);
  let rooms = [];

  const drawItems = () => {
    const current = rooms.find((r) => r.id === choice.roomId);
    item.replaceChildren(el("option", { value: "" }, "Choose an Item"), ...(current?.items ?? []).map((i) => el("option", { value: i.id }, i.name)));
    item.value = current?.items.some((i) => i.id === choice.slotId) ? choice.slotId : "";
    itemNote.textContent = current && !current.items.length ? "This room has no items yet. Add one on the project's schedule in Studio Anju first." : "";
  };
  const loadRooms = async () => {
    rooms = [];
    room.replaceChildren(el("option", { value: "" }, choice.projectId ? "Loading Rooms" : "Choose a Room"));
    drawItems();
    if (!choice.projectId) return;
    try {
      rooms = (await api(settings, `/api/clipper/projects/${choice.projectId}`)).rooms;
      room.replaceChildren(el("option", { value: "" }, rooms.length ? "Choose a Room" : "No Rooms Yet"), ...rooms.map((r) => el("option", { value: r.id }, r.name)));
      room.value = rooms.some((r) => r.id === choice.roomId) ? choice.roomId : "";
      drawItems();
    } catch (problem) {
      itemNote.textContent = problem instanceof ApiError ? problem.message : "The project's rooms could not be loaded.";
    }
  };
  project.value = session.projects.some((p) => p.id === choice.projectId) ? choice.projectId : "";
  toItem.addEventListener("change", () => {
    choice = { ...choice, destination: toItem.checked ? "item" : "catalogue" };
    itemFields.hidden = !toItem.checked;
    send.textContent = sendLabel();
    persist();
  });
  project.addEventListener("change", () => {
    choice = { ...choice, projectId: project.value, roomId: "", slotId: "" };
    persist();
    loadRooms();
  });
  room.addEventListener("change", () => {
    choice = { ...choice, roomId: room.value, slotId: "" };
    persist();
    drawItems();
  });
  item.addEventListener("change", () => {
    choice = { ...choice, slotId: item.value };
    persist();
  });
  if (choice.projectId) loadRooms();

  const files = found.documents.length
    ? el(
        "fieldset",
        {},
        el("legend", {}, "Specification Files to Attach"),
        el(
          "ul",
          { class: "files" },
          found.documents.map((d) => {
            const box = el("input", {
              type: "checkbox",
              checked: choice.documents.includes(d.url),
              onchange: () => {
                choice = { ...choice, documents: box.checked ? [...choice.documents, d.url] : choice.documents.filter((u) => u !== d.url) };
                persist();
              },
            });
            return el("li", {}, el("label", { class: "check" }, box, el("span", {}, d.name)));
          }),
        ),
      )
    : null;

  const sendLabel = () => (choice.destination === "item" ? "Send to the Catalogue and the Item" : "Send to the Catalogue");
  const send = el("button", { class: "button", type: "submit" }, sendLabel());
  const formError = el("p", { class: "alert", hidden: true, role: "alert" });

  const showErrors = (message, fieldErrors) => {
    formError.textContent = message;
    formError.hidden = false;
    for (const slot of form.querySelectorAll("[data-error]")) {
      const messages = fieldErrors?.[slot.dataset.error];
      slot.textContent = messages?.[0] ?? "";
      slot.hidden = !messages?.length;
    }
    const firstBad = [...form.querySelectorAll("[data-error]")].find((slot) => !slot.hidden);
    (firstBad ?? formError).scrollIntoView({ block: "center" });
  };

  const form = el(
    "form",
    {
      class: "row",
      noValidate: true,
      "aria-label": "Product to clip",
      onsubmit: async (event) => {
        event.preventDefault();
        formError.hidden = true;
        if (draft.name.trim().length < 2) return showErrors("Check the highlighted fields.", { name: ["Enter the product name"] });
        if (choice.destination === "item" && !choice.slotId) return showErrors("Check the highlighted fields.", { slotId: ["Choose the project, room and item to add it to"] });
        send.disabled = true;
        send.textContent = "Sending";
        try {
          const documents = found.documents.filter((d) => choice.documents.includes(d.url));
          const result = await api(settings, "/api/clipper/clip", { method: "POST", body: buildClipRequest(draft, { ...choice, documents }) });
          await chrome.storage.session.remove(`draft:${key}`);
          doneView(settings, result, draft.name);
        } catch (problem) {
          send.disabled = false;
          send.textContent = sendLabel();
          if (problem instanceof ApiError && problem.status === 401) {
            await clearSettings();
            return connectView(problem.message, settings);
          }
          showErrors(problem instanceof ApiError ? problem.message : "That did not send. Try again.", problem instanceof ApiError ? problem.fieldErrors : null);
        }
      },
    },
    el(
      "section",
      { class: "card" },
      el("fieldset", {}, el("legend", {}, "Pictures to Keep"), found.images.length ? [pictureList, pictureNote] : el("p", { class: "quiet" }, "No large pictures were found on this page.")),
      field("Product Name", input("name", { maxLength: 200 }), { name: "name" }),
      el("div", { class: "row two" }, field("Brand", input("brand", { maxLength: 120 }), { name: "brand" }), field("Product Code", input("sku", { maxLength: 80 }), { name: "sku" })),
      el(
        "div",
        { class: "row two" },
        field("Retail Price (AUD)", input("retail", { inputMode: "decimal" }), { name: "retail", hint: draft.foreignPrice ? `The page shows ${draft.foreignPrice}. Enter it in Australian dollars.` : null }),
        field("Trade Price (AUD)", input("trade", { inputMode: "decimal" }), { name: "trade", hint: "Leave empty to use the supplier's discount" }),
      ),
      el("div", { class: "row three" }, field("Width (mm)", input("widthMm", { inputMode: "numeric" }), { name: "widthMm" }), field("Depth (mm)", input("depthMm", { inputMode: "numeric" }), { name: "depthMm" }), field("Height (mm)", input("heightMm", { inputMode: "numeric" }), { name: "heightMm" })),
      el("div", { class: "row two" }, field("Materials", input("materials", { maxLength: 300 }), { name: "materials" }), field("Colour", input("colour", { maxLength: 120 }), { name: "colour" })),
      el("div", { class: "row two" }, field("Finish", input("finish", { maxLength: 200 }), { name: "finish" }), field("Lead Time", input("leadTime", { maxLength: 200 }), { name: "leadTime" })),
      field("Description", description, { name: "description" }),
      files,
    ),
    el("section", { class: "card" }, el("h2", {}, "Supplier"), field("Supplier", supplier, { hint: session.matchedSupplierId && choice.supplierId === session.matchedSupplierId ? "Matched from this website" : null, name: "supplierId" }), newSupplierField),
    el(
      "section",
      { class: "card" },
      el("h2", {}, "Send To"),
      el("label", { class: "check" }, el("input", { type: "checkbox", checked: true, disabled: true }), el("span", {}, "The Catalogue")),
      session.projects.length ? el("label", { class: "check" }, toItem, el("span", {}, "A Project Item, as an Option")) : el("p", { class: "quiet" }, "To send to a project item as well, add a project in Studio Anju first."),
      itemFields,
    ),
    formError,
    el("div", { class: "actions" }, send),
  );

  const reread = el(
    "button",
    {
      class: "link",
      type: "button",
      onclick: async () => {
        await chrome.storage.session.remove(`draft:${key}`);
        start();
      },
    },
    "Read the Page Again",
  );

  show(
    el("h1", {}, "Clip This Product"),
    el("p", { class: "quiet" }, state.restored ? "Your earlier changes for this page were kept." : `Found from: ${found.source.toLowerCase()}. Check each field before sending.`),
    session.existing ? el("p", { class: "notice" }, `This page is already in your catalogue as ${session.existing.name}. Sending will not change it, but it can still be added to a project item.`) : null,
    selectionCard,
    form,
    el("div", { class: "foot" }, el("p", { class: "quiet" }, `${session.user.name}, ${session.studio.name}`), el("div", { class: "actions" }, reread, disconnectLink())),
  );
}

function doneView(settings, result, name) {
  const where = result.addedToItem ? `the catalogue and ${result.itemName}` : "the catalogue";
  show(
    el("h1", {}, result.created ? "Sent to Studio Anju" : "Already in Your Catalogue"),
    el("p", { class: "quiet" }, result.created ? `${name} was added to ${where}. Its pictures and files are being copied into your library.` : result.addedToItem ? `${name} was already in the catalogue and was not changed. It was added to ${result.itemName}.` : `${name} was already in the catalogue and was not changed.`),
    el("div", { class: "actions" }, el("a", { class: "button", href: `${settings.baseUrl}${result.productPath}`, target: "_blank", rel: "noreferrer" }, "Open in Studio Anju"), el("button", { class: "link", type: "button", onclick: () => window.close() }, "Close")),
  );
}

start();
