/**
 * Category metadata — ported from prototype CATEGORY_META.
 *
 * This is the authoritative list of categories and their groupings.
 * The evaluation service and UI both reference this module.
 */

export const BUSINESS_CATEGORIES = [
  "Flights / long-distance travel",
  "Lodging",
  "Local transit",
  "Coworking / office space",
  "Business meals",
  "Devices / equipment",
  "Software / SaaS",
  "Phone / internet",
  "Supplies / office",
  "Payment processing / platform fees",
  "Professional services",
  "Home office",
  "Other business expense",
] as const;

export const ITEMIZED_CATEGORIES = [
  "Charitable giving",
  "Medical / dental",
  "State / local taxes paid",
  "Mortgage interest",
  "Real estate tax",
  "Casualty loss",
] as const;

export const ALL_CATEGORIES = [
  ...BUSINESS_CATEGORIES,
  ...ITEMIZED_CATEGORIES,
  "Personal / nondeductible",
] as const;

export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];
export type ItemizedCategory = (typeof ITEMIZED_CATEGORIES)[number];
export type Category = (typeof ALL_CATEGORIES)[number];

export const CATEGORY_META: Record<
  string,
  { readonly group: string; readonly scheduleC?: string }
> = {
  "Flights / long-distance travel": {
    group: "business",
    scheduleC: "travel",
  },
  Lodging: { group: "business", scheduleC: "travel" },
  "Local transit": { group: "business", scheduleC: "travel" },
  "Coworking / office space": {
    group: "business",
    scheduleC: "rent_lease_other_business_property",
  },
  "Business meals": { group: "business", scheduleC: "deductible_meals" },
  "Devices / equipment": {
    group: "business",
    scheduleC: "depreciation_or_section179",
  },
  "Software / SaaS": { group: "business", scheduleC: "other_expenses" },
  "Phone / internet": { group: "business", scheduleC: "utilities" },
  "Supplies / office": { group: "business", scheduleC: "office_expense" },
  "Payment processing / platform fees": {
    group: "business",
    scheduleC: "commissions_and_fees",
  },
  "Professional services": {
    group: "business",
    scheduleC: "legal_professional_services",
  },
  "Home office": { group: "business", scheduleC: "home_office" },
  "Other business expense": {
    group: "business",
    scheduleC: "other_expenses",
  },
  "Charitable giving": { group: "itemized" },
  "Medical / dental": { group: "itemized" },
  "State / local taxes paid": { group: "itemized" },
  "Mortgage interest": { group: "itemized" },
  "Real estate tax": { group: "itemized" },
  "Casualty loss": { group: "itemized" },
  "Personal / nondeductible": { group: "excluded" },
};

export function getCategoryGroup(
  category: string,
): "business" | "itemized" | "excluded" {
  const meta = CATEGORY_META[category];
  return (meta?.group as "business" | "itemized" | "excluded") ?? "business";
}
