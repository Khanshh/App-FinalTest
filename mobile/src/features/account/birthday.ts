/** Accept a display date or a date already returned by the profile API. */
export function parseBirthday(value: string): string | undefined {
  const iso = value.trim().replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
  const date = new Date(iso + 'T00:00:00Z');
  if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso + 'T')) return iso;
}
