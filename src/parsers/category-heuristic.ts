import type { Category } from "~/lib/categories";

/**
 * Keyword-based category suggestion.
 *
 * Scans `vendor` and `description` for known patterns and returns the
 * best-matching category from the canonical list. Falls back to
 * "Other business expense" when nothing matches.
 *
 * This is intentionally a simple heuristic — it does NOT perform tax
 * classification. It only suggests a starting category for the user
 * to review.
 */

type KeywordRule = {
  readonly pattern: RegExp;
  readonly category: Category;
};

const KEYWORD_RULES: readonly KeywordRule[] = [
  // Travel
  { pattern: /\b(airline|flight|delta|united|american air|southwest|jetblue|frontier|spirit|alaska air|british air|lufthansa|air france|boarding pass)\b/i, category: "Flights / long-distance travel" },
  { pattern: /\b(hotel|marriott|hilton|hyatt|ihg|airbnb|vrbo|motel|inn|lodge|resort|booking\.com|expedia)\b/i, category: "Lodging" },
  { pattern: /\b(uber|lyft|taxi|cab|metro|subway|bus|transit|parking|toll|car\s*rental|hertz|avis|enterprise)\b/i, category: "Local transit" },

  // Workspace
  { pattern: /\b(wework|regus|coworking|co-working|office\s*space)\b/i, category: "Coworking / office space" },

  // Meals
  { pattern: /\b(restaurant|cafe|coffee|starbucks|doordash|grubhub|ubereats|uber\s*eats|postmates|lunch|dinner|breakfast|catering|bar\s*&\s*grill)\b/i, category: "Business meals" },

  // Equipment
  { pattern: /\b(apple\s*store|macbook|ipad|laptop|monitor|keyboard|mouse|camera|lens|printer|scanner|computer|electronics)\b/i, category: "Devices / equipment" },

  // Software
  { pattern: /\b(github|aws|azure|gcp|google\s*cloud|heroku|vercel|netlify|figma|notion|slack|zoom|adobe|dropbox|1password|openai|anthropic|saas|subscription|software)\b/i, category: "Software / SaaS" },

  // Telecom
  { pattern: /\b(verizon|at&t|t-mobile|comcast|xfinity|spectrum|internet|phone\s*plan|cell\s*phone|mobile\s*plan)\b/i, category: "Phone / internet" },

  // Supplies
  { pattern: /\b(staples|office\s*depot|supplies|paper|ink|toner|pens|notebooks)\b/i, category: "Supplies / office" },

  // Payment processing
  { pattern: /\b(stripe|square|paypal|braintree|merchant\s*fee|processing\s*fee|platform\s*fee)\b/i, category: "Payment processing / platform fees" },

  // Professional services
  { pattern: /\b(attorney|lawyer|legal|accountant|cpa|consultant|bookkeeper|tax\s*prep)\b/i, category: "Professional services" },

  // Charitable
  { pattern: /\b(donation|charity|charitable|nonprofit|501c3|united\s*way|red\s*cross)\b/i, category: "Charitable giving" },

  // Medical
  { pattern: /\b(doctor|dentist|medical|pharmacy|prescription|hospital|clinic|optometrist|copay|health\s*insurance)\b/i, category: "Medical / dental" },
];

export function suggestCategory(vendor: string, description: string): Category {
  const haystack = `${vendor} ${description}`;

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule.category;
    }
  }

  return "Other business expense";
}
