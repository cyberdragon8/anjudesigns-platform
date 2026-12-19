import { Lock } from "lucide-react";
import { headers } from "next/headers";
import { countryName, deviceName, geoFromHeaders, ipFromHeaders, parseUserAgent } from "@/lib/auth/device";

// What the visitor's own connection looks like to us, shown before they sign in so nothing that is recorded is a
// surprise. Kept short: where, which address, and which device and browser.
export async function ConnectionDetails() {
  const h = await headers();
  const ip = ipFromHeaders(h);
  const agent = parseUserAgent(h.get("user-agent"));
  const geo = geoFromHeaders(h);
  const local = !ip || ip === "::1" || ip === "127.0.0.1";
  const place = [geo.city, geo.region && geo.region !== geo.city && !/^\d+$/.test(geo.region) ? geo.region : null, countryName(geo.country)].filter(Boolean).join(", ");
  const device = [agent.browser, deviceName(agent.os, agent.deviceType)].filter(Boolean).join(" on ");

  const rows = [
    { label: "Location", value: place || (local ? "This computer" : "Unknown") },
    { label: "IP Address", value: local ? "This computer" : ip },
    { label: "Device", value: device || "Unknown" },
  ];

  return (
    <ConnectionFrame>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {rows.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="truncate text-right text-foreground" title={value ?? undefined}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </ConnectionFrame>
  );
}

function ConnectionFrame({ children }: { children: React.ReactNode }) {
  return (
    <section aria-label="Your connection" className="rounded-md border border-border px-3.5 py-2.5 text-[11px]">
      <p className="mb-2 flex items-center gap-1.5 font-medium text-foreground">
        <Lock aria-hidden className="size-3.5" strokeWidth={1.8} />
        Secure Sign In
      </p>
      {children}
      <p className="mt-2 text-muted-foreground">Each sign in is recorded. Codes expire in 10 minutes.</p>
    </section>
  );
}

export function ConnectionDetailsPlaceholder() {
  return (
    <ConnectionFrame>
      <div aria-hidden className="grid gap-1.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex justify-between">
            <div className="h-3 w-16 rounded-sm bg-muted" />
            <div className="h-3 w-24 rounded-sm bg-muted" />
          </div>
        ))}
      </div>
    </ConnectionFrame>
  );
}
