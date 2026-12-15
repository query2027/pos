// Plain-text formatting shared by the browser, the API and the PDF renderers. Keep this file free of
// locale state, the DOM and Node APIs so every runtime (and `node --test`) can import it directly.

export const DAY_MS = 86_400_000;

export const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Whole rupees with Indian digit grouping: 125000 → "₹1,25,000". */
export const rupees = (n: number | null | undefined) => `₹${INR.format(n ?? 0)}`;

/** 1 → "1st", 2 → "2nd", 11 → "11th", 23 → "23rd". */
export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"],
    v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Whole days from one ISO date to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

const HONORIFIC = /^(mr|mrs|ms|miss|mx|dr|prof|shri|sri|smt|kum|km|m\/s|messrs)\.?$/i;

/** The name to greet someone by, skipping titles: "Smt. Asha Rao" → "Asha". */
export const firstName = (n: string) => {
  const words = (n || "").split(/[\s&]+/).filter(Boolean);
  return words.find((w) => !HONORIFIC.test(w)) ?? words[0] ?? "";
};
