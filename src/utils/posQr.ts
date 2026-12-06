export interface PosQrPayload {
  bandId: string;
  txnId: string;
  amount: number;
  mobileNo: string;
  raw: string;
}

/**
 * Parses a POS QR payload of format:
 * BAND_ID:4799E115/TXN_ID:20EFC220F96E4884A94A8A31/AMOUNT:100/MOBILE_NO:1234567890
 */
export function parsePosQrPayload(raw: string): PosQrPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const map: Record<string, string> = {};
  for (const segment of trimmed.split("/")) {
    const sep = segment.indexOf(":");
    if (sep <= 0) continue;
    const key = segment.slice(0, sep).trim().toUpperCase();
    const val = segment.slice(sep + 1).trim();
    if (key) {
      map[key] = val;
    }
  }

  const txnId = map.TXN_ID || map.TRANSACTION_ID || "";
  const amount = Number(map.AMOUNT);
  if (!txnId || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  return {
    bandId: map.BAND_ID || "",
    txnId,
    amount,
    mobileNo: map.MOBILE_NO || "",
    raw: trimmed,
  };
}

/**
 * Normalizes a phone string to its last 10 digits for display comparison.
 */
export function last10Digits(phone?: string | null): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}
