export type DeliveryZoneKey = 'NEAR' | 'CITY' | 'FAR';

export const DELIVERY_ZONES: {
  key: DeliveryZoneKey;
  label: string;
  fee: number;
}[] = [
  { key: 'NEAR', label: 'Area Dekat Toko (< 2 km)', fee: 5000 },
  { key: 'CITY', label: 'Dalam Kota (2 - 5 km)', fee: 10000 },
  { key: 'FAR', label: 'Area Jauh (> 5 km)', fee: 15000 },
];

export function getDeliveryFee(
  orderType: string,
  zone: DeliveryZoneKey = 'CITY',
): number {
  if (orderType !== 'DELIVERY') return 0;
  return DELIVERY_ZONES.find((z) => z.key === zone)?.fee ?? 10000;
}

export function isValidIndonesianPhone(raw: string): boolean {
  const digits = raw.replace(/\D+/g, '');
  if (!digits) return true; // opsional jika dikosongkan
  return digits.length >= 9 && digits.length <= 15 && /^(08|628|8)/.test(digits);
}
