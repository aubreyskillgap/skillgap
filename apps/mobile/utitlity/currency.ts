/**
 * Standardized currency formatting for Naira (₦).
 * Ensures consistency across the application with proper thousands separators and decimal points.
 */
export const formatNaira = (amount: number, includeDecimals = true): string => {
  if (amount === undefined || amount === null) return '₦0';
  
  // If includeDecimals is true (default), we only show them if they are not .00
  const hasDecimals = amount % 1 !== 0;
  const fractionDigits = includeDecimals && hasDecimals ? 2 : 0;

  const formatter = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

  // NumberFormat with NGN usually prepends 'NGN', so we replace it with '₦'
  return formatter.format(amount).replace('NGN', '₦').replace('NGN\u00A0', '₦');
};

/**
 * WR-06: exact withdrawal fee/net ESTIMATE, computed in integer kobo.
 *
 * The server (apps/api/src/modules/payments/payments.service.ts) is
 * authoritative: it derives fee and net from Prisma.Decimal with
 * ROUND_HALF_UP, and the withdrawal response carries the real `fee` /
 * `netAmount`. The screen used to duplicate that formula in binary float via
 * `Math.round(rawFee * 100) / 100`, which rounds any half-way value DOWN
 * (2001 at 7.5% is exactly 150.075; the float path produced 150.07), so the
 * disclosed "You receive" could disagree with the payout.
 *
 * Working in integer kobo removes the half-way hazard entirely: there is no
 * fractional binary value left to round. This matches the server exactly for
 * any commission rate with at most two decimal places, and the authoritative
 * server figure is what the success sheet displays.
 */
export const estimateWithdrawalFee = (
  gross: number,
  rate: number,
  type: "percentage" | "fixed" | string
): { fee: number; net: number } => {
  const grossKobo = Math.round((Number.isFinite(gross) ? gross : 0) * 100);
  const rateHundredths = Math.round((Number.isFinite(rate) ? rate : 0) * 100);

  // percentage: grossKobo * rate / 10000 kobo, rounded HALF UP.
  // fixed: rate * 100 kobo.
  const feeKobo =
    type === "percentage"
      ? Math.floor((grossKobo * rateHundredths + 5000) / 10000)
      : rateHundredths;

  return { fee: feeKobo / 100, net: (grossKobo - feeKobo) / 100 };
};

/**
 * Formats large numbers into a readable format with suffixes (k, M, B).
 * Useful for high-level summaries.
 */
export const formatLargeNumber = (num: number): string => {
  const format = (value: number, divisor: number, suffix: string) => {
    const floored = Math.floor((value / divisor) * 100) / 100;
    return floored.toString().replace(/\.?0+$/, "") + suffix;
  };

  if (num >= 1_000_000_000) return format(num, 1_000_000_000, "B");
  if (num >= 1_000_000) return format(num, 1_000_000, "M");
  if (num >= 1_000) return format(num, 1_000, "k");

  return num.toString();
};
