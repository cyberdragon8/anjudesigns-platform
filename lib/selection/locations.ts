// One item used in several rooms. Pure functions.
// The item's quantity is always the total across every room, which is what orders, invoices and the project's
// budget read, so nothing is counted twice. Placements say how many of that total sit in rooms other than the
// item's own. What is left over is in its own room.

export type Placement = { roomId: string; quantity: number };
export type RoomQuantity = { roomId: string; quantity: number; home: boolean };

export const MAX_QUANTITY = 200;

const sum = (placements: Placement[]) => placements.reduce((n, p) => n + p.quantity, 0);

/** How many are in the item's own room: the total less what is placed elsewhere. Never below zero. */
export const homeQuantity = (total: number, placements: Placement[]): number => Math.max(0, total - sum(placements));

/** The quantity in every room the item is in, its own room first. */
export function quantitiesByRoom(homeRoomId: string, total: number, placements: Placement[]): RoomQuantity[] {
  return [{ roomId: homeRoomId, quantity: homeQuantity(total, placements), home: true }, ...placements.filter((p) => p.roomId !== homeRoomId && p.quantity > 0).map((p) => ({ roomId: p.roomId, quantity: p.quantity, home: false }))];
}

/** How many of an item count towards one room. Zero when the item is not in that room. */
export function quantityInRoom(roomId: string, homeRoomId: string, total: number, placements: Placement[]): number {
  if (roomId === homeRoomId) return homeQuantity(total, placements);
  return placements.find((p) => p.roomId === roomId)?.quantity ?? 0;
}

/**
 * Works out what to save from a quantity typed for each room. The item's own room may be zero when every one of
 * them sits elsewhere, but the total must be between 1 and 200.
 */
export function fromRoomQuantities(homeRoomId: string, entries: RoomQuantity[] | { roomId: string; quantity: number }[]): { ok: true; total: number; placements: Placement[] } | { ok: false; error: string } {
  const byRoom = new Map<string, number>();
  for (const entry of entries) {
    if (!Number.isInteger(entry.quantity) || entry.quantity < 0) return { ok: false, error: "Enter a whole number for each room" };
    byRoom.set(entry.roomId, (byRoom.get(entry.roomId) ?? 0) + entry.quantity);
  }
  const placements = [...byRoom].filter(([roomId, quantity]) => roomId !== homeRoomId && quantity > 0).map(([roomId, quantity]) => ({ roomId, quantity }));
  const total = (byRoom.get(homeRoomId) ?? 0) + sum(placements);
  if (total < 1) return { ok: false, error: "At least one is needed in a room" };
  if (total > MAX_QUANTITY) return { ok: false, error: `Keep the total at ${MAX_QUANTITY} or fewer` };
  return { ok: true, total, placements };
}

/** Changes the quantity in one room and leaves every other room as it was. The total moves by the difference. */
export function setRoomQuantity(homeRoomId: string, total: number, placements: Placement[], roomId: string, quantity: number) {
  const current = quantitiesByRoom(homeRoomId, total, placements);
  const known = current.some((q) => q.roomId === roomId);
  // Rooms keep their order, so the list does not shuffle as numbers are typed.
  return fromRoomQuantities(homeRoomId, known ? current.map((q) => (q.roomId === roomId ? { ...q, quantity } : q)) : [...current, { roomId, quantity }]);
}

/**
 * Keeps placements honest after the total is changed on its own: when the total drops below what is placed in other
 * rooms, placements are trimmed from the last room back until they fit.
 */
export function fitPlacements(total: number, placements: Placement[]): Placement[] {
  let spare = total;
  const out: Placement[] = [];
  for (const p of placements) {
    const take = Math.min(p.quantity, Math.max(0, spare));
    if (take > 0) out.push({ roomId: p.roomId, quantity: take });
    spare -= take;
  }
  return out;
}

/** Splits a line's money across its rooms by quantity. The shares always add up to the whole. */
export function shareByRoom(homeRoomId: string, total: number, placements: Placement[], unitCents: number): { roomId: string; cents: number }[] {
  return quantitiesByRoom(homeRoomId, total, placements).map((q) => ({ roomId: q.roomId, cents: q.quantity * unitCents }));
}
