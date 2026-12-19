import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireContext } from "@/lib/auth/session";
import { settingsFor, settingsSections } from "@/lib/settings/sections";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Settings" };

// Settings opens at the first section this person may change, with the tab bar above it. Someone with no studio
// settings, such as a client, goes to their own Security page.
export default async function SettingsHome() {
  const ctx = await requireContext();
  const first = settingsFor({ platformRole: ctx.user.platformRole, role: ctx.role })[0];
  redirect(settingsSections.find((s) => s.key === first)?.href ?? "/settings/security");
}
