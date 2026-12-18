import { z } from "zod";
import { emailField } from "./auth";

export const teamRoles = [
  { value: "designer", label: "Designer" },
  { value: "studio_admin", label: "Studio Admin" },
] as const;
const role = z.enum(["designer", "studio_admin"], "Choose a role");

export const teamInviteSchema = z.object({
  name: z.string().trim().min(2, "Enter their name").max(120, "Keep the name under 120 characters"),
  email: emailField,
  role,
});
export type TeamInviteInput = z.infer<typeof teamInviteSchema>;
export const teamRoleSchema = role;

export const memberNameSchema = z.string().trim().min(2, "Enter their name").max(120, "Keep the name under 120 characters");
