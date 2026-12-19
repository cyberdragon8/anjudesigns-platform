import { Check, X } from "lucide-react";
import { EmptyState, stackBody, stackCaption, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import type { SignInRow } from "@/lib/team/view";
import { DeviceIcon } from "./device-icon";

// Headings match the Finance tables: small, muted, Title Case, on the card itself so they read in light and dark.
const th = "border-b border-border/70 px-6 py-2.5 text-left text-xs font-medium text-muted-foreground first:pl-6 sm:first:pl-8";
const td = "px-6 py-3.5 align-top first:pl-6 sm:first:pl-8";

/** A table of sign ins, newest first. Each row becomes a small card on a phone. */
export function SignInHistory({ rows, label = "Sign-in history" }: { rows: SignInRow[]; label?: string }) {
  if (!rows.length) {
    return (
      <div className="px-6 py-6 sm:px-8">
        <EmptyState title="No Sign Ins Yet">Sign ins are recorded from now on, with the device, browser and approximate place.</EmptyState>
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className={`w-full min-w-[40rem] text-sm ${stackTable}`}>
        <thead className={stackHead}>
          <tr>
            <th scope="col" className={th}>
              When
            </th>
            <th scope="col" className={th}>
              Method
            </th>
            <th scope="col" className={th}>
              Device and Browser
            </th>
            <th scope="col" className={th}>
              Location
            </th>
            <th scope="col" className={th}>
              IP Address
            </th>
          </tr>
        </thead>
        <tbody className={`divide-y divide-border/70 ${stackBody}`}>
          {rows.map((r) => (
            <tr key={r.id} className={`${stackRow} max-sm:grid-cols-2`}>
              <td className={`${td} ${stackCaption} max-sm:col-span-2`} data-label="When">
                <span className="block">{r.when}</span>
                <span className="block text-xs text-muted-foreground">{r.ago}</span>
              </td>
              <td className={`${td} ${stackCaption}`} data-label="Method">
                {r.success ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Check aria-hidden className="size-4 shrink-0 text-[var(--success)]" strokeWidth={2} />
                    {r.method}
                  </span>
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-x-1.5">
                    <X aria-hidden className="size-4 shrink-0 text-clay" strokeWidth={2} />
                    {r.method}
                    <span className="font-medium text-clay">Wrong Code</span>
                  </span>
                )}
              </td>
              <td className={`${td} ${stackCaption}`} data-label="Device and Browser">
                <span className="inline-flex items-center gap-2">
                  <DeviceIcon type={r.deviceType} />
                  {r.device}
                </span>
              </td>
              <td className={`${td} ${stackCaption}`} data-label="Location">
                {r.location}
              </td>
              <td className={`${td} ${stackCaption}`} data-label="IP Address">
                {r.ip ?? <span className="text-muted-foreground">Not recorded</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
