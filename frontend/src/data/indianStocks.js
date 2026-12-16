import nseStocks from './nse_stocks.json';

const INDIAN_INDICES = [
  "NIFTY 50", "SENSEX", "NIFTY BANK", "NIFTY IT", "NIFTY AUTO",
  "NIFTY PHARMA", "NIFTY FMCG", "NIFTY FIN SERVICE", "NIFTY METAL",
  "NIFTY NEXT 50", "NIFTY 500", "NIFTY MIDCAP 100", "NIFTY SMALLCAP 100", "INDIA VIX"
];

// Official NSE-listed equities (2,651 companies) + major Indian indices
export const INDIAN_STOCKS = Array.from(new Set([...nseStocks, ...INDIAN_INDICES])).sort();

const GLOBAL_COMPANIES = [
  "Apple", "Microsoft", "Alphabet (Google)", "Amazon", "NVIDIA", "Meta Platforms",
  "Tesla", "Netflix", "Adobe", "Salesforce", "AMD", "Intel", "Qualcomm",
  "JPMorgan Chase", "Goldman Sachs", "Morgan Stanley", "Visa", "Mastercard", "PayPal",
  "Berkshire Hathaway", "Walmart", "Coca-Cola", "PepsiCo", "Johnson & Johnson", "Pfizer",
  "Samsung Electronics", "TSMC", "Toyota", "Sony", "Alibaba", "ASML"
];

export const GLOBAL_AND_INDIAN_COMPANIES = Array.from(
  new Set([...INDIAN_STOCKS, ...GLOBAL_COMPANIES])
).sort();
