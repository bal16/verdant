export const formatCurrency = (
  amount: number,
  currencyCode: string = "IDR",
): string => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
};
