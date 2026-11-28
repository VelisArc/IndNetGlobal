export function formatINR(amount: number): string {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(1)}K`;
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}

export function formatDate(date: string | Date): string {
  return new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Format JSON numeric values safely; SQL decimal columns may arrive as strings. */
export function formatDecimal(
  value: unknown,
  fractionDigits = 1,
  fallback = 'N/A',
): string {
  if (value === null || value === undefined || value === '') return fallback;
  const numericValue = Number(value);
  return Number.isFinite(numericValue)
    ? numericValue.toFixed(fractionDigits)
    : fallback;
}

export function formatTime(date: string | Date): string {
  return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

type ClassValue = string | number | false | null | undefined | ClassValue[] | Record<string, unknown>;

export function cn(...classes: ClassValue[]): string {
  const flattened: string[] = [];
  const add = (value: ClassValue): void => {
    if (!value) return;
    if (typeof value === 'string' || typeof value === 'number') {
      flattened.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    if (typeof value === 'object') {
      for (const [name, enabled] of Object.entries(value)) {
        if (enabled) flattened.push(name);
      }
    }
  };
  classes.forEach(add);
  return flattened.join(' ');
}

export function getAvatarGradient(firstName?: string, lastName?: string): string {
  const f = (firstName || '').trim();
  const l = (lastName || '').trim();
  const name = `${f} ${l}`.trim() || 'User';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const gradients = [
    'bg-gradient-to-br from-blue-600 to-indigo-600 text-white',
    'bg-gradient-to-br from-indigo-500 to-purple-600 text-white',
    'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
    'bg-gradient-to-br from-rose-500 to-pink-600 text-white',
    'bg-gradient-to-br from-amber-500 to-orange-600 text-white',
  ];
  return gradients[Math.abs(hash) % gradients.length];
}

export function formatProductPrice(price: number | string, currency: string = 'INR'): string {
  const symbols: Record<string, string> = {
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    AED: 'AED ',
    JPY: '¥',
    CNY: '¥',
    CAD: 'CA$',
    AUD: 'A$',
    SGD: 'S$',
  };
  const symbol = symbols[currency.toUpperCase()] || `${currency} `;
  const formattedPrice = Number(price || 0).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formattedPrice}`;
}

export function getFullImageUrl(url?: string | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://api.indnet.in/api/v1'
      : 'http://localhost:3001/api/v1');
  const backendBaseUrl = apiBaseUrl.replace('/api/v1', '');
  const cleanUrl = url.startsWith('/') ? url : `/${url}`;
  return `${backendBaseUrl}${cleanUrl}`;
}
