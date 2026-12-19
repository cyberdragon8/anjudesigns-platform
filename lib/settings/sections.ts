import { can, type Action, type Actor } from "@/lib/auth/permissions";

// The studio's settings, in the order the Settings tab bar lists them, with who may change each. A person's own
// pages (Security, Notifications, Web Clipper) are not here: they live in the account menu.

export type SettingsSectionKey = "team" | "templates" | "branding" | "proposals" | "email" | "accounting" | "assistant";

export const settingsSections: { key: SettingsSectionKey; label: string; href: string; group: string; permission: Action }[] = [
  { key: "team", label: "Team", href: "/settings/team", group: "Studio", permission: "studio.manage_team" },
  { key: "templates", label: "Project Templates", href: "/settings/project-templates", group: "Studio", permission: "studio.manage_team" },
  { key: "branding", label: "Branding", href: "/settings/branding", group: "Studio", permission: "studio.manage_branding" },
  { key: "proposals", label: "Proposals", href: "/settings/proposals", group: "Clients", permission: "studio.manage_pricing_policy" },
  { key: "email", label: "Email", href: "/settings/email", group: "Clients", permission: "projects.manage" },
  { key: "accounting", label: "Accounting", href: "/settings/accounting", group: "Money", permission: "studio.manage_accounting" },
  { key: "assistant", label: "Assistant", href: "/settings/assistant", group: "Studio", permission: "studio.manage_team" },
];

/** The settings sections this person may open, in order. Clients get none. */
export function settingsFor(actor: Actor & { role?: string | null }): SettingsSectionKey[] {
  if (actor.role === "client") return [];
  return settingsSections.filter((s) => can(actor, s.permission)).map((s) => s.key);
}
