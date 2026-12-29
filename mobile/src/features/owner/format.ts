export function formatVndInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatVnd(value: string): string {
  return `${formatVndInput(value) || '0'}đ`;
}
