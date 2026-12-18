import { EmptyState, Pill, stackBody, stackCaption, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import type { SignInRow } from "@/lib/team/view";
import { DeviceIcon } from "./device-icon";

const th = "px-6 py-3 text-left text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground first:pl-6 sm:first:pl-8";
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
        <thead className={`bg-muted/40 ${stackHead}`}>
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
                <span className="flex flex-wrap items-center gap-2">
                  {r.method}
                  {r.success ? null : <Pill tone="warn">Wrong Code</Pill>}
                </span>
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
              <td className={`${td} ${stackCaption} tabular-nums text-muted-foreground`} data-label="IP Address">
                {r.ip ?? "Not recorded"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
