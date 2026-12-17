import nseStocks from './nse_stocks.json';

// Official NSE-listed equities (2,651 companies from NSE EQUITY_L.csv)
export const INDIAN_STOCKS = nseStocks;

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
