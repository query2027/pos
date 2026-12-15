export function completedFields(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const start = text.indexOf("{");
  if (start < 0) return out;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let from = start + 1;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") depth++;
    else if (ch === "}" || ch === "]") {
      depth--;
      if (depth === 0) {
        take(text.slice(from, i), out);
        break;
      }
    } else if (ch === "," && depth === 1) {
      take(text.slice(from, i), out);
      from = i + 1;
    }
  }
  return out;
}

function take(pair: string, out: Record<string, unknown>) {
  if (!pair.trim()) return;
  try {
    const one = JSON.parse(`{${pair}}`) as Record<string, unknown>;
    for (const k of Object.keys(one)) out[k] = one[k];
  } catch {}
}
