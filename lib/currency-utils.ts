import { useSettingsStore } from "@/store/useSettingsStore";
import { useCallback } from "react";

export const fetchExchangeRate = async (targetCurrency: string): Promise<number> => {
  if (targetCurrency === "IDR") return 1.0;
  try {
    const res = await fetch("https://api.exchangerate-api.com/v4/latest/IDR");
    const data = await res.json();
    return data.rates[targetCurrency] || 1.0;
  } catch (error) {
    console.error("Failed to fetch exchange rate", error);
    return useSettingsStore.getState().exchangeRate;
  }
};

export const formatCurrency = (amount: number): string => {
  const { displayCurrency, exchangeRate } = useSettingsStore.getState();
  const convertedAmount = amount * exchangeRate;

  const formattedNumber = new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
    maximumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
  }).format(convertedAmount);

  const symbol = displayCurrency === "USD" ? "$" : displayCurrency === "EUR" ? "€" : "Rp";
  return `${symbol}${formattedNumber}`;
};

export const useCurrencyFormatter = () => {
  const displayCurrency = useSettingsStore((state) => state.displayCurrency);
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);

  return useCallback(
    (amount: number): string => {
      const convertedAmount = amount * exchangeRate;
      const formattedNumber = new Intl.NumberFormat("id-ID", {
        minimumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
        maximumFractionDigits: displayCurrency === "IDR" ? 0 : 2,
      }).format(convertedAmount);

      const symbol = displayCurrency === "USD" ? "$" : displayCurrency === "EUR" ? "€" : "Rp";
      return `${symbol}${formattedNumber}`;
    },
    [displayCurrency, exchangeRate],
  );
};
