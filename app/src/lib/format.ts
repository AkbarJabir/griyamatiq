const rupiah = new Intl.NumberFormat("id-ID");

/** 850000000 → "Rp 850.000.000" */
export function formatRupiah(value: number): string {
  return `Rp ${rupiah.format(value)}`;
}

/** 850000000 → "Rp 850 jt", 5200000 → "Rp 5,2 jt", 1500000000 → "Rp 1,5 M" */
export function formatRupiahShort(value: number): string {
  if (value >= 1_000_000_000) return `Rp ${rupiah.format(value / 1_000_000_000)} M`;
  if (value >= 1_000_000) return `Rp ${rupiah.format(value / 1_000_000)} jt`;
  return formatRupiah(value);
}
