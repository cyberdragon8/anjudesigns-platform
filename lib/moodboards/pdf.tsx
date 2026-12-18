import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { PdfBranding, PdfImage } from "@/lib/documents/pdf-kit";
import { BOARD_WIDTH, boardHeight, inkFor, textSize, type BoardDoc } from "./layout";

export type MoodboardPdfProps = {
  doc: BoardDoc;
  title: string;
  projectName: string;
  roomName: string | null;
  clientName: string | null;
  studioName: string;
  dateText: string;
  branding: PdfBranding;
  headingFont: string;
  // Pictures by refId. Missing pictures show as a plain block.
  images: Record<string, PdfImage | null>;
  palette: { hex: string; name: string }[];
  materials: string[];
  products: { name: string; detail: string | null }[];
};

// Page sizes in points. The board fills its page edge to edge at the chosen shape.
export function pageSize(aspect: BoardDoc["aspect"]): [number, number] {
  if (aspect === "portrait") return [595.28, 841.89];
  if (aspect === "square") return [720, 720];
  return [1190.55, 841.89];
}

const s = StyleSheet.create({
  page: { padding: 56, fontFamily: "Helvetica", fontSize: 10.5, lineHeight: 1.5, color: "#1a1714", backgroundColor: "#ffffff" },
  logo: { height: 28, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start", marginBottom: 64 },
  kicker: { fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 },
  meta: { fontSize: 10.5, color: "#5f574e", marginBottom: 2 },
  heading: { fontSize: 20, marginBottom: 12 },
  footer: { position: "absolute", bottom: 30, left: 56, right: 56, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: "#5f574e" },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", marginBottom: 24 },
  swatch: { width: 96, marginRight: 14, marginBottom: 14 },
  chip: { height: 64, borderWidth: 0.5, borderColor: "#ddd4c6", marginBottom: 5 },
  listItem: { flexDirection: "row", marginBottom: 4 },
  bullet: { width: 12 },
});

function Board({ doc, images, headingFont, size }: { doc: BoardDoc; images: MoodboardPdfProps["images"]; headingFont: string; size: [number, number] }) {
  const scale = size[0] / BOARD_WIDTH;
  const height = boardHeight(doc.aspect);
  // The page may be a touch taller or shorter than the board's units; centre the board on it.
  const offsetY = (size[1] - height * scale) / 2;
  return (
    <Page size={size} style={{ backgroundColor: doc.background }}>
      {[...doc.items]
        .sort((a, b) => a.z - b.z)
        .map((item) => {
          const box = { position: "absolute" as const, left: item.x * scale, top: offsetY + item.y * scale, width: item.w * scale, height: item.h * scale, transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined };
          if (item.kind === "inspiration" || item.kind === "product") {
            const picture = item.refId ? images[item.refId] : null;
            return (
              <View key={item.id} style={{ ...box, backgroundColor: item.kind === "product" ? "#ffffff" : "#e9e2d6", padding: item.kind === "product" ? item.w * scale * 0.04 : 0 }}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
                {picture ? <Image src={picture} style={{ width: "100%", height: "100%", objectFit: item.kind === "product" ? "contain" : "cover" }} /> : null}
              </View>
            );
          }
          if (item.kind === "swatch") {
            return (
              <View key={item.id} style={{ ...box, backgroundColor: "#ffffff" }}>
                <View style={{ flexGrow: 1, backgroundColor: item.colour ?? "#cccccc" }} />
                {item.text ? <Text style={{ fontSize: Math.max(5, Math.min(16, item.h * 0.12)) * scale, color: "#1a1714", paddingHorizontal: item.w * scale * 0.06, paddingVertical: item.h * scale * 0.04 }}>{item.text}</Text> : null}
              </View>
            );
          }
          return (
            <Text key={item.id} style={{ ...box, fontFamily: headingFont, fontSize: textSize(item) * scale, lineHeight: 1.2, color: item.colour ?? inkFor(doc.background) }}>
              {item.text ?? ""}
            </Text>
          );
        })}
    </Page>
  );
}

function MoodboardDocument(p: MoodboardPdfProps) {
  const size = pageSize(p.doc.aspect);
  const footer = (
    <View style={s.footer} fixed>
      <Text>{p.clientName ? `Prepared by ${p.studioName} for ${p.clientName}` : `Prepared by ${p.studioName}`}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
  const hasDetails = p.palette.length || p.materials.length || p.products.length;
  return (
    <Document title={p.title} author={p.studioName}>
      <Page size={size} style={s.page}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
        {p.branding.logo ? <Image src={p.branding.logo} style={s.logo} /> : <Text style={{ fontFamily: p.headingFont, fontSize: 22, marginBottom: 64, color: p.branding.primaryColor }}>{p.studioName}</Text>}
        <View style={{ flexGrow: 1, justifyContent: "center" }}>
          <Text style={{ ...s.kicker, color: p.branding.accentColor }}>Moodboard</Text>
          <Text style={{ fontFamily: p.headingFont, fontSize: size[0] > 700 ? 54 : 38, lineHeight: 1.05, marginBottom: 18, color: p.branding.primaryColor }}>{p.roomName ?? p.projectName}</Text>
          {p.roomName ? <Text style={s.meta}>{p.projectName}</Text> : null}
          {p.clientName ? <Text style={s.meta}>Prepared for {p.clientName}</Text> : null}
          <Text style={s.meta}>{p.dateText}</Text>
        </View>
        {footer}
      </Page>

      <Board doc={p.doc} images={p.images} headingFont={p.headingFont} size={size} />

      {hasDetails ? (
        <Page size={size} style={s.page}>
          {p.palette.length ? (
            <>
              <Text style={{ ...s.heading, fontFamily: p.headingFont, color: p.branding.primaryColor }}>Palette</Text>
              <View style={s.swatchRow}>
                {p.palette.map((c, i) => (
                  <View key={i} style={s.swatch} wrap={false}>
                    <View style={{ ...s.chip, backgroundColor: c.hex }} />
                    <Text>{c.name || c.hex}</Text>
                    {c.name ? <Text style={{ color: "#5f574e", fontSize: 9 }}>{c.hex}</Text> : null}
                  </View>
                ))}
              </View>
            </>
          ) : null}
          {p.materials.length || p.products.length ? (
            <>
              <Text style={{ ...s.heading, fontFamily: p.headingFont, color: p.branding.primaryColor }}>Materials and Finishes</Text>
              {p.materials.map((m, i) => (
                <View key={`m${i}`} style={s.listItem} wrap={false}>
                  <Text style={s.bullet}>•</Text>
                  <Text style={{ flex: 1 }}>{m}</Text>
                </View>
              ))}
              {p.products.map((product, i) => (
                <View key={`p${i}`} style={s.listItem} wrap={false}>
                  <Text style={s.bullet}>•</Text>
                  <Text style={{ flex: 1 }}>
                    {product.name}
                    {product.detail ? `: ${product.detail}` : ""}
                  </Text>
                </View>
              ))}
            </>
          ) : null}
          {footer}
        </Page>
      ) : null}
    </Document>
  );
}

export function renderMoodboardPdf(props: MoodboardPdfProps): Promise<Buffer> {
  return renderToBuffer(<MoodboardDocument {...props} />);
}
