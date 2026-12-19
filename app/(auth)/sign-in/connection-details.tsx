import { AppWindow, Clock, Globe, Lock, MapPin, Monitor, Smartphone, Tablet } from "lucide-react";
import { headers } from "next/headers";
import { countryName, deviceName, geoFromHeaders, ipFromHeaders, parseUserAgent } from "@/lib/auth/device";

// What the visitor's own connection looks like to us, shown before they sign in so nothing that is recorded is a surprise.
export async function ConnectionDetails() {
  const h = await headers();
  const ip = ipFromHeaders(h);
  const agent = parseUserAgent(h.get("user-agent"));
  const geo = geoFromHeaders(h);
  const local = !ip || ip === "::1" || ip === "127.0.0.1";
  const DeviceIcon = agent.deviceType === "phone" ? Smartphone : agent.deviceType === "tablet" ? Tablet : Monitor;
  // Apple devices read better with their system named too, such as "Mac (macOS)"; others already say it, such as "Android phone".
  const name = deviceName(agent.os, agent.deviceType);
  const device = agent.os && ["macOS", "iOS", "iPadOS"].includes(agent.os) ? `${name} (${agent.os})` : name;
  const place = [geo.city, geo.region && geo.region !== geo.city && !/^\d+$/.test(geo.region) ? geo.region : null, countryName(geo.country)].filter(Boolean).join(", ");
  const zone = h.get("x-vercel-ip-timezone");

  const items = [
    { icon: MapPin, label: "Location", value: place || (local ? "This computer" : "Unknown") },
    { icon: Globe, label: "IP Address", value: local ? "This computer" : ip },
    { icon: DeviceIcon, label: "Device", value: device },
    { icon: AppWindow, label: "Browser", value: agent.browser ?? "Unknown" },
    { icon: Clock, label: "Time Zone", value: zone ? zone.replace(/_/g, " ") : "Unknown" },
    { icon: Lock, label: "Connection", value: "Encrypted" },
  ];

  return (
    <dl aria-label="Your connection" className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {items.map(({ icon: Icon, label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
            <Icon aria-hidden className="size-3.5" strokeWidth={1.7} />
            {label}
          </dt>
          <dd className="mt-1 truncate text-[13px] text-foreground" title={value ?? undefined}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function ConnectionDetailsPlaceholder() {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i}>
          <div className="h-3 w-16 rounded-sm bg-muted" />
          <div className="mt-2 h-3.5 w-24 rounded-sm bg-muted" />
        </div>
      ))}
    </div>
  );
}
