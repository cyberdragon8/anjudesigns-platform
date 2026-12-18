import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { AgreementDocument, Block } from "@/lib/proposals/types";
import { headingFont, type PdfBranding } from "./pdf-kit";
import type { SignatureCertificate } from "./proposal-pdf";

// The interior design agreement as a branded PDF, laid out like the studio's own agreement: the two parties side
// by side, each section under a spaced capital heading, the terms, signature blocks, and the studio's website and
// contacts at the foot of every page. A signed copy fills in the client's signature and ends with the certificate.

type Props = {
  doc: AgreementDocument;
  studioName: string;
  branding: PdfBranding;
  signed?: { typedName: string; dateText: string; drawnSignature: string | null; certificate: SignatureCertificate } | null;
};

const ink = "#1a1714";
const muted = "#5f574e";
const hairline = "#ddd4c6";

// Line height is set on each block of text, never on the page: on the page it stops the fixed footer printing.
const lh = 1.4;

const styles = StyleSheet.create({
  page: { paddingTop: 56, paddingBottom: 72, paddingHorizontal: 60, fontFamily: "Helvetica", fontSize: 10, color: ink },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 36 },
  logo: { height: 28, maxWidth: 180, objectFit: "contain", objectPosition: "left" },
  wordmark: { fontSize: 20 },
  topRight: { alignItems: "flex-end", fontSize: 8.5, color: muted },
  kicker: { fontSize: 8, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 },
  title: { fontSize: 28, lineHeight: 1.15, marginBottom: 6 },
  subtitle: { fontSize: 10, color: muted, marginBottom: 24 },
  parties: { flexDirection: "row", gap: 18, marginBottom: 10 },
  party: { flex: 1, borderTopWidth: 1, borderTopColor: hairline, paddingTop: 10 },
  partyLabel: { fontSize: 8, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 },
  partyName: { fontFamily: "Helvetica-Bold", marginBottom: 2, lineHeight: 1.3 },
  partyLine: { color: muted, lineHeight: 1.3 },
  section: { marginTop: 18 },
  heading: { fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase", fontFamily: "Helvetica-Bold", marginBottom: 6, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: hairline },
  lead: { fontSize: 13, marginBottom: 8, lineHeight: 1.3 },
  paragraph: { marginBottom: 7, lineHeight: lh },
  subheading: { fontFamily: "Helvetica-Bold", marginTop: 6, marginBottom: 4 },
  bullet: { flexDirection: "row", marginBottom: 3, paddingLeft: 6 },
  bulletMark: { width: 12, lineHeight: lh },
  bulletText: { flex: 1, lineHeight: lh },
  termsTitle: { fontSize: 18, marginTop: 4, marginBottom: 4 },
  term: { marginTop: 12 },
  termHeading: { fontSize: 8, letterSpacing: 1.6, textTransform: "uppercase", fontFamily: "Helvetica-Bold", marginBottom: 4 },
  termText: { fontSize: 9.2, lineHeight: 1.35 },
  signatures: { flexDirection: "row", gap: 24, marginTop: 30 },
  signBlock: { flex: 1, borderTopWidth: 1, borderTopColor: hairline, paddingTop: 10 },
  signLabel: { fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: muted, marginBottom: 4 },
  signFor: { fontFamily: "Helvetica-Bold", marginBottom: 16 },
  signRow: { flexDirection: "row", alignItems: "flex-end", marginBottom: 14 },
  signRowLabel: { width: 62, color: muted },
  signLine: { flex: 1, borderBottomWidth: 1, borderBottomColor: "#a8a095", minHeight: 16, paddingBottom: 2 },
  drawn: { height: 40, objectFit: "contain", objectPosition: "left" },
  certRow: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: hairline, paddingVertical: 7 },
  certLabel: { width: 150, color: muted },
  certValue: { flex: 1, lineHeight: lh },
  footer: { position: "absolute", bottom: 32, left: 60, right: 60, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: muted, borderTopWidth: 1, borderTopColor: hairline, paddingTop: 8 },
});

function Blocks({ blocks, small }: { blocks: Block[]; small?: boolean }) {
  return (
    <>
      {blocks.map((b, i) =>
        b.type === "p" ? (
          <Text key={i} style={small ? [styles.termText, { marginBottom: 6 }] : styles.paragraph}>
            {b.text}
          </Text>
        ) : b.type === "h" ? (
          <Text key={i} style={styles.subheading} minPresenceAhead={30}>
            {b.text}
          </Text>
        ) : (
          <View key={i} style={{ marginBottom: 7 }}>
            {b.items.map((item, k) => (
              <View key={k} style={styles.bullet} wrap={false}>
                <Text style={[styles.bulletMark, small ? styles.termText : {}]}>•</Text>
                <Text style={[styles.bulletText, small ? styles.termText : {}]}>{item}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </>
  );
}

function Footer({ doc, studioName }: { doc: AgreementDocument; studioName: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{doc.footer.length ? doc.footer.join("    ") : studioName}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

function SignLine({ label, value, image }: { label: string; value?: string; image?: string | null }) {
  return (
    <View style={styles.signRow}>
      <Text style={styles.signRowLabel}>{label}</Text>
      <View style={styles.signLine}>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
        {image ? <Image src={image} style={styles.drawn} /> : <Text>{value ?? " "}</Text>}
      </View>
    </View>
  );
}

function AgreementPdf({ doc, studioName, branding, signed }: Props) {
  const serif = headingFont();
  const accent = { color: branding.accentColor };
  return (
    <Document title={`${doc.title}, ${doc.typeLabel}`} author={studioName}>
      <Page size="A4" style={styles.page}>
        <View style={styles.top}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
          {branding.logo ? <Image src={branding.logo} style={styles.logo} /> : <Text style={[styles.wordmark, { fontFamily: serif, color: branding.primaryColor }]}>{studioName}</Text>}
          <View style={styles.topRight}>
            <Text>{doc.typeLabel}</Text>
            {doc.dateText ? <Text>{doc.dateText}</Text> : null}
          </View>
        </View>
        <Text style={[styles.kicker, accent]}>Agreement</Text>
        <Text style={[styles.title, { fontFamily: serif, color: branding.primaryColor }]}>{doc.title}</Text>
        <Text style={styles.subtitle}>{[doc.typeLabel, doc.dateText].filter(Boolean).join(", ")}</Text>

        <View style={styles.parties} wrap={false}>
          {[
            { label: "Client", lines: doc.client },
            { label: "Designer", lines: doc.designer },
          ].map((p) => (
            <View key={p.label} style={styles.party}>
              <Text style={[styles.partyLabel, accent]}>{p.label}</Text>
              {p.lines.map((line, i) => (
                <Text key={i} style={i === 0 ? styles.partyName : styles.partyLine}>
                  {line}
                </Text>
              ))}
            </View>
          ))}
        </View>

        {doc.sections.map((s, i) => (
          <View key={i} style={styles.section}>
            {/* The heading always travels with the start of its section, so it is never left alone at a page foot. */}
            <View wrap={false}>
              <Text style={styles.heading}>{s.heading}</Text>
              {s.lead ? <Text style={[styles.lead, { fontFamily: serif }]}>{s.lead}</Text> : <Blocks blocks={s.blocks.slice(0, 1)} />}
            </View>
            <Blocks blocks={s.lead ? s.blocks : s.blocks.slice(1)} />
          </View>
        ))}

        {doc.terms.length ? (
          <View break>
            <Text style={[styles.kicker, accent]}>Terms and Conditions</Text>
            <Text style={[styles.termsTitle, { fontFamily: serif, color: branding.primaryColor }]}>Terms and Conditions</Text>
            {doc.terms.map((t, i) => (
              <View key={i} style={styles.term}>
                <View wrap={false}>
                  <Text style={styles.termHeading}>
                    {t.number ? `${t.number}. ` : ""}
                    {t.heading}
                  </Text>
                  <Blocks blocks={t.blocks.slice(0, 1)} small />
                </View>
                <Blocks blocks={t.blocks.slice(1)} small />
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.signatures} wrap={false}>
          <View style={styles.signBlock}>
            <Text style={styles.signLabel}>Signed for the Client</Text>
            <Text style={styles.signFor}>For: {doc.signatures.client}</Text>
            <SignLine label="By" value={signed?.typedName} />
            <SignLine label="Signature" image={signed?.drawnSignature} value={signed && !signed.drawnSignature ? "Signed electronically" : undefined} />
            <SignLine label="Date" value={signed?.dateText} />
          </View>
          <View style={styles.signBlock}>
            <Text style={styles.signLabel}>Signed for the Designer</Text>
            <Text style={styles.signFor}>For: {doc.signatures.studio}</Text>
            <SignLine label="By" value={doc.signatures.signatories.join(", ") || undefined} />
            <SignLine label="Signature" />
            <SignLine label="Date" />
          </View>
        </View>
        <Footer doc={doc} studioName={studioName} />
      </Page>

      {signed ? (
        <Page size="A4" style={styles.page}>
          <Text style={[styles.kicker, accent]}>Certificate of Signature</Text>
          <Text style={[styles.title, { fontFamily: serif, color: branding.primaryColor }]}>Signed Electronically</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF image, not HTML */}
          {signed.certificate.drawnSignature ? <Image src={signed.certificate.drawnSignature} style={{ height: 56, objectFit: "contain", objectPosition: "left", marginTop: 10, marginBottom: 6 }} /> : null}
          <View style={{ marginTop: 14 }}>
            {(
              [
                ["Signed by", `${signed.certificate.signerName}, ${signed.certificate.signerEmail}`],
                ["Typed name", signed.certificate.typedName],
                ["Signed on", signed.certificate.signedAtText],
                ["From address", signed.certificate.ipText],
                ["Device", signed.certificate.deviceText],
                ["Document fingerprint", signed.certificate.documentHash.match(/.{1,8}/g)?.join(" ") ?? signed.certificate.documentHash],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={styles.certRow} wrap={false}>
                <Text style={styles.certLabel}>{label}</Text>
                <Text style={styles.certValue}>{value}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.paragraph, { marginTop: 16 }]}>They agreed: &ldquo;{signed.certificate.agreedText}&rdquo;</Text>
          <Text style={{ color: muted, fontSize: 9 }}>The fingerprint is a SHA-256 hash of the agreement exactly as it was sent for signature. Any change to it would give a different fingerprint.</Text>
          <Footer doc={doc} studioName={studioName} />
        </Page>
      ) : null}
    </Document>
  );
}

export function renderAgreementPdf(props: Props): Promise<Buffer> {
  return renderToBuffer(<AgreementPdf {...props} />);
}
