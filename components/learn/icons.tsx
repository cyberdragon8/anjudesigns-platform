import { Building2, Camera, Check, ClipboardList, Compass, FilePenLine, FolderPlus, Handshake, ImageIcon, Landmark, Layers, Package, Presentation, Receipt, Sofa, Truck, type LucideIcon, type LucideProps } from "lucide-react";
import { createElement } from "react";

/** Line icons for Learn modules and journey stages, named in content/learn/modules.ts. */
export const learnIcons: Record<string, LucideIcon> = {
  compass: Compass,
  handshake: Handshake,
  "file-pen": FilePenLine,
  "folder-plus": FolderPlus,
  clipboard: ClipboardList,
  image: ImageIcon,
  sofa: Sofa,
  layers: Layers,
  camera: Camera,
  presentation: Presentation,
  check: Check,
  package: Package,
  truck: Truck,
  landmark: Landmark,
  receipt: Receipt,
  building: Building2,
};

export const learnIcon = (name: string): LucideIcon => learnIcons[name] ?? Compass;

/** A Learn icon by name, as an element. */
export function LearnIcon({ name, ...props }: { name: string } & LucideProps) {
  return createElement(learnIcon(name), props);
}
