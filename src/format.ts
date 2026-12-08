const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
const number = new Intl.NumberFormat('zh-CN');
const percentage = new Intl.NumberFormat('zh-CN', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (value: number | null | undefined) => value == null ? '—' : currency.format(value);
export const count = (value: number) => number.format(value);
export const percent = (value: number | null | undefined) => value == null ? '—' : percentage.format(value);
export const decimal = (value: number | null | undefined, digits = 2) =>
  value == null ? '—' : value.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const clockTime = (iso: string | null) => iso ? new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short',
}).format(new Date(iso)) : '尚未备份';
