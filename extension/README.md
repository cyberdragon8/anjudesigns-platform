# Studio Anju Web Clipper

A browser extension for Chrome and Edge (Manifest V3). On a product page, the toolbar button opens a panel showing what it found on the page: name, price, pictures, description, sizes and links to specification sheets. The designer checks it, picks the supplier and sends it to the Studio Anju catalogue, and optionally onto a project item as an option.

There is no build step. The extension is plain JavaScript modules and is loaded straight from this folder.

## Load It in a Browser

1. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
2. Turn on Developer Mode.
3. Choose Load Unpacked and pick this `extension` folder (or the unzipped download from Settings, Web Clipper).
4. Pin the Web Clipper, open it, and connect with your Studio Anju address and a token from Settings, Web Clipper. For local work the address is `http://localhost:3000`.

## Package It

From the repository root:

```
pnpm clipper:build
```

This checks the manifest and every script, copies the logos from `public/brand`, and writes `public/downloads/studio-anju-web-clipper.zip`, which the Settings page offers as a download. The zip is committed, and a unit test fails when it is out of date, so run the build after any change in this folder.

## How It Works

- `popup.html`, `popup.css`, `popup.js`: the panel.
- `lib/collect.js`: the one function that runs inside the page. It only reads, and only when the toolbar button is clicked (the `activeTab` permission). The extension has no access to any site until then.
- `lib/extract.js`: turns what was collected into a product. Pure functions, covered by `tests/clipper.test.ts` in the platform.
- `lib/api.js`: requests to the platform's `/api/clipper/*` routes with the personal token as a bearer token. No cookies are sent.
- `background.js`: the right click menu for highlighted text (Use as Finish, Lead Time, Dimensions, Material, Product Code). The text is kept per page for the browser session and filled in when the panel next opens.

## Permissions

- `activeTab` and `scripting`: read the open page when the button is clicked.
- `storage`: keep the studio address and token on this computer, and drafts for the session.
- `contextMenus`: the right click menu.

No host permissions are requested. The platform allows the extension's origin by CORS.
