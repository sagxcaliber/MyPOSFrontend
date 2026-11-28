/** "paneer BUTTER masala" -> "Paneer Butter Masala". Keeps trailing spaces so it is safe to apply while typing. */
export function toTitleCase(text: string): string {
  return text.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_m, before: string, letter: string) => before + letter.toUpperCase());
}
