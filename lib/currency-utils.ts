import { useCallback } from "react";
import { createLogger } from "@/lib/logger";
import { type Currency, useSettingsStore } from "@/store/useSettingsStore";

const logger = createLogger("CurrencyUtils");

export type { Currency };

export const getLocale = (c: Currency): string => (c === "IDR" ? "id-ID" : "en-US");
export const getSymbol = (c: Currency): string => (c === "USD" ? "$" : c === "EUR" ? "€" : "Rp");

export const convertIdrToDisplay = (
  idrAmount: number,
  currency: Currency,
  rate: number,
): number => {
  if (currency === "IDR") return Math.round(idrAmount);
  return Math.round(idrAmount * rate * 100) / 100;
};

export const convertDisplayToIdr = (
  displayAmount: number,
  currency: Currency,
  rate: number,
): number => {
  if (currency === "IDR") return Math.round(displayAmount);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Invalid exchange rate for ${currency}: ${rate}`);
  }
  return Math.round(displayAmount / rate);
};

export const sanitizeCurrencyInput = (raw: string, currency: Currency): string => {
  if (currency === "IDR") {
    return raw.replace(/\D/g, "");
  }
  const normalized = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const [intPart = "", ...rest] = normalized.split(".");
  if (rest.length === 0) return intPart;
  const fracPart = rest.join("").slice(0, 2);
  return `${intPart}.${fracPart}`;
};

const fetchWithTimeout = async (url: string, ms = 5000): Promise<Response> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
};

export const fetchExchangeRate = async (targetCurrency: Currency): Promise<number> => {
  if (targetCurrency === "IDR") return 1.0;
  const urls = [
    `https://api.frankfurter.app/latest?from=IDR`,
    `https://api.exchangerate.host/latest?base=IDR`,
  ];
  let lastError: unknown;
  for (const url of urls) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchWithTimeout(url, 5000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const rate = data.rates?.[targetCurrency];
        if (typeof rate === "number" && isFinite(rate) && rate > 0) return rate;
        throw new Error(`Missing rate for ${targetCurrency}`);
      } catch (e) {
        lastError = e;
      }
    }
  }
  logger.error("Failed to fetch exchange rate", { err: lastError, cause: lastError });
  throw new Error("currency_update_failed", { cause: lastError });
};

// Formats an amount already in display units; the animated balance interpolates in display units and formats each frame through this helper.
export const formatDisplayAmount = (displayAmount: number, currency: Currency): string => {
  const formattedNumber = new Intl.NumberFormat(getLocale(currency), {
    minimumFractionDigits: currency === "IDR" ? 0 : 2,
    maximumFractionDigits: currency === "IDR" ? 0 : 2,
  }).format(displayAmount);
  return `${getSymbol(currency)}${formattedNumber}`;
};

export const formatCurrencyPure = (amount: number, currency: Currency, rate: number): string => {
  return formatDisplayAmount(convertIdrToDisplay(amount, currency, rate), currency);
};

// Deprecated compat — prefer useCurrencyFormatter or formatCurrencyPure
export const formatCurrency = (amount: number): string => {
  const { displayCurrency, exchangeRate } = useSettingsStore.getState();
  return formatCurrencyPure(amount, displayCurrency as Currency, exchangeRate);
};

export const useCurrencyFormatter = () => {
  const displayCurrency = useSettingsStore((state) => state.displayCurrency) as Currency;
  const exchangeRate = useSettingsStore((state) => state.exchangeRate);
  return useCallback(
    (amount: number): string => formatCurrencyPure(amount, displayCurrency, exchangeRate),
    [displayCurrency, exchangeRate],
  );
};
