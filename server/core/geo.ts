export interface RequestGeo {
  city?: unknown;
  region?: unknown;
  country?: unknown;
}

const MAX = 80;
const part = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 40) : "");

let countries: Intl.DisplayNames | null | undefined;
function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code) || code === "XX" || code === "T1") return "";
  if (countries === undefined) {
    try {
      countries = new Intl.DisplayNames(["en"], { type: "region" });
    } catch {
      countries = null;
    }
  }
  return countries?.of(code) ?? code;
}

export function locationLabel(cf: RequestGeo | null | undefined): string {
  if (!cf) return "";
  const country = countryName(part(cf.country).toUpperCase());
  const place = part(cf.city) || part(cf.region);
  return [place, country]
    .filter(Boolean)
    .filter((v, i, all) => all.indexOf(v) === i)
    .join(", ")
    .slice(0, MAX);
}
