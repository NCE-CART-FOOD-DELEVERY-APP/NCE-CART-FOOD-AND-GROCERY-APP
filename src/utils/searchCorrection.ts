import type { Product } from '../types';

export interface SearchCorrectionResult {
  items: Product[];
  wasCorrected: boolean;
  correctedQuery: string;
  originalQuery: string;
}

const FOOD_SYNONYMS: Record<string, string> = {
  anda: 'egg',
  ande: 'egg',
  aalu: 'aloo',
  alu: 'aloo',
  subzi: 'sabzi',
  subji: 'sabzi',
  sabji: 'sabzi',
  mithai: 'sweets',
  mithaai: 'sweets',
  curd: 'raita',
  dahi: 'raita',
  yogurt: 'raita',
  yoghurt: 'raita',
  spinach: 'palak',
  cottage: 'paneer',
  cauliflower: 'gobhi',
  gobi: 'gobhi',
  potato: 'aloo',
  mutton: 'mutton',
  gosht: 'mutton',
  murgh: 'chicken',
  murga: 'chicken',
  murg: 'chicken',
  chawal: 'rice',
  bhat: 'rice',
  pulav: 'pulao',
  pilaf: 'pulao',
  polao: 'pulao',
  chapati: 'roti',
  chappati: 'roti',
  phulka: 'roti',
  fulka: 'roti',
  parota: 'paratha',
  parotta: 'paratha',
  pratha: 'paratha',
  daal: 'dal',
  dahl: 'dal',
  panir: 'paneer',
  panner: 'paneer',
  paner: 'paneer',
  briyani: 'biryani',
  biriyani: 'biryani',
  birani: 'biryani',
  beryani: 'biryani',
  chiken: 'chicken',
  chikn: 'chicken',
  chkn: 'chicken',
  chickn: 'chicken',
  chikan: 'chicken',
  chikken: 'chicken',
  tandori: 'tandoori',
  tanduri: 'tandoori',
  tika: 'tikka',
  kabab: 'kebab',
  kabaab: 'kebab',
  nodles: 'noodles',
  noodels: 'noodles',
  nudles: 'noodles',
  manchurin: 'manchurian',
  manchoorian: 'manchurian',
  chilly: 'chilli',
  chili: 'chilli',
  dhosa: 'dosa',
  dosai: 'dosa',
  idly: 'idli',
  desert: 'dessert',
  deserts: 'desserts',
  cofee: 'coffee',
  coffe: 'coffee',
  avacado: 'avocado',
  avacodo: 'avocado',
  avokado: 'avocado',
  tamato: 'tomato',
  tomatos: 'tomatoes',
  brocoli: 'broccoli',
  brocolli: 'broccoli',
  bakry: 'bakery',
  bred: 'bread',
  icecream: 'ice',
  chai: 'tea',
};

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  const norm = normalizeText(input);
  return norm ? norm.split(' ') : [];
}

/**
 * Phonetic key tuned for English + Romanized Indian culinary spelling variations
 * (e.g. paneer/panir, biryani/briyani, tandoori/tanduri, pulao/pulav, dal/daal).
 */
function phoneticKey(token: string): string {
  return token
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'k')
    .replace(/q/g, 'k')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/ou/g, 'u')
    .replace(/au/g, 'o')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/gh/g, 'g')
    .replace(/jh/g, 'j')
    .replace(/kh/g, 'k')
    .replace(/th/g, 't')
    .replace(/sh/g, 's')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/(.)\1+/g, '$1');
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance treating adjacent swaps
 * like "briyani" <-> "biryani" or "masla" <-> "masala" as a single edit.
 */
function damerauLevenshtein(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp: number[][] = Array.from({ length: la + 1 }, () => new Array<number>(lb + 1).fill(0));
  for (let i = 0; i <= la; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lb; j += 1) dp[0][j] = j;

  for (let i = 1; i <= la; i += 1) {
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
    }
  }
  return dp[la][lb];
}

interface VocabEntry {
  word: string;
  phonetic: string;
  freq: number;
}

interface IndexedProduct {
  product: Product;
  titleNorm: string;
  brandNorm: string;
  categoryNorm: string;
  extraNorm: string;
  allTextNorm: string;
  primaryTokens: string[];
  allTokens: string[];
  primaryPhonetics: string[];
}

function buildSearchIndex(products: Product[]): {
  indexed: IndexedProduct[];
  vocab: VocabEntry[];
  vocabSet: Set<string>;
} {
  const freqMap = new Map<string, number>();

  const indexed: IndexedProduct[] = products.map((product) => {
    const titleNorm = normalizeText(product.title);
    const brandNorm = normalizeText(product.brand);
    const categoryNorm = normalizeText(product.category);
    const extraNorm = normalizeText(
      [
        product.dietary || '',
        product.unitLabel || '',
        product.description,
        ...(product.highlights || []),
      ].join(' ')
    );
    const allTextNorm = `${titleNorm} ${brandNorm} ${categoryNorm} ${extraNorm}`.trim();

    const primaryTokens = Array.from(
      new Set([...tokenize(titleNorm), ...tokenize(brandNorm), ...tokenize(categoryNorm)])
    );
    const allTokens = Array.from(new Set(tokenize(allTextNorm)));
    const primaryPhonetics = primaryTokens.map(phoneticKey);

    for (const tok of primaryTokens) {
      if (tok.length >= 2) {
        freqMap.set(tok, (freqMap.get(tok) || 0) + 3);
      }
    }
    for (const tok of allTokens) {
      if (tok.length >= 3 && !primaryTokens.includes(tok)) {
        freqMap.set(tok, (freqMap.get(tok) || 0) + 1);
      }
    }

    return {
      product,
      titleNorm,
      brandNorm,
      categoryNorm,
      extraNorm,
      allTextNorm,
      primaryTokens,
      allTokens,
      primaryPhonetics,
    };
  });

  const vocab: VocabEntry[] = Array.from(freqMap.entries()).map(([word, freq]) => ({
    word,
    phonetic: phoneticKey(word),
    freq,
  }));

  return {
    indexed,
    vocab,
    vocabSet: new Set(freqMap.keys()),
  };
}

function correctToken(token: string, vocab: VocabEntry[], vocabSet: Set<string>): string {
  if (token.length < 2) return token;

  // Known culinary synonym / common Indian food misspelling
  const synonym = FOOD_SYNONYMS[token];
  if (synonym && vocabSet.has(synonym)) {
    return synonym;
  }

  // Already an exact catalog token
  if (vocabSet.has(token)) {
    return token;
  }

  const targetPhonetic = phoneticKey(token);
  const maxDist = token.length <= 3 ? 1 : token.length <= 6 ? 2 : 3;

  let bestWord = token;
  let bestScore = -Infinity;

  for (const entry of vocab) {
    if (Math.abs(entry.word.length - token.length) > maxDist + 1) continue;

    // Prefix match (only if user already typed at least 3 chars)
    if (token.length >= 3 && entry.word.startsWith(token)) {
      const prefixScore = 60 + Math.min(20, entry.freq) - (entry.word.length - token.length);
      if (prefixScore > bestScore) {
        bestScore = prefixScore;
        bestWord = entry.word;
      }
      continue;
    }

    const dist = damerauLevenshtein(token, entry.word);
    const pDist = damerauLevenshtein(targetPhonetic, entry.phonetic);

    if (dist > maxDist && pDist > 1) continue;

    // Score prefers small edit distance, phonetic equivalence, matching first letter, and common words
    let score = 100 - dist * 28 - pDist * 14 + Math.min(12, entry.freq);
    if (entry.word[0] === token[0]) score += 10;
    if (pDist === 0) score += 22;

    if (score > bestScore) {
      bestScore = score;
      bestWord = entry.word;
    }
  }

  return bestWord;
}

function scoreDirectTokens(entry: IndexedProduct, tokens: string[], rawNorm: string): number {
  if (tokens.length === 0) return 0;

  // Phrase match bonus
  if (entry.titleNorm.includes(rawNorm)) {
    return entry.titleNorm.startsWith(rawNorm) ? 220 : 180;
  }
  if (entry.categoryNorm.includes(rawNorm)) return 145;
  if (entry.brandNorm.includes(rawNorm)) return 135;

  // Multi-token check: all query tokens must appear somewhere in the product text
  let matchedCount = 0;
  let score = 0;

  for (const tok of tokens) {
    if (entry.titleNorm.includes(tok)) {
      matchedCount += 1;
      score += entry.primaryTokens.includes(tok) ? 55 : 42;
    } else if (entry.categoryNorm.includes(tok) || entry.brandNorm.includes(tok)) {
      matchedCount += 1;
      score += 36;
    } else if (entry.extraNorm.includes(tok)) {
      matchedCount += 1;
      score += 18;
    }
  }

  if (matchedCount === tokens.length) {
    return score;
  }

  return 0;
}

function scoreFuzzyProduct(entry: IndexedProduct, queryTokens: string[]): number {
  if (queryTokens.length === 0) return 0;

  let matchedTokens = 0;
  let totalScore = 0;

  for (const qt of queryTokens) {
    if (qt.length < 2) continue;
    const qtPhonetic = phoneticKey(qt);
    const maxDist = qt.length <= 3 ? 1 : qt.length <= 6 ? 2 : 3;

    let bestTokScore = 0;
    for (let i = 0; i < entry.primaryTokens.length; i += 1) {
      const pt = entry.primaryTokens[i];
      if (pt === qt || pt.includes(qt)) {
        bestTokScore = Math.max(bestTokScore, 95);
        break;
      }
      if (Math.abs(pt.length - qt.length) > maxDist + 1) continue;
      const dist = damerauLevenshtein(qt, pt);
      const pDist = damerauLevenshtein(qtPhonetic, entry.primaryPhonetics[i]);
      if (dist <= maxDist || pDist === 0) {
        const cand = 85 - dist * 20 - pDist * 10 + (pt[0] === qt[0] ? 6 : 0);
        bestTokScore = Math.max(bestTokScore, cand);
      }
    }

    if (bestTokScore === 0) {
      for (const at of entry.allTokens) {
        if (at === qt || (qt.length >= 3 && at.includes(qt))) {
          bestTokScore = Math.max(bestTokScore, 50);
          break;
        }
        if (Math.abs(at.length - qt.length) > maxDist) continue;
        const dist = damerauLevenshtein(qt, at);
        if (dist <= Math.min(2, maxDist)) {
          bestTokScore = Math.max(bestTokScore, 45 - dist * 12);
        }
      }
    }

    if (bestTokScore > 0) {
      matchedTokens += 1;
      totalScore += bestTokScore;
    }
  }

  // Require all tokens (or majority when 3+ tokens) to match closely
  const requiredMatches = queryTokens.length <= 2 ? queryTokens.length : Math.ceil(queryTokens.length * 0.66);
  if (matchedTokens < requiredMatches) return 0;

  return totalScore + (matchedTokens === queryTokens.length ? 40 : 0);
}

/**
 * Searches products with automatic spelling & phonetic correction.
 * Returns direct matches first; when direct matches are empty, automatically
 * corrects misspelled tokens against the catalog vocabulary and ranks closest items.
 */
export function searchProductsWithCorrection(
  products: Product[],
  rawQuery: string
): SearchCorrectionResult {
  const originalQuery = rawQuery.trim();
  const rawNorm = normalizeText(originalQuery);
  const queryTokens = tokenize(originalQuery);

  if (!rawNorm || queryTokens.length === 0) {
    return {
      items: products,
      wasCorrected: false,
      correctedQuery: originalQuery,
      originalQuery,
    };
  }

  const { indexed, vocab, vocabSet } = buildSearchIndex(products);

  // 1. Direct & multi-token exact matches
  const directMatches: { product: Product; score: number }[] = [];
  for (const entry of indexed) {
    const score = scoreDirectTokens(entry, queryTokens, rawNorm);
    if (score > 0) {
      directMatches.push({
        product: entry.product,
        score: score + (entry.product.isBestSeller ? 4 : 0),
      });
    }
  }

  if (directMatches.length > 0) {
    directMatches.sort((a, b) => b.score - a.score);
    return {
      items: directMatches.map((m) => m.product),
      wasCorrected: false,
      correctedQuery: originalQuery,
      originalQuery,
    };
  }

  // 2. Skip fuzzy correction on single 1-char input
  if (rawNorm.length < 2) {
    return {
      items: [],
      wasCorrected: false,
      correctedQuery: originalQuery,
      originalQuery,
    };
  }

  // 3. Auto-correct tokens using catalog vocabulary + Indian culinary phonetic synonyms
  const correctedTokens = queryTokens.map((tok) => correctToken(tok, vocab, vocabSet));
  const correctedQuery = correctedTokens.join(' ');
  const tokensChanged = correctedQuery !== queryTokens.join(' ');

  const fuzzyMatches: { product: Product; score: number }[] = [];
  for (const entry of indexed) {
    const scoreCorrected = tokensChanged
      ? scoreDirectTokens(entry, correctedTokens, correctedQuery)
      : 0;
    const scoreFuzzy = scoreFuzzyProduct(entry, correctedTokens);
    const bestScore = Math.max(scoreCorrected * 1.15, scoreFuzzy);
    if (bestScore > 0) {
      fuzzyMatches.push({
        product: entry.product,
        score: bestScore + (entry.product.isBestSeller ? 3 : 0),
      });
    }
  }

  fuzzyMatches.sort((a, b) => b.score - a.score);
  const items = fuzzyMatches.map((m) => m.product);

  // If query tokens didn't change via vocab correction, infer best label from top item or keep corrected
  let finalCorrectedQuery = correctedQuery;
  if (items.length > 0 && !tokensChanged) {
    const topWords = tokenize(items[0].title);
    const bestInferred = queryTokens.map((qt) => {
      let closest = qt;
      let minD = Infinity;
      for (const tw of topWords) {
        const d = damerauLevenshtein(qt, tw);
        if (d < minD && d <= 2) {
          minD = d;
          closest = tw;
        }
      }
      return closest;
    });
    finalCorrectedQuery = bestInferred.join(' ');
  }

  return {
    items,
    wasCorrected: items.length > 0 && finalCorrectedQuery !== rawNorm,
    correctedQuery: finalCorrectedQuery,
    originalQuery,
  };
}
