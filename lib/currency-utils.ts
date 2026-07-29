import { useSettingsStore } from '@/store/useSettingsStore';

export const fetchExchangeRate = async (targetCurrency: string): Promise<number> => {
  if (targetCurrency === 'IDR') return 1.0;
  try {
    const res = await fetch('https://api.exchangerate-api.com/v4/latest/IDR');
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
  
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: displayCurrency,
    minimumFractionDigits: displayCurrency === 'IDR' ? 0 : 2,
    maximumFractionDigits: displayCurrency === 'IDR' ? 0 : 2,
  }).format(convertedAmount);
};
