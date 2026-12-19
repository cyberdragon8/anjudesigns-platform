import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { PdfBranding } from "@/lib/documents/pdf-kit";
import { formatMoney } from "@/lib/pricing/money";
import type { VariationDocument } from "./totals";

// A variation as a branded PDF. It prints the same document the client signs, so it never carries trade cost
// or margin. A signed variation gets a certificate page at the end.

export type VariationCertificate = { signerName: string; signerEmail: string; typedName: string; signedAtText: string; ipText: string; deviceText: string; documentHash: string; agreedText: string; drawnSignature: string | null };

type Props = {
  document: VariationDocument;
  studioName: string;
  projectName: string;
  clientName: string | null;
  dateText: string;
  statusText: string;
  branding: PdfBranding;
  certificate?: VariationCertificate | null;
};

const styles = StyleSheet.create({
  page: { paddingTop: 64, paddingBottom: 72, paddingHorizontal: 64, fontFamily: "Helvetica", fontSize: 10.5, lineHeight: 1.55, color: "#1a1714" },
  logo: { height: 26, objectFit: "contain", objectPosition: "left", marginBottom: 48, alignSelf: "flex-start" },
  wordmark: { fontFamily: "Times-Roman", fontSize: 22, marginBottom: 48 },
  kicker: { fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 },
  title: { fontFamily: "Times-Roman", fontSize: 26, lineHeight: 1.15, marginBottom: 14 },
  meta: { fontSize: 10, color: "#5f574e", marginBottom: 2 },
  rule: { borderBottomWidth: 1, borderBottomColor: "#ddd4c6", marginTop: 18, marginBottom: 8 },
  heading: { fontFamily: "Times-Roman", fontSize: 16, marginTop: 16, marginBottom: 6 },
  paragraph: { marginBottom: 8 },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#ddd4c6", paddingVertical: 7 },
  rowText: { flex: 1, paddingRight: 16 },
  rowLabel: { fontSize: 8.5, color: "#5f574e" },
  rowAmount: { width: 110, textAlign: "right" },
  totalRow: { flexDirection: "row", justifyContent: "flex-end", paddingVertical: 3 },
  totalLabel: { width: 150, textAlign: "right", color: "#5f574e", paddingRight: 16 },
  grand: { fontFamily: "Times-Roman", fontSize: 16 },
  term: { flexDirection: "row", marginBottom: 3, color: "#5f574e" },
  certLabel: { width: 150, color: "#5f574e" },
  drawn: { height: 60, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start", marginTop: 16, marginBottom: 4 },
  footer: { position: "absolute", bottom: 36, left: 64, right: 64, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: "#5f574e" },
});

const amount = (cents: number) => (cents < 0 ? `${formatMoney(-cents)} credit` : formatMoney(cents));

function Footer({ studioName }: { studioName: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{studioName}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

function VariationPdf({ document: doc, studioName, projectName, clientName, dateText, statusText, branding, certificate }: Props) {
  const certRows: [string, string][] = certificate
    ? [
        ["Signed by", `${certificate.signerName}, ${certificate.signerEmail}`],
        ["Typed name", certificate.typedName],
        ["Signed on", certificate.signedAtText],
        ["From address", certificate.ipText],
        ["Device", certificate.deviceText],
        ["Document fingerprint", certificate.documentHash.match(/.{1,8}/g)?.join(" ") ?? certificate.documentHash],
      ]
    : [];
  return (
    <Document title={doc.title} author={studioName}>
      <Page size="A4" style={styles.page}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
        {branding.logo ? <Image src={branding.logo} style={styles.logo} /> : <Text style={{ ...styles.wordmark, color: branding.primaryColor }}>{studioName}</Text>}
        <Text style={{ ...styles.kicker, color: branding.accentColor }}>Variation to Approved Work</Text>
        <Text style={{ ...styles.title, color: branding.primaryColor }}>{doc.title}</Text>
        <Text style={styles.meta}>{projectName}</Text>
        {clientName ? <Text style={styles.meta}>Prepared for {clientName}</Text> : null}
        <Text style={styles.meta}>
          {dateText}, {statusText}
        </Text>
        <View style={styles.rule} />
        <Text style={{ ...styles.heading, color: branding.primaryColor }}>Why This Change</Text>
        {doc.reason.split(/\r?\n\s*\r?\n/).map((p, i) => (
          <Text key={i} style={styles.paragraph}>
            {p.trim()}
          </Text>
        ))}
        <Text style={{ ...styles.heading, color: branding.primaryColor }}>What Changes</Text>
        {doc.lines.map((line, i) => (
          <View key={i} style={styles.row} wrap={false}>
            <View style={styles.rowText}>
              <Text style={styles.rowLabel}>{line.label}</Text>
              <Text>{line.description}</Text>
              {line.detail ? <Text style={styles.rowLabel}>{line.detail}</Text> : null}
            </View>
            <Text style={styles.rowAmount}>{amount(line.amountCents)}</Text>
          </View>
        ))}
        <View style={{ marginTop: 12 }} wrap={false}>
          {doc.gstRegistered ? (
            <>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>Before GST</Text>
                <Text style={styles.rowAmount}>{amount(doc.subtotalExGstCents)}</Text>
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>GST</Text>
                <Text style={styles.rowAmount}>{amount(doc.gstCents)}</Text>
              </View>
            </>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{doc.totalCents < 0 ? "Credit to you" : doc.gstRegistered ? "Total including GST" : "Total"}</Text>
            <Text style={{ ...styles.rowAmount, ...styles.grand, color: branding.primaryColor }}>{formatMoney(Math.abs(doc.totalCents))}</Text>
          </View>
        </View>
        <View style={{ marginTop: 18 }}>
          {doc.terms.map((term, i) => (
            <View key={i} style={styles.term} wrap={false}>
              <Text style={{ width: 12 }}>•</Text>
              <Text style={{ flex: 1 }}>{term}</Text>
            </View>
          ))}
        </View>
        <Footer studioName={studioName} />
      </Page>
      {certificate ? (
        <Page size="A4" style={styles.page}>
          <Text style={{ ...styles.kicker, color: branding.accentColor }}>Certificate of Signature</Text>
          <Text style={{ ...styles.title, color: branding.primaryColor }}>Signed Electronically</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
          {certificate.drawnSignature ? <Image src={certificate.drawnSignature} style={styles.drawn} /> : null}
          <View style={styles.rule} />
          {certRows.map(([label, value]) => (
            <View key={label} style={styles.row} wrap={false}>
              <Text style={styles.certLabel}>{label}</Text>
              <Text style={{ flex: 1 }}>{value}</Text>
            </View>
          ))}
          <Text style={{ ...styles.paragraph, marginTop: 18 }}>They agreed: &ldquo;{certificate.agreedText}&rdquo;</Text>
          <Text style={{ ...styles.meta, marginTop: 6 }}>The fingerprint is a SHA-256 hash of the variation as it was sent for signature. Any change to it would give a different fingerprint.</Text>
          <Footer studioName={studioName} />
        </Page>
      ) : null}
    </Document>
  );
}

export function renderVariationPdf(props: Props): Promise<Buffer> {
  return renderToBuffer(<VariationPdf {...props} />);
}
