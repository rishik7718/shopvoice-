'use strict';

// ShopVoice local retrieval pipeline.
// No API keys, external requests, embeddings, model downloads or third-party packages.

const STOP_WORDS = new Set([
  'a','an','the','is','are','do','does','did','you','have','has','had','i','we','they',
  'me','my','our','your','for','of','to','in','on','at','and','or','with','show','find',
  'where','what','which','can','could','please','tell','give','get','there','any','some',
  'much','many','price','cost','how','much','about','available','availability','stock',
  'store','shop','item','product','products','rupees','rs','inr','unit','units'
]);

const SYNONYMS = {
  shoes: ['shoe','sneaker','sneakers','footwear'],
  shoe: ['shoes','sneaker','sneakers','footwear'],
  kurti: ['kurta','kurtis','kurtas'],
  kurta: ['kurti','kurtis','kurtas'],
  shirt: ['shirts','top','tops'],
  shirts: ['shirt','top','tops'],
  jeans: ['denim','trousers'],
  saree: ['sari','sarees','saris'],
  bag: ['bags','backpack'],
  backpack: ['bag','bags'],
  charger: ['charging','adapter'],
  headphones: ['headphone','headset','earphones'],
  bottle: ['waterbottle','flask'],
  black: ['dark'],
  white: ['ivory'],
  red: ['maroon'],
  blue: ['navy'],
  pink: ['rose'],
  green: ['olive']
};

function cleanText(value) {
  return String(value ?? '').toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(value) {
  return cleanText(value).split(/\s+/).filter(Boolean);
}

function expandToken(token) {
  const result = new Set([token]);
  for (const [key, values] of Object.entries(SYNONYMS)) {
    if (key === token || values.includes(token)) {
      result.add(key);
      for (const value of values) result.add(value);
    }
  }
  // Basic singular/plural matching.
  if (token.length > 3 && token.endsWith('s')) result.add(token.slice(0, -1));
  else if (token.length > 3) result.add(token + 's');
  return [...result];
}

function productFields(p) {
  return {
    name: tokens(p.name),
    category: tokens(p.category),
    colour: tokens(p.colour),
    size: tokens(p.size),
    location: tokens(`aisle ${p.aisle} shelf ${p.shelf}`)
  };
}

function scoreProduct(product, queryTokens, rawQuery) {
  const f = productFields(product);
  const weights = { name: 6, category: 4, colour: 4, size: 4, location: 1 };
  let score = 0;
  let matched = 0;

  for (const q of queryTokens) {
    const variants = expandToken(q);
    let best = 0;
    for (const variant of variants) {
      for (const [field, fieldTokens] of Object.entries(f)) {
        if (fieldTokens.includes(variant)) best = Math.max(best, weights[field]);
      }
    }
    if (best > 0) {
      score += best;
      matched++;
    }
  }

  const name = cleanText(product.name);
  const category = cleanText(product.category);
  const colour = cleanText(product.colour);
  const size = cleanText(product.size);
  const q = cleanText(rawQuery);

  if (name && q.includes(name)) score += 8;
  if (category && q.includes(category)) score += 3;
  if (colour && new RegExp(`\\b${colour}\\b`).test(q)) score += 3;
  if (size && new RegExp(`\\b${size}\\b`).test(q)) score += 4;

  return { score, matched };
}

function detectPriceFilter(query) {
  const q = cleanText(query);
  const match = q.match(/\b(?:under|below|less than|upto|up to|within|cheaper than)\s*(?:rs|inr)?\s*(\d{2,7})\b/);
  if (match) return { type: 'max', value: Number(match[1]) };
  const above = q.match(/\b(?:above|over|more than|greater than)\s*(?:rs|inr)?\s*(\d{2,7})\b/);
  if (above) return { type: 'min', value: Number(above[1]) };
  return null;
}

function detectIntent(query) {
  const q = String(query || '').toLowerCase();
  return {
    stock: /\b(in stock|available|availability|have|got|left|stock|buy|purchase)\b/.test(q) ||
      /ಸಿಗುತ್ತ|ಇದೆಯ|ಲಭ್ಯ|है क्या|मिलेगा/i.test(q),
    location: /\b(where|location|aisle|shelf|find)\b/.test(q),
    price: /\b(price|cost|cheap|cheaper|under|below|rupees|rs)\b/.test(q)
  };
}

function formatPrice(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function describeProduct(p, intent) {
  const variant = [p.colour, p.name, p.size ? `size ${p.size}` : ''].filter(Boolean).join(' ');
  const stock = Number(p.stock) || 0;
  const backroom = Number(p.backroom) || 0;
  const parts = [`${variant}: ${formatPrice(p.price)}.`];

  if (intent.stock || true) {
    if (stock > 0) parts.push(`${stock} unit${stock === 1 ? '' : 's'} available on the shop floor.`);
    else parts.push('OUT OF STOCK on the shop floor.');
    if (backroom > 0) parts.push(`${backroom} unit${backroom === 1 ? '' : 's'} recorded in the backroom; ask staff to confirm.`);
    else parts.push('No backroom stock is listed.');
  }
  if (intent.location) parts.push(`Location: aisle ${p.aisle}, shelf ${p.shelf}.`);
  return parts.join(' ');
}

async function answerInventoryQuestion({ query, products, language = 'en-IN' }) {
  const safeQuery = String(query || '').trim().slice(0, 500);
  const safeProducts = Array.isArray(products) ? products.slice(0, 500) : [];
  if (!safeQuery) {
    return { answer: 'Please enter a product question.', sources: [], retrieval: 'Local field-weighted catalogue retrieval', generation: 'Deterministic inventory-grounded response' };
  }

  const valid = safeProducts.filter(p => p && String(p.name || '').trim());
  if (!valid.length) {
    return {
      answer: 'The store inventory is empty. Please ask the store team to add products.',
      sources: [],
      retrieval: 'Local field-weighted catalogue retrieval',
      generation: 'Deterministic inventory-grounded response'
    };
  }

  const priceFilter = detectPriceFilter(safeQuery);
  const intent = detectIntent(safeQuery);
  let candidates = valid;

  if (priceFilter) {
    candidates = candidates.filter(p => priceFilter.type === 'max'
      ? Number(p.price) <= priceFilter.value
      : Number(p.price) >= priceFilter.value);
  }

  const qTokens = tokens(safeQuery).filter(t => !STOP_WORDS.has(t));
  const ranked = candidates.map(p => {
    const result = scoreProduct(p, qTokens, safeQuery);
    return { product: p, score: result.score, matched: result.matched };
  }).filter(x => {
    if (priceFilter && qTokens.length === 0) return true;
    return x.score > 0;
  }).sort((a, b) => b.score - a.score || String(a.product.name).localeCompare(String(b.product.name)));

  const categoryOnly = candidates.length && qTokens.length === 1 &&
    candidates.some(p => productFields(p).category.some(t => expandToken(qTokens[0]).includes(t)) ||
      productFields(p).name.some(t => expandToken(qTokens[0]).includes(t)));

  const selected = ranked.slice(0, 6).map(x => x.product);
  let answer;

  if (!selected.length) {
    answer = 'I could not find a reliable match in the current store inventory. Try a product name, category, colour or size.';
  } else if (priceFilter) {
    const label = priceFilter.type === 'max'
      ? `priced at or below ${formatPrice(priceFilter.value)}`
      : `priced at or above ${formatPrice(priceFilter.value)}`;
    answer = selected.length
      ? `I found ${selected.length} matching product record(s) ${label}. ${selected.slice(0, 4).map(p => `${p.colour} ${p.name} (${formatPrice(p.price)})`).join('; ')}.`
      : `No products were found ${label}.`;
  } else if (categoryOnly) {
    answer = `I found ${selected.length} matching catalogue item(s): ${selected.slice(0, 4).map(p => `${p.colour} ${p.name}, size ${p.size}`).join('; ')}.`;
    if (selected.length > 4) answer += ` ${selected.length - 4} more matching record(s) are shown below.`;
  } else {
    const top = selected[0];
    answer = `Best catalogue match: ${describeProduct(top, intent)}`;
    if (selected.length > 1) {
      answer += ` I also found ${selected.length - 1} other matching record(s); see the product cards below.`;
    }
    if (selected.length === 1 && ranked[0].score < 4) {
      answer = `This is a possible match, but the description is not specific enough to be certain. ${describeProduct(top, intent)}`;
    }
  }

  return {
    answer,
    sources: selected,
    retrieval: 'Local token normalisation, synonym expansion and field-weighted product ranking',
    generation: 'Deterministic response built only from retrieved inventory fields',
    pipeline: 'normalise query → retrieve catalogue records → assemble grounded response',
    language: language || 'en-IN'
  };
}

module.exports = { answerInventoryQuestion };
