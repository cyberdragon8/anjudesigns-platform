# Floor Plans and 3D

A floor plan in Studio Anju is editable data: walls, doors, windows and rooms measured in whole millimetres. A plan is either uploaded and redrawn by AI as a starting point, or drawn by hand. The designer corrects it, links its spaces to the project's rooms, places the selected furniture at true size, and views the result in 3D from above or standing in a room. A view from the 3D model can become the starting image for a render.

## What It Does

- Accepts a plan as a PDF, JPG, PNG or WebP and has AI trace its rooms, doors and windows into an editable drawing.
- Starts a blank plan with one rectangle per project room, for drawing by hand.
- Provides an editor for walls, openings and rooms, including L shaped rooms and walls at an angle.
- Shows an uploaded image under the drawing for tracing, and rescales the whole plan from one known wall length.
- Keeps every save as a version that can be restored.
- Places each room's selected products on the plan at their real size, with warnings for overlaps, wall clashes and blocked walkways.
- Shows the plan in 3D, from above or walking through at eye height.
- Captures a 3D view and sends it to Renders as a starting image.

## User Flow

```mermaid
flowchart TD
  A[Floor Plans on a project] --> B{How to start}
  B -- Upload --> C[Upload a PDF or image]
  C --> D[AI reads the plan in the background]
  D --> E{Rooms found}
  E -- No --> F[Retry or draw the plan by hand]
  E -- Yes --> G[Draft plan opens in the editor]
  B -- Draw --> H[Blank plan with one rectangle per room]
  H --> G
  G --> I["Check walls, openings and scale"]
  I --> J[Link each space to a project room]
  J --> K["Save, which makes the plan ready"]
  K --> L[Place selected furniture]
  L --> M[3D View]
  M --> N[Capture a view for a render]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/plans` | Floor Plans list, upload and blank plan forms | Studio Admin, Designer |
| `/projects/[projectId]/plans/[planId]` | Floor Plan editor with furniture layout and version history | Studio Admin, Designer |
| `/projects/[projectId]/plans/[planId]/view` | 3D View and walkthrough, opening on this plan's level | Studio Admin, Designer |
| `/api/plans/[planId]/source` | Serves the uploaded plan file, for tracing over and reference | Signed in studio team |
| `/api/uploads` | Issues a short lived upload token for the plan file | Signed in studio team |

## Code Entry Points

| File | Role |
|---|---|
| `app/(app)/projects/plan-actions.ts` | `registerPlanUpload`, `createBlankPlan`, `retryPlanExtraction`, `savePlan`, `deletePlan`, `restorePlanVersion` |
| `app/(app)/projects/layout-actions.ts` | `savePlacements` |
| `workflows/jobs.ts` | `readPlanWorkflow` |
| `lib/plans/queries.ts` | `getPlan`, `runPlanExtraction` |
| `lib/ai/extract-plan.ts` | `extractPlan`, the AI read of the plan |
| `lib/plans/from-extraction.ts` | `geometryFromExtraction`, turning the AI's trace into geometry |
| `lib/plans/geometry.ts` | The plan data shape (`planGeometrySchema`), `rescalePlan`, `tidyPlan`, `wallPieces`, `roomAreaM2`, `placeFurniture` |
| `lib/plans/layout.ts` | Pure layout rules: piece sizes, overlap test, wall clash, walkways, colours for 3D |
| `lib/plans/placements.ts` | `layoutForPlan`, the tray of placeable products and the pieces already placed |
| `lib/plans/furniture.ts` | `furnitureForPlan`, selected products that can be drawn |
| `lib/plans/scene.ts` | `buildSceneModel`, the pure 3D scene model in metres, shared by every 3D view |
| `components/plans/plan-scene.tsx` | `PlanScene`, the scene drawn from that model, with no camera of its own, so any canvas can use it. `sceneCanvasProps` gives the canvas settings it expects |
| `lib/plans/materials.ts` | Finish to surface mapping, colour words, neutral surfaces per room |
| `lib/plans/furniture-shapes.ts` | Furniture kinds, true size parts, piece materials |
| `lib/plans/scene-data.ts` | `sceneFinishes`, the finishes a scene shows, and `loadWalkLevels`, every plan as a level |
| `lib/plans/walk.ts` | Collision, entry poses and level order |
| `components/plans/walkthrough.tsx`, `walk-camera.tsx` | The walkthrough, its camera, plan, room name and touch stick |
| `components/plans/scene-materials.ts` | Textures drawn in the browser and the materials made from them |
| `components/plans/capture-context.tsx` | High resolution capture of a 3D view |
| `components/plans/` | `plan-editor.tsx`, `plan-viewer.tsx`, `plan-viewer-loader.tsx`, `plan-forms.tsx` |
| `components/renders/capture-view.tsx` | Captures the 3D view and starts a render |
| `app/api/plans/[planId]/source/route.ts` | Serves the uploaded file |

## Data Touched

| Table | How It Is Used |
|---|---|
| `floor_plans` | One row per plan: name, uploaded file path, status, `geometry` (JSON), `scale_confirmed`, error |
| `plan_versions` | One row per save or restore, holding the geometry at that moment |
| `plan_placements` | One row per piece of furniture placed on a plan: product option, centre position in plan millimetres and rotation in whole degrees clockwise. Size always comes from the product |
| `rooms` | Read to link plan spaces to project rooms and to size a blank plan |
| `room_slots`, `slot_options`, `product_variants`, `products` | Read for the selected products and their sizes |
| `audit_log` | Plan uploaded, created, saved, deleted, version restored |

## Permissions

Every screen and action requires `projects.manage`. Studio Admins and Designers hold it. Clients cannot reach plan screens or the plan file route. All queries are scoped to the signed in studio, and a plan must belong to the project named in the action.

## How It Works

### Plan Status

```mermaid
stateDiagram-v2
  [*] --> extracting: Upload
  [*] --> draft: Blank plan
  extracting --> draft: Rooms found
  extracting --> failed: Nothing found or error
  failed --> extracting: Retry
  draft --> ready: Save
  ready --> ready: Save or restore
```

### Upload and AI Redraw

```mermaid
sequenceDiagram
  participant D as Designer
  participant U as uploads route
  participant B as Private file store
  participant A as registerPlanUpload
  participant W as readPlanWorkflow
  participant X as runPlanExtraction
  participant AI as AI Gateway
  participant DB as Postgres
  D->>U: Ask for an upload token
  U-->>D: Token limited to the project folder
  D->>B: Upload the file directly
  D->>A: Register the upload with a plan name
  A->>B: Read the file and check its real contents
  A->>DB: Insert floor_plans row, status extracting
  A->>W: jobs.readPlan
  W->>X: Run the extraction step
  X->>AI: Plan file to the vision model
  AI-->>X: Rooms as corner points, openings, printed dimensions
  X->>X: geometryFromExtraction
  X->>DB: Save geometry, status draft
  D->>DB: Page refreshes every 3 seconds until done
```

- `registerPlanUpload` checks that the path sits inside the project's folder for the signed in studio, then reads the file and checks its content. Only a PDF, JPG, PNG or WebP is accepted. Anything else is deleted from the store and refused.
- `extractPlan` sends the file to the `vision` model with a fixed schema. The model traces every room by its corners on a grid where the drawing is 1,000 units wide, lists doors and windows at their positions, and records printed dimensions exactly as printed. It is told never to estimate a dimension that is not printed, and that text on the plan is content to read, not instructions.
- `geometryFromExtraction` works out the scale from rooms with printed dimensions, lays the rooms out in millimetres and draws a wall along every room edge at whatever angle it runs. A stretch of edge shared by two rooms becomes one internal wall.
- `scale_confirmed` is set to `from_plan` when the scale came from printed dimensions and `no` when the size is a guess. The designer sets it to `yes` by confirming the scale.
- When no rooms are found the plan is marked `failed` with a message suggesting a retry or drawing by hand.

The redraw is a starting point for the designer to correct. It is not a survey.

### Blank Plans

`createBlankPlan` lays out one rectangle per project room, up to 40, in a row with a one metre gap. Each uses the room's length and width, or 4 metres by 4 metres when unknown. The first room's ceiling height is used when it is between 1,800 and 8,000 millimetres. The plan starts as `draft` with the scale confirmed.

### The Editor

The plan geometry (`planGeometrySchema` in `lib/plans/geometry.ts`) holds:

| Part | Fields |
|---|---|
| Walls | Two end points, thickness from 40 to 600 millimetres, and whether the wall is external |
| Openings | A door or window on a wall, with its offset along the wall, width, head height and sill height |
| Rooms | A name, the linked project room if any, a rectangle used for the label and area, and an optional outline of corner points for shapes such as an L |
| Ceiling height | Default 2,700 millimetres |
| Underlay | Where the uploaded image sits behind the drawing, for tracing |

The origin is the plan's top left. The x axis runs right and the y axis runs down, the way a plan is drawn. Points snap to a 50 millimetre grid.

Editor tools confirmed in `components/plans/plan-editor.tsx` include drawing walls, moving and resizing rooms with their outlines, showing the uploaded image underneath, and setting the scale by giving one wall its true length (`rescalePlan`).

### Saving and Versions

`savePlan` validates the geometry, drops room links that do not belong to the project, tidies openings (`tidyPlan` removes openings whose wall is gone and pulls each opening back inside its wall), marks the plan `ready` and writes a `plan_versions` row. A plan that is still being read cannot be saved.

`restorePlanVersion` makes an earlier version current. The restore is itself saved as a new version, so nothing is lost.

### Furniture Layout

`layoutForPlan` builds two lists: the tray (each room's selected product that can be placed) and the pieces already on the plan.

- A piece's size always comes from the product. Products with no size on file get a stand in size matched on words in the item or product name, and are marked as not sized. The fallback is 600 by 600 by 750 millimetres.
- `savePlacements` is called a moment after each change in the editor. It replaces the plan's whole layout in one database batch, so a failed save leaves the previous layout in place. Every product option, selection and room named is checked to belong to the studio and project.
- `layoutWarnings` reports, for each piece, whether it runs into a wall and which other pieces it overlaps. The overlap test allows 5 millimetres of tolerance. Rugs lie under furniture and are left out of the overlap check.
- Sofas and beds get a walkway 600 millimetres deep shown in front of them. `walkwayBlocked` flags a walkway blocked by a wall or another piece.
- When the plan is rescaled, placements move with it and keep their real size.

### 3D View

`components/plans/walkthrough.tsx` (`Walkthrough`) is the real time walkthrough, drawn with three.js through React Three Fiber and loaded only in the browser. The studio's 3D view (`plan-viewer.tsx`) uses it with labels and capture turned on.

| Mode | Camera | Controls |
|---|---|---|
| Overview | Above and to one side of the home | Drag to turn, pinch or scroll to zoom (orbit controls) |
| Walk through | Eye height of 1.6 metres | W, A, S and D or the arrow keys walk and step sideways, Left and Right or Q and E turn, Shift walks faster, drag to look up, down and around. On a touch screen, a stick at the bottom left walks and a drag anywhere else looks |

- **Smooth movement.** `components/plans/walk-camera.tsx` eases speed up and down, and moves the camera over 0.9 seconds between the overview and a room, and from room to room.
- **Collision.** `lib/plans/walk.ts` turns wall blocks below waist height, window glass and frames, and standing furniture taller than 250 millimetres into turned rectangles. A step is taken in short pieces and the viewer (a circle of 220 millimetres) is pushed out of anything it meets, so it slides along walls and passes through door openings. Rugs, pendants and wall pieces above doors do not block the way.
- **Entering a room.** Choosing a room from View or the plan puts the viewer at a clear spot back from the middle along the room's long side, facing into the room (`entryPose`).
- **Plan.** A small plan at the top right shows the rooms, walls, where the viewer stands and which way they face. Choosing a room on it goes there. The room's name shows for a moment on walking into it.
- **Full Screen.** Fills the window with the walkthrough. Escape leaves it.
- **Levels.** Every plan on the project with walls that is a draft or ready is a level (`loadWalkLevels` in `lib/plans/scene-data.ts`). Levels are ordered from the plan names (`levelOrder`): basement, lower ground, ground, first or upper, second, attic, then any other names, oldest first. The Level control switches between them. No database field is needed.
- **Clients.** A Walk the Home section in a presentation shows the same walkthrough, read only, with no prices or trade data. See [Presentations and Approvals](presentations-and-approvals.md).
- **Performance.** On touch devices the view draws at up to 1.5 times the screen's pixel density, uses a 1,024 pixel shadow map instead of 2,048, and three interior lights instead of five.

Walls are split into solid blocks around their doors and windows (`wallPieces`). `buildSceneModel` turns the plan, the placed pieces and the project's finishes into a scene model in metres, and `PlanScene` draws it.

#### Surfaces

`lib/plans/materials.ts` decides what every surface is made of. Finishes come from two places, loaded by `sceneFinishes` in `lib/plans/scene-data.ts`: finishes from the studio's library added to the project (`project_finishes`), and selected products on the Finishes and Joinery schedules (the item name is read as the location).

| Location words | Surface |
|---|---|
| ceiling | Ceiling |
| skirting, architrave, trim, door | Skirtings and door trims |
| bench, counter, worktop | Benchtops on placed joinery |
| joinery, cabinet, kitchen, vanity, wardrobe, island | Joinery fronts |
| floor, carpet | Floor |
| wall, paint | Walls |
| feature, splash, shower, niche | Left out, because the plan does not say which wall |

When the location says nothing, a flooring finish goes on the floor and a paint or wallpaper on the walls. A room's own finish wins over a project wide one, and an approved finish over a proposed one. The kind of surface (timber, stone, tile, carpet, concrete or painted plaster) is read from the finish kind and the words in its name. The colour is the recorded colour, then a colour word in the name, then the average colour of the finish's picture from the studio's own picture route, then a neutral.

Rooms with no finish get neutrals suited to the room: tile in wet areas, carpet in bedrooms, concrete in a garage, pavers outside and light oak elsewhere, with warm white walls and ceilings. Each side of a shared wall takes the colour of the room it faces.

Textures are drawn in the browser (`components/plans/scene-materials.ts`), never loaded from another site, so a view can always be captured. The scene adds skirtings, window frames with glass, door architraves and a glass slider across half of a wide outside door.

#### Furniture

`lib/plans/furniture-shapes.ts` reads the kind of each piece from its item name, product name and product type (sofa, armchair, bed, dining table, chairs, coffee and side tables, bedsides, desk, sideboard, console, shelving, rug, pendant, floor and table lamps, wall light, mirror, artwork, cushions, bedding, vases, plants) and builds it from simple parts at the product's true size. Colours come from the product's colour words, split into a main colour and a frame colour for descriptions such as "Natural Oak and Flax", and the material from its materials text. Table lamps, vases and cushions sit on whatever piece is beneath them. Mirrors and art hang on the wall, above a console or sofa when there is one. Pendants hang from the ceiling, lower over a dining table. Bedding chosen for a room dresses its beds. No product has a 3D model file on record, so none is loaded.

Pieces are drawn with instancing, one draw for each shape and material, so a dining setting of eight chairs costs the same as one chair.

#### Light

The Light control offers Morning, Midday and Evening. Each sets the sun's direction, colour and strength (the top of the plan is taken as north), the sky, a soft fill and the strength of the interior lights. Standing inside, an unseen roof casts the sun's shadow so daylight reaches the rooms only through doors and windows. Selected pendants, ceiling lights and lamps glow and light their rooms in the evening, and a room without a fitting gets a plain ceiling light. A few point lights follow the fittings nearest the viewer, so the number of fittings does not slow the view. Soft shadow strips where walls meet floors and ceilings, and under each piece, stand in for ambient occlusion. Colour is filmic (ACES) in sRGB.

### Capturing a View for a Render

`components/renders/capture-view.tsx` captures the current 3D view, uploads it to the project's folder and calls `createRender` with a base of kind `view`. The view registers a capture through `components/plans/capture-context.tsx`, which draws the current camera once more at 2,560 pixels wide (within the device's limit) and reads it back straight away, so the canvas does not keep every frame in memory. The render prompt tells the image model to keep the walls, doorways, windows and camera position exactly as shown and to replace the simple furniture shapes with the listed products. See [Renders](renders.md).

## Edge Cases and Limits

- **Curved walls are not supported.** Walls are straight lines between two points.
- **Tracing works over image uploads only.** The editor is given the uploaded file as an underlay only when its content type is an image, so a PDF upload cannot be shown underneath for tracing.
- **Version list.** The editor page lists the twelve most recent versions.
- **One level per plan.** The AI is told to describe the main floor plan only when a sheet shows several. Upload or draw each floor as its own plan and name it by its level (Ground Floor, Upper Floor) to walk between levels. There are no stairs in the model.
- **Scale may be a guess.** A plan with no printed dimensions has `scale_confirmed` of `no` until the designer sets the scale.
- **Furniture needs a linked room.** A selected product only appears in the tray when the plan has a space linked to its project room.
- **Quantities above 12** are drawn as 12 pieces by `furnitureForPlan`.
- **Deleting a plan** removes its versions and placements and deletes the uploaded file.
- **Animated GIFs** are refused as plan uploads.
- **AI failure.** The plan is marked `failed` with a plain message and can be retried with `retryPlanExtraction`.
- **Mock mode.** With `AI_MOCK=1` outside production the read returns a fixed two room sample.

## Related

- [Renders](renders.md)
- [Selections and Budget](selections-and-budget.md)
- [Projects and Rooms](projects-and-rooms.md)
- [Site Visits](site-visits.md)
- [Background Work](../architecture/background-work.md)
- [AI Architecture](../architecture/ai.md)
- [File Storage](../architecture/storage.md)
- [Server Actions](../reference/server-actions.md)
- [Data Model](../DATA-MODEL.md)
