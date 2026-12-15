const WARNING_PATTERNS: [RegExp, string, string[]][] = [
  [
    /^This UTR was already used for a payment on (.+)\. It may be a duplicate\.$/,
    "This UTR was already used for a payment on {date}. It may be a duplicate.",
    ["date"],
  ],
  [/^Paid to (\S+), not your UPI ID (\S+)\.$/, "Paid to {payee}, not your UPI ID {upi}.", ["payee", "upi"]],
  [/^(₹[\d,]+) is more than the (₹[\d,]+) due now\.$/, "{amount} is more than the {due} due now.", ["amount", "due"]],
];

export function proofWarningText(w: string, t: (text: string, vars?: Record<string, string>) => string): string {
  for (const [re, key, names] of WARNING_PATTERNS) {
    const m = re.exec(w);
    if (m) return t(key, Object.fromEntries(names.map((n, i) => [n, m[i + 1]])));
  }
  return t(w);
}
