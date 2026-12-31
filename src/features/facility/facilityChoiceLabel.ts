// UI-only reference shared by the authorized chooser, restored selection and manual preview.
// A symbol keeps the reference out of JSON and prevents an API field supplying the hint.
const reference = Symbol("facilityChoice");
type Choice = { id: string; name: string; [reference]?: string };

export function labelFacilityChoices<T extends Choice>(rows: T[]): T[] {
  const normalize = (name: string) => String(name ?? "").trim().normalize("NFC").toLowerCase();
  const groups = new Map<string, Set<string>>();
  for (const { id, name } of rows) {
    const key = normalize(name);
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key)!.add(id);
  }
  return rows.map((row) => {
    const ids = groups.get(normalize(row.name))!;
    if (ids.size < 2 || !/^[A-Za-z0-9:_-]+$/.test(row.id)) return row;
    // Extend past six characters if another authorized site has the same suffix.
    let n = 6;
    const other = Array.from(ids).filter(id => id !== row.id);
    while (n < row.id.length && other.some(id => id.endsWith(row.id.slice(-n)))) n++;
    return { ...row, [reference]: row.id.slice(-n) };
  });
}

export function facilityChoiceLabel(row: Choice) {
  const name = row.name.trim();
  return row[reference] ? name + " (workspace " + row[reference] + ")" : name;
}
