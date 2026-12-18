import { z } from "zod";
import { destinations, eventKinds, eventStatuses, isIsoDay, isTime } from "@/lib/deliveries/calendar";
import { claimStatuses, conditions } from "@/lib/deliveries/receiving";
import { parseMoney } from "@/lib/pricing/money";
import { emailField } from "./auth";

// Shared by the forms and the server actions, so both check the same things and say the same words.

const optionalDate = (message = "Enter a date") => z.string().trim().refine((v) => v === "" || isIsoDay(v), message);
const requiredDate = (message: string) => z.string().trim().refine(isIsoDay, message);
const optionalTime = z.string().trim().refine((v) => v === "" || isTime(v), "Enter a time, such as 09:30");
const shortText = (max: number, label: string) => z.string().trim().max(max, `Keep ${label} under ${max} characters`);
const optionalMoney = z.string().trim().refine((v) => v === "" || parseMoney(v) != null, "Enter an amount in dollars, such as 2500");
const percent = (message: string) => z.string().trim().refine((v) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && Number(v) >= 0 && Number(v) <= 100, message);
const optionalEmail = z.string().trim().max(254, "That email address is too long").refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address, like name@example.com");

export const percentToBps = (value: string) => Math.round(Number(value) * 100);
export const moneyOrZero = (value: string) => parseMoney(value) ?? 0;

const windowOrder = (from: string, to: string) => !from || !to || !isTime(from) || !isTime(to) || to > from;

// The dates on one order line.
export const lineDatesSchema = z
  .object({
    expectedShipDate: optionalDate(),
    expectedDeliveryDate: optionalDate(),
    // Why the expected delivery date moved, kept with the history.
    etaReason: shortText(300, "the reason"),
    destination: z.enum(destinations, "Choose where it is going"),
    destinationAddress: shortText(300, "the address"),
    bookedDate: optionalDate(),
    bookedFrom: optionalTime,
    bookedTo: optionalTime,
  })
  .refine((v) => windowOrder(v.bookedFrom, v.bookedTo), { path: ["bookedTo"], message: "The end of the window must be after the start" })
  .refine((v) => v.bookedDate !== "" || (v.bookedFrom === "" && v.bookedTo === ""), { path: ["bookedDate"], message: "Enter the booked date for this time window" });
export type LineDatesInput = z.infer<typeof lineDatesSchema>;

export const eventSchema = z
  .object({
    kind: z.enum(eventKinds, "Choose the kind of event"),
    title: z.string().trim().min(2, "Enter a short title").max(120, "Keep the title under 120 characters"),
    eventDate: requiredDate("Enter the date"),
    startTime: optionalTime,
    endTime: optionalTime,
    location: shortText(300, "the address"),
    notes: shortText(2000, "the notes"),
    responsibleUserId: z.string().trim().max(100),
    status: z.enum(eventStatuses, "Choose a status"),
    tradeName: shortText(120, "the name"),
    tradeCompany: shortText(120, "the company"),
    tradeEmail: optionalEmail,
    tradePhone: shortText(40, "the phone number"),
  })
  .refine((v) => windowOrder(v.startTime, v.endTime), { path: ["endTime"], message: "The end time must be after the start" })
  .refine((v) => v.endTime === "" || v.startTime !== "", { path: ["startTime"], message: "Enter a start time as well" });
export type EventInput = z.infer<typeof eventSchema>;
export const emptyEvent: EventInput = { kind: "delivery", title: "", eventDate: "", startTime: "", endTime: "", location: "", notes: "", responsibleUserId: "", status: "planned", tradeName: "", tradeCompany: "", tradeEmail: "", tradePhone: "" };

// Emailing a booking to a trade, or a delivery notice to the client.
export const eventEmailSchema = z.object({
  audience: z.enum(["trade", "client"]),
  toEmail: emailField,
  message: shortText(2000, "the message"),
});
export type EventEmailInput = z.infer<typeof eventEmailSchema>;

export const MAX_RECEIPT_PHOTOS = 8;

export const receiptSchema = z
  .object({
    quantity: z.string().trim().refine((v) => /^\d{1,5}$/.test(v) && Number(v) >= 1, "Enter how many arrived"),
    receivedOn: requiredDate("Enter the date it arrived"),
    location: z.enum(destinations, "Choose where it was received"),
    condition: z.enum(conditions, "Choose the condition"),
    notes: shortText(1000, "the notes"),
    // Pathnames of photos already uploaded to the private store.
    photos: z.array(z.string().min(1).max(600)).max(MAX_RECEIPT_PHOTOS, `Add up to ${MAX_RECEIPT_PHOTOS} photos`),
  })
  .refine((v) => v.condition === "good" || v.notes.length >= 5, { path: ["notes"], message: "Describe what is wrong, for the claim" });
export type ReceiptInput = z.infer<typeof receiptSchema>;

export const claimEmailSchema = z.object({
  toEmail: emailField,
  subject: z.string().trim().min(3, "Enter a subject").max(200, "Keep the subject under 200 characters"),
  body: z.string().trim().min(20, "Write the message, at least a sentence").max(8000, "Keep the message under 8,000 characters"),
});
export type ClaimEmailInput = z.infer<typeof claimEmailSchema>;

export const claimUpdateSchema = z.object({
  status: z.enum(claimStatuses, "Choose a status"),
  description: z.string().trim().min(5, "Describe what is wrong").max(1000, "Keep the description under 1,000 characters"),
});
export type ClaimUpdateInput = z.infer<typeof claimUpdateSchema>;

// What the supplier needs paid on a purchase order, and what has been paid.
export const depositSchema = z
  .object({
    customOrder: z.boolean(),
    depositKind: z.enum(["percent", "amount"]),
    depositPercent: z.string().trim(),
    depositAmount: z.string().trim(),
    depositPaid: optionalMoney,
    depositPaidOn: optionalDate("Enter the date the deposit was paid"),
    depositReference: shortText(100, "the reference"),
    depositBillId: z.string().trim().refine((v) => v === "" || z.uuid().safeParse(v).success, "Choose a bill"),
    balanceDueWhen: z.enum(["before_dispatch", "on_delivery"], "Choose when the balance is due"),
    balanceDueDate: optionalDate(),
    balancePaid: optionalMoney,
    balancePaidOn: optionalDate("Enter the date the balance was paid"),
    balanceReference: shortText(100, "the reference"),
  })
  .superRefine((v, ctx) => {
    if (v.depositKind === "percent" && !(/^\d{1,3}(\.\d{1,2})?$/.test(v.depositPercent) && Number(v.depositPercent) <= 100)) ctx.addIssue({ code: "custom", path: ["depositPercent"], message: "Enter a percentage from 0 to 100" });
    if (v.depositKind === "amount" && parseMoney(v.depositAmount) == null) ctx.addIssue({ code: "custom", path: ["depositAmount"], message: "Enter an amount in dollars, such as 2500" });
    if (moneyOrZero(v.depositPaid) > 0 && v.depositPaidOn === "") ctx.addIssue({ code: "custom", path: ["depositPaidOn"], message: "Enter the date the deposit was paid" });
    if (moneyOrZero(v.balancePaid) > 0 && v.balancePaidOn === "") ctx.addIssue({ code: "custom", path: ["balancePaidOn"], message: "Enter the date the balance was paid" });
  });
export type DepositInput = z.infer<typeof depositSchema>;

// Ordering before the client has paid their share needs a reason, which is kept with the name of whoever allowed it.
export const overrideSchema = z.object({ reason: z.string().trim().min(5, "Say why this order can go ahead").max(500, "Keep the reason under 500 characters") });
export type OverrideInput = z.infer<typeof overrideSchema>;

export const deliverySettingsSchema = z.object({
  customDepositPercent: percent("Enter a percentage from 0 to 100"),
  standardDepositPercent: percent("Enter a percentage from 0 to 100"),
  clientSharePercent: percent("Enter a percentage from 0 to 100"),
});
export type DeliverySettingsInput = z.infer<typeof deliverySettingsSchema>;
