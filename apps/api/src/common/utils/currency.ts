/**
 * Formats a number as a currency string with the Naira sign (₦) and thousands separators.
 * @param amount The numerical value to format.
 * @returns A string in the format "₦1,000.00" or "₦1,000" if no decimals.
 */
export function formatCurrency(amount: number): string {
  return '₦' + amount.toLocaleString('en-NG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
