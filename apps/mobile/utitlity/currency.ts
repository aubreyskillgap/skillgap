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
