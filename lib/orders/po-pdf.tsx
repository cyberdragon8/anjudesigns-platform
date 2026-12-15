import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatMoney, splitGst } from "@/lib/pricing/money";

type Props = {
  poNumber: string;
  dateText: string;
  studioName: string;
  supplierName: string;
  accountNumber: string | null;
  projectName: string;
  deliverTo: string | null;
  lines: { productName: string; sku: string | null; quantity: number; unitCostCents: number | null }[];
};

const s = StyleSheet.create({
  page: { padding: 56, fontFamily: "Helvetica", fontSize: 10, lineHeight: 1.5, color: "#1a1714" },
  studio: { fontFamily: "Times-Roman", fontSize: 22, marginBottom: 28 },
  title: { fontFamily: "Times-Roman", fontSize: 26, marginBottom: 4 },
  meta: { color: "#5f574e", marginBottom: 2 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#ddd4c6", paddingVertical: 7 },
  head: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#1a1714", paddingVertical: 6, marginTop: 22, fontFamily: "Helvetica-Bold" },
  item: { flex: 1, paddingRight: 8 },
  qty: { width: 44, textAlign: "right" },
  money: { width: 84, textAlign: "right" },
  totals: { marginTop: 14, alignSelf: "flex-end", width: 240 },
  totalRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  note: { marginTop: 30, color: "#5f574e" },
});

function PurchaseOrder(p: Props) {
  const total = p.lines.reduce((sum, l) => sum + (l.unitCostCents ?? 0) * l.quantity, 0);
  const priced = p.lines.every((l) => l.unitCostCents != null);
  const { exGst, gst } = splitGst(total, true);
  return (
    <Document title={`Purchase Order ${p.poNumber}`} author={p.studioName}>
      <Page size="A4" style={s.page}>
        <Text style={s.studio}>{p.studioName}</Text>
        <Text style={s.title}>Purchase Order {p.poNumber}</Text>
        <Text style={s.meta}>{p.dateText}</Text>
        <Text style={s.meta}>To: {p.supplierName}</Text>
        {p.accountNumber ? <Text style={s.meta}>Trade account: {p.accountNumber}</Text> : null}
        <Text style={s.meta}>Reference: {p.projectName}</Text>
        {p.deliverTo ? <Text style={s.meta}>Deliver to: {p.deliverTo}</Text> : null}

        <View style={s.head}>
          <Text style={s.item}>Item</Text>
          <Text style={s.qty}>Qty</Text>
          <Text style={s.money}>Each</Text>
          <Text style={s.money}>Total</Text>
        </View>
        {p.lines.map((l, i) => (
          <View key={i} style={s.row} wrap={false}>
            <Text style={s.item}>
              {l.productName}
              {l.sku ? `\nCode ${l.sku}` : ""}
            </Text>
            <Text style={s.qty}>{l.quantity}</Text>
            <Text style={s.money}>{l.unitCostCents == null ? "To confirm" : formatMoney(l.unitCostCents)}</Text>
            <Text style={s.money}>{l.unitCostCents == null ? "To confirm" : formatMoney(l.unitCostCents * l.quantity)}</Text>
          </View>
        ))}
        <View style={s.totals}>
          <View style={s.totalRow}>
            <Text>Subtotal before GST</Text>
            <Text>{formatMoney(exGst)}</Text>
          </View>
          <View style={s.totalRow}>
            <Text>GST</Text>
            <Text>{formatMoney(gst)}</Text>
          </View>
          <View style={{ ...s.totalRow, fontFamily: "Helvetica-Bold" }}>
            <Text>Total including GST</Text>
            <Text>{formatMoney(total)}</Text>
          </View>
        </View>
        <Text style={s.note}>{priced ? "Prices are our understanding of trade pricing including GST." : "Some prices are still to be confirmed."} Please confirm the total, delivery cost and delivery date before proceeding.</Text>
      </Page>
    </Document>
  );
}

export function renderPurchaseOrder(props: Props): Promise<Buffer> {
  return renderToBuffer(<PurchaseOrder {...props} />);
}
