# Glossary

Terms used in the studio, in the app and in the code. Where a term has a name in the code, it is shown.

## Studio and Design Terms

| Term | Meaning |
|---|---|
| Brief | What the client wants, in words. Held on the project with its scope and constraints |
| Scope | The work the studio will do |
| Constraints | Things that limit the design, such as "keep the existing floors" |
| Site visit | A visit to the client's home to photograph, measure and take notes |
| Inspiration | Images that show the look the client is after |
| Moodboard | A page of images arranged to show a look |
| Style profile | A short written summary of the agreed style: keywords, colours, materials and things to avoid. Products are matched against it |
| Scheme | One complete proposal for furnishing a room. The AI proposes three per room |
| Direction | The design idea behind a scheme, such as "warm coastal" |
| Piece | One item of furniture in a scheme (`scheme_pieces`) |
| FF&E | Furniture, fixtures and equipment. Everything that goes into a room that is not part of the building |
| FF&E schedule | The list of every item chosen for each room, with quantities and prices. In the app this is Selections, and its printed form is the Schedule PDF |
| Item, or slot | One thing a room needs, such as "Sofa" (`room_slots`) |
| Option | A product being considered for an item (`slot_options`). One option per item is selected |
| Fit score | How well a product suits the room's style, from 0 to 100 |
| Finish | A surface: paint, tile, flooring, fabric, stone, timber or wallpaper |
| Sample | A physical piece of a finish or fabric borrowed from a supplier |
| Floor plan | A drawing of the rooms from above, to scale |
| Render | A lifelike picture of how a room could look. Here they are made by AI from real products |
| Presentation | The set of screens a client is shown: notes, moodboard, renders and items with prices |
| Section | One screen of a presentation |
| Decision | A client's approval or decline of a section or an item |
| Proposal | A written document offering the studio's services for a project |
| Lead time | How long a supplier takes to deliver |
| Stage | Where a project is up to: Brief, Concept, Selection, Presentation, Approved, Ordering, Complete |

## Supplier and Catalogue Terms

| Term | Meaning |
|---|---|
| Supplier | A business the studio buys from |
| Trade supplier | A supplier that sells to design professionals at a discount |
| Catalogue | The studio's own list of products it can buy, built from supplier imports, price lists and manual entry |
| Product | Something a supplier sells (`products`) |
| Variant | A buyable form of a product, such as a size and colour (`product_variants`). Prices are held on variants |
| SKU | Stock keeping unit. The supplier's code for a variant |
| Retail price | The price the supplier publishes for the public, including GST |
| Trade price | The price the studio pays. Either a price the supplier gave, or retail less a trade discount |
| Trade discount | The percentage a supplier takes off retail for the studio. Set as a supplier default, with optional rules by brand or category |
| Trade cost | What an item costs the studio, worked out by `lib/pricing/trade.ts` |
| Trade portal | A supplier's website area that shows trade prices after signing in |
| Price list | A spreadsheet of products and prices from a supplier, imported as CSV |
| Import, or scrape | Reading a supplier's website into the catalogue |
| Discontinued | A product that an import no longer finds. It is kept, and marked |
| Look | What a product looks like, described by AI from its photo. Used to match products to a style |
| Placeable | A product type that can stand in a room, such as a sofa. Swatches, samples and spare parts are not |
| Availability check | An email asking a supplier whether items are in stock. It never shows prices |
| Purchase order, or PO | An order sent to a supplier, with a number and a PDF |

## Money Terms

| Term | Meaning |
|---|---|
| Client price, or sell price | What the client pays for an item. Set per project as retail, trade cost plus a markup, or retail less a discount. One item can carry its own price |
| Markup | A percentage added to trade cost to set the client price |
| Margin | Client price less trade cost, both with GST taken out. What the studio earns on an item |
| Target margin | The margin the studio aims for on a project, as a percentage |
| Budget | What the client will spend. Set for a project and, if wanted, for each room |
| Best mix | The selection that earns the most margin while staying inside every budget. Worked out by the optimiser in `lib/pricing/optimise.ts` |
| Cents | All money is stored as whole cents in integers, so there are no rounding errors |
| Basis points, or bps | Hundredths of a percent. 2500 basis points is 25 percent. Percentages are stored this way |
| GST | Goods and services tax. 10 percent in Australia |
| GST inclusive, GST exclusive | A price with GST included, or with it taken out. An inclusive price divided by 11 gives its GST |
| BAS | Business activity statement. The form an Australian business lodges with the tax office, monthly or quarterly, to report GST collected and paid |
| Financial year | In Australia, 1 July to 30 June |
| Deposit, progress and final invoice | The three kinds of client invoice. A deposit up front, progress invoices along the way, and a final invoice for the balance |
| Bill | An invoice from a supplier to the studio |
| Batch payment | Paying several supplier bills together from one bank account, recorded in Xero |
| Ageing | How long unpaid invoices and bills have been outstanding, grouped into bands |
| Profit and loss, or P&L | Income less costs. Shown per project |
| Payment terms | How many days after the invoice date payment is due |

## Platform Terms

| Term | Meaning |
|---|---|
| Studio | A design business using the platform. The tenant |
| Tenant | One customer of a system that serves several customers from the same software. Here, a studio |
| Membership | A person's place in a studio, with a role |
| Role | Studio Admin, Designer or Client |
| Permission | One thing a role may do, such as `projects.manage` |
| Client portal | What a client sees when they sign in: their home, messages, things to sign and invoices |
| One time link | A link that opens one presentation once, without an account |
| One time code | A six digit code emailed to sign in |
| Passkey | A sign in credential held by a device or password manager, unlocked by fingerprint, face or PIN |
| Inbox, or Needs You | A feed of things across the studio's projects waiting on someone in the studio |
| Ask AI | A question box in the command palette that answers from the studio's own records |
| Command palette | The search box that opens over any screen |
| Live presenting | A designer presenting while clients follow on their own devices |
| E-signature | Signing a document on screen, with evidence kept of who signed and when |
| Audit log | A record of who did what |

## Technical Terms

| Term | Meaning |
|---|---|
| App Router | The Next.js way of building pages from folders under `app/` |
| Server component | A React component that runs on the server and can read the database |
| Client component | A React component that runs in the browser and handles interaction |
| Server action | A server function the browser can call directly. How every write happens |
| Route group | A folder in brackets, such as `(app)`, that groups routes without changing the address |
| Proxy | `proxy.ts`. Code that runs before a page request. Earlier Next.js versions called it middleware |
| Cache Components | The Next.js 16 caching model. Nothing is cached unless marked with `"use cache"` |
| Suspense | A React feature that shows a fallback while part of a page is still loading |
| Workflow | A background job that survives restarts, made of steps that are retried |
| Cron | A job that runs on a schedule |
| Webhook | A request an outside service sends to the app when something happens |
| Idempotent | Safe to do twice. Doing it again changes nothing |
| Embedding, or vector | A list of numbers that stands for the meaning of some text. Similar meanings give vectors that are close together |
| Cosine distance | A measure of how far apart two vectors point. Small means similar |
| Blob store | File storage. Here a private Vercel Blob store |
| ORM | Object relational mapper. Drizzle, which turns TypeScript into SQL |
| Migration | A numbered SQL file that changes the database structure |
| Zod schema | A description of valid input, used to check forms in the browser and again on the server |
| OAuth | The standard way one service is given access to another, used to connect Xero |
| HMAC | A keyed hash used to prove a message came from who it claims |
| CSP | Content security policy. A header that tells the browser what a page may load |
| SSRF | Server side request forgery. Tricking a server into fetching an internal address. `safeFetch` prevents it |
| Mock mode | A switch that replaces an outside service with a pretend one for local work and tests |

## Related

- [Data Model](../DATA-MODEL.md)
- [Pricing Engine](../architecture/pricing-engine.md)
- [Features](../FEATURES.md)
