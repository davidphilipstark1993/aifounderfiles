// The paid services (src/data/services.json): prices, copy and optional checkout links all live in that file.
import data from '../data/services.json';

export interface ServiceTier {
  slug: string;
  name: string;
  shortName: string;
  price: number;
  priceNote: string;
  badge: string;
  recommended: boolean;
  summary: string;
  includesFrom: string;
  includes: string[];
  delivery: string;
  /** Empty until there is a checkout: the button then opens the enquiry form instead. */
  checkoutUrl?: string;
}

export const SERVICES = data;
export const SERVICE_TIERS: ServiceTier[] = data.tiers;

export const formatPrice = (n: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: data.currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

/** Where a tier's button goes. A checkout link must be https, so a typo fails the build instead of going live. */
export function serviceAction(tier: Pick<ServiceTier, 'slug' | 'checkoutUrl'>): { href: string; label: string } {
  const url = tier.checkoutUrl?.trim();
  if (!url) return { href: `/contact/?service=${tier.slug}#enquiry-title`, label: 'Ask about this' };
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') throw new Error(`services.json: checkoutUrl for ${tier.slug} must be a full https:// address`);
  return { href: url, label: 'Book this' };
}
