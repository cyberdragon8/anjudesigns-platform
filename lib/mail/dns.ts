// What a studio needs to set up for its own email addresses, shown on Settings, Email with copy buttons.
// The exact values for some records vary by region and are given when the domain is added for sending, so where a
// value must be copied from there it says so. The screen never names the mail provider. Pure, unit tested.

export type DnsRecord = { purpose: string; type: "MX" | "TXT" | "CNAME"; host: string; value: string; priority?: number; copyFromProvider?: boolean };

/** The host as most DNS providers want it: the part before the domain, or @ for the domain itself. */
export function relativeHost(name: string, zone: string | null): string {
  if (!zone) return name;
  if (name === zone) return "@";
  return name.endsWith(`.${zone}`) ? name.slice(0, -(zone.length + 1)) : name;
}

/** The domain a subdomain sits under: reply.studio.com.au gives studio.com.au. */
export function parentZone(domain: string): string {
  const parts = domain.split(".");
  // Two part public suffixes such as com.au keep three labels.
  const twoPart = /^(com|net|org|edu|gov|asn|id|co)\.(au|nz|uk)$/.test(parts.slice(-2).join("."));
  return parts.slice(-(twoPart ? 3 : 2)).join(".");
}

export function requiredRecords(input: { fromAddress: string | null; replyDomain: string | null }): DnsRecord[] {
  const records: DnsRecord[] = [];
  const sendDomain = input.fromAddress?.split("@")[1]?.toLowerCase() ?? null;
  if (sendDomain) {
    const zone = parentZone(sendDomain);
    records.push(
      { purpose: "Sending: proves the studio may send from this domain (DKIM)", type: "TXT", host: relativeHost(`resend._domainkey.${sendDomain}`, zone), value: "Copy the DKIM value given for your email domain", copyFromProvider: true },
      { purpose: "Sending: bounce handling (SPF)", type: "MX", host: relativeHost(`send.${sendDomain}`, zone), value: "Copy the MX value given for your email domain", priority: 10, copyFromProvider: true },
      { purpose: "Sending: authorises the mail provider (SPF)", type: "TXT", host: relativeHost(`send.${sendDomain}`, zone), value: "v=spf1 include:amazonses.com ~all", copyFromProvider: true },
      { purpose: "Sending: tells inboxes how to treat failed checks (DMARC, recommended)", type: "TXT", host: relativeHost(`_dmarc.${sendDomain}`, zone), value: "v=DMARC1; p=none;" },
    );
  }
  if (input.replyDomain) {
    const zone = parentZone(input.replyDomain);
    records.push({ purpose: "Receiving: delivers replies to the platform", type: "MX", host: relativeHost(input.replyDomain, zone), value: "Copy the receiving MX value given for your email domain", priority: 10, copyFromProvider: true });
  }
  return records;
}
