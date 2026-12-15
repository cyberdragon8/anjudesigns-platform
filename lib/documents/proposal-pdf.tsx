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
};

const styles = StyleSheet.create({
  page: { paddingTop: 64, paddingBottom: 72, paddingHorizontal: 64, fontFamily: "Helvetica", fontSize: 10.5, lineHeight: 1.55, color: "#1a1714" },
  logo: { height: 26, objectFit: "contain", objectPosition: "left", marginBottom: 56, alignSelf: "flex-start" },
  wordmark: { fontFamily: "Times-Roman", fontSize: 22, marginBottom: 56 },
  kicker: { fontSize: 8.5, letterSpacing: 2, textTransform: "uppercase", marginBottom: 10 },
  title: { fontFamily: "Times-Roman", fontSize: 30, lineHeight: 1.15, marginBottom: 18 },
  meta: { fontSize: 10, color: "#5f574e", marginBottom: 2 },
  rule: { borderBottomWidth: 1, borderBottomColor: "#ddd4c6", marginTop: 22, marginBottom: 8 },
  heading: { fontFamily: "Times-Roman", fontSize: 17, marginTop: 20, marginBottom: 6 },
  paragraph: { marginBottom: 8 },
  bullet: { flexDirection: "row", marginBottom: 3 },
  bulletMark: { width: 12 },
  bulletText: { flex: 1 },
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

function ProposalDocument({ content, studioName, clientName, siteAddress, dateText, primaryColor, accentColor, logo }: Props) {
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
    </Document>
  );
}

export function renderProposalPdf(props: Props): Promise<Buffer> {
  return renderToBuffer(<ProposalDocument {...props} />);
}
