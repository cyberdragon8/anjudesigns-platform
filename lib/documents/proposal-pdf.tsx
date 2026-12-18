import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ProposalContent } from "@/lib/db/schema";

type Props = {
  content: ProposalContent;
  studioName: string;
  clientName: string | null;
  siteAddress: string | null;
  dateText: string;
  primaryColor: string;
  accentColor: string;
  logo: { data: Buffer; format: "png" | "jpg" } | null;
  // When the proposal has been signed, a certificate page is added at the end.
  certificate?: SignatureCertificate | null;
};

export type SignatureCertificate = {
  signerName: string;
  signerEmail: string;
  typedName: string;
  signedAtText: string;
  ipText: string;
  deviceText: string;
  documentHash: string;
  agreedText: string;
  // A PNG data URL of the drawn signature, if one was made.
  drawnSignature: string | null;
};

// Line height is set on each block of text, never on the page: on the page it stops the fixed footer printing.
const styles = StyleSheet.create({
  page: { paddingTop: 64, paddingBottom: 72, paddingHorizontal: 64, fontFamily: "Helvetica", fontSize: 10.5, color: "#1a1714" },
  logo: { height: 26, objectFit: "contain", objectPosition: "left", marginBottom: 56, alignSelf: "flex-start" },
  wordmark: { fontFamily: "Times-Roman", fontSize: 22, marginBottom: 56 },
  kicker: { fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 },
  title: { fontFamily: "Times-Roman", fontSize: 30, lineHeight: 1.15, marginBottom: 18 },
  meta: { fontSize: 10, color: "#5f574e", marginBottom: 2 },
  rule: { borderBottomWidth: 1, borderBottomColor: "#ddd4c6", marginTop: 22, marginBottom: 8 },
  heading: { fontFamily: "Times-Roman", fontSize: 17, marginTop: 20, marginBottom: 6 },
  paragraph: { marginBottom: 8, lineHeight: 1.4 },
  bullet: { flexDirection: "row", marginBottom: 3 },
  bulletMark: { width: 12, lineHeight: 1.4 },
  bulletText: { flex: 1, lineHeight: 1.4 },
  certRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#ddd4c6", paddingVertical: 7 },
  certLabel: { width: 150, color: "#5f574e" },
  certValue: { flex: 1, lineHeight: 1.4 },
  drawn: { height: 60, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start", marginTop: 16, marginBottom: 4 },
  footer: { position: "absolute", bottom: 36, left: 64, right: 64, flexDirection: "row", justifyContent: "space-between", fontSize: 8.5, color: "#5f574e" },
});

// Splits section text into paragraphs and bullet lists. A line that starts with "- " is a bullet.
export function parseBody(body: string): ({ type: "p"; text: string } | { type: "ul"; items: string[] })[] {
  const blocks: ReturnType<typeof parseBody> = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: "p", text: paragraph.join(" ") });
    paragraph = [];
  };
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      flush();
      const last = blocks.at(-1);
      if (last?.type === "ul") last.items.push(bullet[1]);
      else blocks.push({ type: "ul", items: [bullet[1]] });
    } else if (line === "") flush();
    else paragraph.push(line);
  }
  flush();
  return blocks;
}

// The last page of a signed proposal: who signed, when, from where, and the fingerprint of what they signed.
function CertificatePage({ certificate: c, studioName, primaryColor, accentColor }: { certificate: SignatureCertificate; studioName: string; primaryColor: string; accentColor: string }) {
  const rows: [string, string][] = [
    ["Signed by", `${c.signerName}, ${c.signerEmail}`],
    ["Typed name", c.typedName],
    ["Signed on", c.signedAtText],
    ["From address", c.ipText],
    ["Device", c.deviceText],
    ["Document fingerprint", c.documentHash.match(/.{1,8}/g)?.join(" ") ?? c.documentHash],
  ];
  return (
    <Page size="A4" style={styles.page}>
      <Text style={{ ...styles.kicker, color: accentColor }}>Certificate of Signature</Text>
      <Text style={{ ...styles.title, color: primaryColor }}>Signed Electronically</Text>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
      {c.drawnSignature ? <Image src={c.drawnSignature} style={styles.drawn} /> : null}
      <View style={styles.rule} />
      {rows.map(([label, value]) => (
        <View key={label} style={styles.certRow} wrap={false}>
          <Text style={styles.certLabel}>{label}</Text>
          <Text style={styles.certValue}>{value}</Text>
        </View>
      ))}
      <Text style={{ ...styles.paragraph, marginTop: 18 }}>They agreed: &ldquo;{c.agreedText}&rdquo;</Text>
      <Text style={{ ...styles.meta, marginTop: 6 }}>The fingerprint is a SHA-256 hash of the proposal text as it was sent for signature. Any change to the text would give a different fingerprint.</Text>
      <View style={styles.footer} fixed>
        <Text>{studioName}</Text>
        <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
      </View>
    </Page>
  );
}

function ProposalDocument({ content, studioName, clientName, siteAddress, dateText, primaryColor, accentColor, logo, certificate }: Props) {
  return (
    <Document title={content.title} author={studioName}>
      <Page size="A4" style={styles.page}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
        {logo ? <Image src={logo} style={styles.logo} /> : <Text style={{ ...styles.wordmark, color: primaryColor }}>{studioName}</Text>}
        <Text style={{ ...styles.kicker, color: accentColor }}>Interior Design Proposal</Text>
        <Text style={{ ...styles.title, color: primaryColor }}>{content.title}</Text>
        {clientName ? <Text style={styles.meta}>Prepared for {clientName}</Text> : null}
        {siteAddress ? <Text style={styles.meta}>{siteAddress}</Text> : null}
        <Text style={styles.meta}>{dateText}</Text>
        <View style={styles.rule} />
        {content.sections.map((section, i) => (
          <View key={i}>
            <Text style={{ ...styles.heading, color: primaryColor }} minPresenceAhead={40}>
              {section.heading}
            </Text>
            {parseBody(section.body).map((block, j) =>
              block.type === "p" ? (
                <Text key={j} style={styles.paragraph}>
                  {block.text}
                </Text>
              ) : (
                <View key={j} style={{ marginBottom: 8 }}>
                  {block.items.map((item, k) => (
                    <View key={k} style={styles.bullet} wrap={false}>
                      <Text style={styles.bulletMark}>•</Text>
                      <Text style={styles.bulletText}>{item}</Text>
                    </View>
                  ))}
                </View>
              ),
            )}
          </View>
        ))}
        <View style={styles.footer} fixed>
          <Text>{studioName}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
      {certificate ? <CertificatePage certificate={certificate} studioName={studioName} primaryColor={primaryColor} accentColor={accentColor} /> : null}
    </Document>
  );
}

export function renderProposalPdf(props: Props): Promise<Buffer> {
  return renderToBuffer(<ProposalDocument {...props} />);
}
