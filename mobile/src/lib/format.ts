export function formatVnd(amount: string | number): string {
  if (typeof amount === 'string' && /^-?(0|[1-9]\d*)$/.test(amount)) {
    return `${amount.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
  }
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num)) return `${amount}đ`;
  return `${num.toLocaleString('vi-VN')}đ`;
}
