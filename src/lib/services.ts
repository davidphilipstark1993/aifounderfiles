// The paid services (src/data/services.json): prices, copy and optional checkout links all live in that file.
import data from '../data/services.json';

export interface ServiceTier {
  slug: string;
  /** Leave out for a service on sale. "after-build": offered only to people who have had a Build. "withdrawn": not offered; kept so old records and payments still match. */
  offer?: string;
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
  /** This tier's button goes straight to checkoutUrl, even with the site-wide directCheckout off. */
  directCheckout?: boolean;
  billing: string;
  /** The price is a starting price ("from £300"). */
  from?: boolean;
  /** The service's own page, if it has one. */
  page?: string;
}

export const SERVICES = data;
/** Every service, including withdrawn ones. Pages list OFFERED_TIERS. */
export const SERVICE_TIERS: ServiceTier[] = data.tiers;
export const OFFERED_TIERS = SERVICE_TIERS.filter((t) => !t.offer);
/** What someone can pick on an enquiry form: the services on sale, plus the Retainer for Build customers. */
export const ENQUIRY_TIERS = SERVICE_TIERS.filter((t) => t.offer !== 'withdrawn');

export const formatPrice = (n: number) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: data.currency, maximumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n);

/** "£249", or "from £300/month". */
export const tierPrice = (t: Pick<ServiceTier, 'price' | 'from' | 'billing'>) => `${t.from ? 'from ' : ''}${formatPrice(t.price)}${t.billing === 'monthly' ? '/month' : ''}`;

/**
 * Where a tier's button goes: the consultation form, unless services.json sets directCheckout for the site or that tier. Otherwise customers pay only
 * after a written scope and accepted terms, so checkout links are normally sent from an agreement, not a button. A checkout link must be https, so a typo fails the build instead of going live. */
export function serviceAction(tier: Pick<ServiceTier, 'slug' | 'checkoutUrl' | 'directCheckout'>, directCheckout: boolean = tier.directCheckout ?? data.directCheckout): { href: string; label: string } {
  const url = tier.checkoutUrl?.trim();
  if (url && (!URL.canParse(url) || new URL(url).protocol !== 'https:')) throw new Error(`services.json: checkoutUrl for ${tier.slug} must be a full https:// address`);
  if (url && directCheckout) return { href: url, label: 'Book this' };
  return { href: `/services/consultation/?service=${tier.slug}`, label: 'Ask about this' };
}
