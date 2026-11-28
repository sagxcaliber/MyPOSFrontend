/** YYYY-MM-DD in the device's local time zone. (`toISOString()` is UTC and gives the previous day for IST before 5:30 am.) */
export function toLocalISODate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
