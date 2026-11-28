/**
 * Short code suggested from an item name: the initials of its words ("Paneer Butter Masala" -> "PBM"),
 * or the first three letters of a single word ("Chai" -> "CHA"). If another item already uses the code,
 * a number is added ("PBM2") so quick-search codes stay distinct.
 */
export function suggestShortCode(name: string, existingCodes: (string | null | undefined)[]): string {
  const words = name.toUpperCase().split(/\s+/).map((w) => w.replace(/[^A-Z0-9]/g, '')).filter(Boolean);
  if (words.length === 0) return '';

  const base = words.length >= 2 ? words.map((w) => w[0]).join('').slice(0, 4) : words[0].slice(0, 3);
  const taken = new Set(existingCodes.filter(Boolean).map((c) => String(c).toUpperCase()));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 100; n++) {
    if (!taken.has(`${base}${n}`)) return `${base}${n}`;
  }
  return base;
}
