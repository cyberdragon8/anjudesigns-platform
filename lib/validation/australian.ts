import { z } from "zod";

// Checks for Australian business details, shared by any form that asks for them.

// An ABN is 11 digits with a checksum: take 1 from the first digit, weight each digit, and the total divides by 89.
export function isValidAbn(value: string): boolean {
  const digits = value.replace(/\s+/g, "");
  if (!/^\d{11}$/.test(digits)) return false;
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const sum = digits.split("").reduce((total, d, i) => total + (Number(d) - (i === 0 ? 1 : 0)) * weights[i], 0);
  return sum % 89 === 0;
}

// "12 345 678 901".
export const formatAbn = (value: string) => {
  const d = value.replace(/\s+/g, "");
  return d.length === 11 ? `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5, 8)} ${d.slice(8)}` : value.trim();
};

// Landlines with an area code, mobiles, and 13, 1300 and 1800 numbers, with or without +61.
export function isAustralianPhone(value: string): boolean {
  const d = value.replace(/[\s()-]/g, "").replace(/^\+61/, "0");
  return /^0[23478]\d{8}$/.test(d) || /^1[38]00\d{6}$/.test(d) || /^13\d{4}$/.test(d);
}

export const abnField = z
  .string()
  .trim()
  .refine((v) => v === "" || isValidAbn(v), "Check the ABN. It is 11 digits, like 51 824 753 556");

export const auPhoneField = z
  .string()
  .trim()
  .refine((v) => v === "" || isAustralianPhone(v), "Enter an Australian number, like 07 3000 0000 or 0412 345 678");

export const optionalEmailField = z
  .string()
  .trim()
  .max(254)
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address, like hello@yourstudio.com.au");

export const websiteField = z
  .string()
  .trim()
  .max(200, "Keep this under 200 characters")
  .refine((v) => v === "" || /^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v), "Enter a web address, like yourstudio.com.au");
