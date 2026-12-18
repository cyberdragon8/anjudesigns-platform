// The fixed list of product types every catalogue product is sorted into from its photo.
// Schemes search by type, so "bed" finds beds whatever the supplier called its category.
// Types that are not placeable (swatches, covers, spare parts) are never proposed for a room.

export const PRODUCT_TYPES = [
  // Living
  { key: "sofa", name: "Sofa", placeable: true },
  { key: "modular_sofa", name: "Modular Sofa", placeable: true },
  { key: "armchair", name: "Armchair", placeable: true },
  { key: "ottoman", name: "Ottoman", placeable: true },
  { key: "coffee_table", name: "Coffee Table", placeable: true },
  { key: "side_table", name: "Side Table", placeable: true },
  { key: "console_table", name: "Console Table", placeable: true },
  { key: "media_unit", name: "Media Unit", placeable: true },
  { key: "bookshelf", name: "Bookshelf", placeable: true },
  { key: "sideboard", name: "Sideboard", placeable: true },
  // Dining
  { key: "dining_table", name: "Dining Table", placeable: true },
  { key: "dining_chair", name: "Dining Chair", placeable: true },
  { key: "bar_stool", name: "Bar Stool", placeable: true },
  { key: "bench", name: "Bench", placeable: true },
  // Bedroom
  { key: "bed", name: "Bed", placeable: true },
  { key: "bedhead", name: "Bedhead", placeable: true },
  { key: "bedside_table", name: "Bedside Table", placeable: true },
  { key: "dresser", name: "Dresser", placeable: true },
  { key: "tallboy", name: "Tallboy", placeable: true },
  { key: "wardrobe", name: "Wardrobe", placeable: true },
  { key: "bedding", name: "Bedding", placeable: true },
  // Office
  { key: "desk", name: "Desk", placeable: true },
  { key: "office_chair", name: "Office Chair", placeable: true },
  // Lighting
  { key: "pendant_light", name: "Pendant Light", placeable: true },
  { key: "table_lamp", name: "Table Lamp", placeable: true },
  { key: "floor_lamp", name: "Floor Lamp", placeable: true },
  { key: "wall_light", name: "Wall Light", placeable: true },
  // Decor
  { key: "rug", name: "Rug", placeable: true },
  { key: "mirror", name: "Mirror", placeable: true },
  { key: "artwork", name: "Artwork", placeable: true },
  { key: "cushion", name: "Cushion", placeable: true },
  { key: "throw", name: "Throw", placeable: true },
  { key: "vase", name: "Vase", placeable: true },
  { key: "decor_object", name: "Decorative Object", placeable: true },
  { key: "planter", name: "Planter", placeable: true },
  { key: "curtain", name: "Curtain", placeable: true },
  // Outdoor
  { key: "outdoor_sofa", name: "Outdoor Sofa", placeable: true },
  { key: "outdoor_chair", name: "Outdoor Chair", placeable: true },
  { key: "outdoor_table", name: "Outdoor Table", placeable: true },
  { key: "outdoor_lounger", name: "Outdoor Lounger", placeable: true },
  { key: "outdoor_umbrella", name: "Outdoor Umbrella", placeable: true },
  // Finishes
  { key: "paint", name: "Paint", placeable: true },
  { key: "flooring", name: "Flooring", placeable: true },
  { key: "tile", name: "Tile", placeable: true },
  { key: "wallpaper", name: "Wallpaper", placeable: true },
  { key: "benchtop", name: "Benchtop", placeable: true },
  { key: "tapware", name: "Tapware", placeable: true },
  { key: "hardware", name: "Cabinet Hardware", placeable: true },
  // Never proposed
  { key: "swatch_or_sample", name: "Swatch or Sample", placeable: false },
  { key: "cover", name: "Furniture Cover", placeable: false },
  { key: "spare_part", name: "Spare Part or Accessory", placeable: false },
  { key: "set_or_bundle", name: "Set or Bundle", placeable: false },
  { key: "other", name: "Other", placeable: false },
] as const;

export type ProductTypeKey = (typeof PRODUCT_TYPES)[number]["key"];

const byKey = new Map<string, (typeof PRODUCT_TYPES)[number]>(PRODUCT_TYPES.map((t) => [t.key, t]));

export const isProductType = (key: string): key is ProductTypeKey => byKey.has(key);
export const productTypeName = (key: string | null) => (key ? (byKey.get(key)?.name ?? "Other") : "Not Yet Described");
export const isPlaceableType = (key: string) => byKey.get(key)?.placeable ?? false;
