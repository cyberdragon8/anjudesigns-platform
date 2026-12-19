# Photo Tour

A photo tour is a photo quality 360 degree picture of each room of a project, made from the floor plan, the 3D model and the products chosen for each room. Clients click through it room to room, like a property virtual tour: drag (or move an iPad) to look around, tap a marker in a doorway to walk into the next room, with a small floor plan showing where they stand and which way they face. Every picture is indicative and carries the render caption.

## What It Does

- Captures a plain 360 degree view of each room from the 3D model, from a standing point (the middle of the room by default, or a point the designer drags on the plan).
- Turns each view into a photoreal 360 degree picture with an image model, keeping every wall, doorway, window and the camera exactly, and furnishing it with the room's real chosen products, finishes and style profile.
- Makes every room as one durable background job, one room per step, with retries, and records the prompt, model, product references and cost of each picture.
- Works out the doorway markers from the plan's doors (and open stretches between rooms) and the standing points. Nothing about the markers is stored.
- Marks a room Out of Date when its selections, finishes or style change, with one click to update it.
- Shows the tour to clients in a presentation section and on the client portal's home page, read only, with no prices, suppliers or trade data.

## User Flow

```mermaid
flowchart TD
  A[Photo Tour on a project] --> B{Tables present}
  B -- No --> C[Not switched on yet]
  B -- Yes --> D{A plan with walls and rooms}
  D -- No --> E[Draw the floor plan first]
  D -- Yes --> F[Rooms listed with status]
  F --> G[Create Tour for All Rooms]
  F --> H[Choose Standing Point]
  F --> I[Make Again With Notes]
  F --> J[Update Room when Out of Date]
  G --> K[Browser captures each room's view and uploads it]
  I --> K
  J --> K
  K --> L[photoTourWorkflow, one room per step]
  L --> M[Room Ready]
  M --> N[Preview Full Screen]
  M --> O[Add Photo Tour section to a presentation]
  O --> P[Client walks through it in the presentation and on the portal]
```

## Screens and Routes

| Route | Screen | Who |
|---|---|---|
| `/projects/[projectId]/tour` | Photo Tour: preview, rooms with status, create, standing points, start room | Studio Admin, Designer |
| `/projects/[projectId]/tour/preview` | The tour full height, as the client sees it | Studio Admin, Designer |
| `/api/tour/[tourRoomId]/image` | Serves a room's picture. With `?which=base` the plain captured view | Signed in studio team with `projects.manage` |
| `/api/present/[presentationId]/image?panorama=` | Serves a room's picture to someone allowed to see a presentation with a tour section | Presentation viewers |
| `/present/view/[presentationId]` | The presentation, with the tour as one screen | Clients and studio |
| `/portal` | "Walk Through Your Home" on the client's home page | Clients |

## Code Entry Points

| File | Role |
|---|---|
| `lib/tour/geometry.ts` | Pure: panorama direction formula, standing points, passages and doorway markers, centring the picture sent to the model, seam blending, pole settling and rolling |
| `lib/tour/view.ts` | Pure: `buildTourView`, what a viewer is given (rooms, pictures, markers, mini plan) |
| `lib/tour/status.ts` | Pure: room state (Not Started, Creating, Ready, Out of Date, Could Not Be Made) and the inputs fingerprint |
| `lib/tour/prompt.ts` | Pure: `buildPanoramaPrompt` |
| `lib/tour/image.ts` | `prepareBase` and `finishPanorama` (sharp) |
| `lib/ai/panorama.ts` | `generatePanoramaImage`, the call to the `panorama` model, returning the picture and the gateway's cost |
| `lib/tour/generate.ts` | `generatePanorama`, one room end to end |
| `lib/tour/queries.ts` | Tour and room queries, `roomInputs`, `loadTourWorkspace`, `loadTourView` |
| `lib/tour/ready.ts` | `photoTourReady`, the switch that hides the feature until the tables exist |
| `workflows/jobs.ts` | `photoTourWorkflow` and its steps |
| `app/(app)/projects/tour-actions.ts` | `startPanoramas`, `setStandingPoint`, `setStartRoom`, `choosePlan` |
| `components/tour/tour-scene.tsx` | The shared `PlanScene`, set up for capturing from inside |
| `components/tour/panorama-capture.tsx` | Cube camera to equirectangular capture |
| `components/tour/capture-stage.tsx` | The hidden 3D canvas on the Photo Tour page |
| `components/tour/tour-viewer.tsx` | The 360 degree viewer (plain three.js sphere and shader, no new dependency) |
| `components/tour/tour-mini-plan.tsx` | The small floor plan with the view wedge |
| `components/tour/tour-studio.tsx` | The studio's room list and standing point picker |

## Data Touched

| Table | How It Is Used |
|---|---|
| `photo_tours` | One per project: the plan it is built from and the room it opens in |
| `photo_tour_rooms` | One per plan space: standing point, the point the current picture was taken from (`shot_x`, `shot_y`), captured view and result paths, status, version, notes, prompt, model, references, `cost_usd`, `inputs_key`, error and times |
| `presentation_sections` | A section of kind `tour` shows the project's tour |
| `floor_plans`, `plan_placements` | Read for walls, openings, rooms and placed furniture |
| `room_slots`, `slot_options`, `products`, `style_profiles`, `project_finishes` | Read for what each room shows |
| `audit_log` | Tour created, plan changed, rooms started |

The tables are added by migration `0034_photo_tour`, which also adds `tour` to `section_kind`. Until that migration has run, `photoTourReady` returns false and the menu entry, page, presentation option and portal section are all hidden.

## How It Works

### Capture

The Photo Tour page loads a small hidden 3D canvas of the plan (`capture-stage.tsx`). For each room, `PanoramaCapture` places a cube camera at the standing point at 1.6 metres, renders the six faces, and unwraps them in one shader pass into a 2048 by 1024 equirectangular JPEG. The middle of the picture looks up the page and turning right is clockwise on the plan, the same formula the viewer uses (`directionFromYawPitch` and `uvFromDirection`). The browser uploads it to the project's folder, then `startPanoramas` checks the path and the file and starts the job.

The scene is the shared plan scene: `components/tour/tour-scene.tsx` builds `buildSceneModel(plan, placedPieces, sceneFinishes)` and draws `<PlanScene showCeiling timeOfDay="midday" />`, the same model, finishes, furniture shapes and daylight as the studio's 3D view, seen from inside with ceilings. Only furniture placed on the plan is drawn. The capture applies the same filmic tone curve and exposure the 3D view uses on screen, and the cube camera reaches 1 kilometre so the sky dome shows through windows.

### Making the Picture

```mermaid
sequenceDiagram
  participant W as photoTourWorkflow
  participant G as generatePanorama
  participant B as Private store
  participant AI as Image model
  W->>G: One step per room, three at a time
  G->>G: Standing point, placed pieces in the room, chooseCentreYaw
  G->>B: Read the captured view
  G->>G: prepareBase, roll so the chosen direction is in the middle
  G->>AI: View, then each product name and picture, finishes, style, notes
  AI-->>G: About 5800 by 2900 picture and its cost
  G->>G: finishPanorama, 4096 by 2048, blend the join, roll back, settle the poles
  G->>B: Store, then remove the earlier picture
```

Image models compose around the middle of a picture and are least careful at its edges. So before sending, the captured view is rolled sideways (`chooseCentreYaw`, `rollForYaw`):

- When furniture is placed in the room, the middle faces the placed pieces (weighted by footprint, rugs aside). Without this, the model recentred the furniture on the window; with it, it kept every block where it was placed.
- With nothing placed, the middle is chosen so the join at the edges falls as far as possible from any doorway or window, on plain wall.

After the model answers, the picture is resized to exactly 2:1, the join at its edges is blended across about 1 percent of the width (`blendSeam`), it is rolled back so the middle looks up the page again, and the top and bottom rows are settled to a single colour each (`settlePoles`), which removes pinching and swirls at the poles. The canonical left and right edges were in the middle of what the model drew, so they are continuous by construction.

### Model Choice

Trials were run on the demo studio's Ground Floor plan (living, dining, bedroom, entry and study), against the live AI Gateway model list in December 2026. Trial outputs are kept outside the repository.

| Model | Walls, doors, windows | Placed furniture | Quality | Output | Cost per room |
|---|---|---|---|---|---|
| `google/gemini-3-pro-image` | Kept every one | Followed once centred | Photoreal across 360 degrees | 5824 by 2880 at 4K | US$0.248 at 4K (US$0.134 at 2K) |
| `google/gemini-3.1-flash-image` | Added a window that is not on the plan | Rug became wall to wall | Good | 1456 by 720 | about US$0.07 |
| `openai/gpt-image-2` | Kept | Partly followed, added a second armchair | Softer, hazy windows | 2048 by 1024 | US$0.076 |
| `bytedance/seedream-5.5` | Kept | Added a second sofa and a platform | Good, but a visible watermark by default | 2048 by 1024 | US$0.084 |

`google/gemini-3-pro-image` is the `panorama` model in `lib/ai/models.ts`, asked for at its 4K size. It keeps the 2:1 shape of the view it is given, so no aspect setting is needed. The picture is stored at 4096 by 2048, which stays sharp on an iPad held in landscape and fits a phone's graphics memory with two pictures held during a transition.

A single equirectangular edit was reliable enough that the six cube face approach was not needed. Six separate face edits would cost six times as much and furnish each face independently, so a sofa could change between faces.

The prompt also lists a count of every piece ("one armchair, one sofa"), because every model tended to add a matching pair.

### Cost

Each room's cost, as reported by the gateway, is stored on its row in `cost_usd` and totalled on the Photo Tour page. In trials it was US$0.246 to US$0.248 per room, and each room took 43 to 59 seconds. Renders have no per studio spend limit, so the tour has none either.

### Doorway Markers

`passages` finds each door with a room on both sides (testing a point 250 millimetres beyond each face of the wall), and each stretch at least 600 millimetres long where two rectangular rooms meet with no wall between them. `hotspotsFor` places one marker per connected room in the tour, in the direction of the doorway from the room's standing point and 1.1 metres up, keeping the nearest passage when there are several. The viewer projects each marker onto the screen every frame.

Markers use the point each picture was actually taken from (`shot_x`, `shot_y`), so moving a standing point does not misplace them before the room is made again.

### Viewer

`tour-viewer.tsx` draws the picture on the inside of a sphere with a shader that uses the capture's direction formula, so the two cannot disagree. Two pictures are blended while moving between rooms, with the view briefly narrowing, after turning to face the doorway. Drag to look, pinch or scroll to zoom, arrow keys when focused, **Move to Look** on devices with motion sensors (asking permission on iOS), **Full Screen** (or filling the window where full screen is not offered), a room list and the mini plan. Neighbouring rooms' pictures are fetched in the background.

### Room State

| State | When |
|---|---|
| Not Started | No picture has been made |
| Creating | Being made, for less than 20 minutes |
| Ready | Made, and the fingerprint of its selections, quantities, finishes and style still matches |
| Out of Date | Made, but the fingerprint has changed |
| Could Not Be Made | Failed after retries, or stopped responding |

## Permissions

The studio screens, actions and studio image route require `projects.manage`. All queries filter on the signed in studio. Clients only reach the tour through a presentation they can see, whose image route serves a panorama only when the presentation has a tour section and the room belongs to the presentation's project.

## Edge Cases and Limits

- **Rooms not linked to a project room**, or with nothing chosen, are made finished but empty.
- **A room with no door** has no markers. Clients can still reach it from the room list or the mini plan.
- **Choosing another plan** removes the tour's rooms and pictures and starts again from that plan.
- **Only one tour per project.**
- **The model may still deviate.** Check each room before sharing.
- **What is sent to AI.** The captured view, product photos, names, materials, colours and sizes, the room name and size, the style profile, finishes and notes. No prices, trade costs, client names or addresses.
- **Mock mode.** With `AI_MOCK=1` outside production, the captured view is returned as the picture.

## Related

- [Floor Plans and 3D](floor-plans-and-3d.md)
- [Renders](renders.md)
- [Presentations and Approvals](presentations-and-approvals.md)
- [Client Portal](client-portal.md)
