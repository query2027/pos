import pkg from "../../package.json" with { type: "json" };

export const APP_VERSION: string = pkg.version;

type Bindings = Record<string, unknown>;
let overrides: Bindings = {};
let pagesEnv: Bindings = {};

export function usePagesEnv(values: Bindings) {
  pagesEnv = values;
}

export function setBindings(values: Bindings) {
  overrides = { ...values };
}

function raw(name: string): unknown {
  if (name in overrides) return overrides[name];
  if (typeof pagesEnv[name] === "string") return pagesEnv[name];
  return (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];
}

export function env(name: string): string | undefined {
  const v = raw(name);
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}
