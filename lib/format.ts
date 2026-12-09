export const num = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('en-IN').format(n));

export function ago(iso: string | null | undefined) {
  if (!iso) return '—';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export const PLATFORM_LABEL: Record<string, string> = {
  wordpress: 'WordPress',
  'nextjs-headless': 'Next.js + WP',
  nextjs: 'Next.js',
  shopify: 'Shopify',
  other: 'Other',
};
