/**
 * The three plans: what the "Advertise" page shows and the coupon and
 * photo limits the database enforces. Both come from one place, the
 * `plans` site setting edited on Admin → Plans & pricing, so the page can
 * never promise something the software does not do.
 *
 * If the setting is missing (migration 0011 not run yet) or a field is
 * blank, the values below are used. They are exactly what the site showed
 * before the setting existed.
 */

export type TierKey = 'standard' | 'pro' | 'premium';
export const TIER_KEYS: TierKey[] = ['standard', 'pro', 'premium'];

export interface Plan {
  key: TierKey;
  name: string;
  price: string;
  per: string;
  highlight: boolean;
  features: string[];
  deal_limit: number;
  gallery_limit: number;
}

export interface PlansConfig {
  headline: string;
  intro: string;
  promo: { text: string; ends_at: string | null };
  tiers: Plan[];
}

export const DEAL_LIMIT_MAX = 50;
export const GALLERY_LIMIT_MAX = 100;

export const DEFAULT_PLANS: PlansConfig = {
  headline: 'Get in front of local customers',
  intro:
    'Pocket Perks is where people around here look for a deal. Put your offer on it, and every month we send you a plain report of what actually happened: how many people saw it, how many tapped Call, how many asked for directions.',
  promo: { text: '', ends_at: null },
  tiers: [
    {
      key: 'standard', name: 'Standard', price: '$59', per: 'per month', highlight: false,
      deal_limit: 2, gallery_limit: 1,
      features: [
        'Business profile page with hours, phone, address and directions',
        'Photo on every deal card',
        'Listed in search and category browsing',
        'Shareable link for each deal',
      ],
    },
    {
      key: 'pro', name: 'Pro', price: '$89', per: 'per month', highlight: true,
      deal_limit: 3, gallery_limit: 3,
      features: [
        'Everything in Standard',
        'Tagline on your profile and cards',
        'Shown in "More local businesses" on other profiles',
        'Included in the weekly email',
        'Social media links on your profile',
      ],
    },
    {
      key: 'premium', name: 'Premium', price: '$119', per: 'per month', highlight: false,
      deal_limit: 3, gallery_limit: 9,
      features: [
        'Everything in Pro',
        'Featured badge on your business card',
        'A place in the featured carousel on your town’s page',
        'Priority position in browsing',
        'Top placement in the weekly email',
      ],
    },
  ],
};

const text = (value: unknown, fallback: string, max: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;

const whole = (value: unknown, fallback: number, max: number) => {
  const n = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
};

/** The saved setting merged over the defaults, field by field. */
export function resolvePlans(raw: unknown): PlansConfig {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const savedTiers: Record<string, any>[] = Array.isArray(saved.tiers) ? saved.tiers : [];
  const promo = (saved.promo && typeof saved.promo === 'object' ? saved.promo : {}) as Record<string, unknown>;

  return {
    headline: text(saved.headline, DEFAULT_PLANS.headline, 120),
    intro: text(saved.intro, DEFAULT_PLANS.intro, 600),
    promo: {
      text: typeof promo.text === 'string' ? promo.text.trim().slice(0, 200) : '',
      ends_at: typeof promo.ends_at === 'string' && promo.ends_at ? promo.ends_at : null,
    },
    tiers: DEFAULT_PLANS.tiers.map((base) => {
      const s = savedTiers.find((t) => t && t.key === base.key) ?? {};
      const features = Array.isArray(s.features)
        ? s.features.filter((f: unknown) => typeof f === 'string' && f.trim()).map((f: string) => f.trim().slice(0, 140)).slice(0, 15)
        : base.features;
      return {
        key: base.key,
        name: text(s.name, base.name, 40),
        price: text(s.price, base.price, 20),
        per: typeof s.per === 'string' ? s.per.trim().slice(0, 30) : base.per,
        highlight: typeof s.highlight === 'boolean' ? s.highlight : base.highlight,
        features,
        deal_limit: whole(s.deal_limit, base.deal_limit, DEAL_LIMIT_MAX),
        gallery_limit: whole(s.gallery_limit, base.gallery_limit, GALLERY_LIMIT_MAX),
      };
    }),
  };
}

export function planFor(plans: PlansConfig, tier: string | null | undefined): Plan {
  return plans.tiers.find((t) => t.key === tier) ?? plans.tiers[0];
}

/** The lines every plan card starts with, written from the enforced limits. */
export function limitLines(plan: Plan): string[] {
  return [
    `Up to ${plan.deal_limit} live ${plan.deal_limit === 1 ? 'deal' : 'deals'} at a time`,
    plan.gallery_limit > 0
      ? `${plan.gallery_limit} ${plan.gallery_limit === 1 ? 'photo' : 'photos'} in your page’s gallery`
      : '',
  ].filter(Boolean);
}

/** Is the promotion showing right now? */
export function promoLive(plans: PlansConfig, now = new Date()): boolean {
  if (!plans.promo.text) return false;
  if (!plans.promo.ends_at) return true;
  const end = Date.parse(plans.promo.ends_at);
  return Number.isNaN(end) || end > now.getTime();
}
