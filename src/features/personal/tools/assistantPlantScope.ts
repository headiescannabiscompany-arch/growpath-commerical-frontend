const MAX_PLANTS = 30;

function normalized(value: string) {
  // Keep names the API treats as duplicates together before applying the 30-plant limit.
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

// Treat user-entered names as literal text. A number in "Roma 12" must not match "Roma 120".
function mentions(question: string, label: string) {
  if (!label) return false;
  const part = (c: string) => /[a-z0-9_-]/.test(c) || c.toUpperCase() !== c.toLowerCase();
  for (let at = question.indexOf(label); at >= 0; at = question.indexOf(label, at + 1)) {
    if (!part(question.charAt(at - 1)) && !part(question.charAt(at + label.length))) {
      return true;
    }
  }
  return false;
}

/** Keep named plants in the existing request budget. The API decides which records answer the question. */
export function assistantPlantScope<T extends { growId?: unknown; name?: unknown }>(
  rows: T[],
  growId: string,
  question: string,
  allowHarvestRecords: boolean
): T[] {
  const first = rows.slice(0, MAX_PLANTS);
  if (!allowHarvestRecords || !growId || rows.length <= MAX_PLANTS) return first;
  const text = normalized(question);
  const direct = /^how much did (?:i|we) harvest from [^?!]+\??$/i.test(text);
  const recorded = /\b(?:harvest\w*|manicure|picked|picking|yield|lifecycle)\b/i.test(text) &&
    /\b(?:record\w*|weight\w*|weigh\w*|grams?|g|kg|oz|lbs?|quantity|count\w*|partial|whole|lifecycle|sav\w*|fresh|dry|dried|active)\b/i.test(text);
  if (!direct && !recorded) return first;

  const named: T[] = [];
  const other: T[] = [];
  for (const row of rows) {
    if (row?.growId === growId && typeof row.name === "string" && mentions(text, normalized(row.name))) {
      named.push(row);
      // A truncated set of identical names could look like a complete history.
      if (named.length > MAX_PLANTS) return [];
    } else if (other.length < MAX_PLANTS) {
      other.push(row);
    }
  }
  return named.concat(other.slice(0, MAX_PLANTS - named.length));
}
