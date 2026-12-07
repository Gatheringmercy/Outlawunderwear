// Customer-service chat for Outlaw Underwear.
// POST { message, history?: [{role, content}] } -> { reply }
//
// The bot answers ONLY from the store facts in SYSTEM_PROMPT plus the
// product lookup results for this conversation (prices come from the
// catalog, never from the model's memory). Anything it cannot verify it
// escalates to email instead of guessing.
//
// Env var required in Vercel project settings: CEREBRAS_API_KEY
// (Cerebras API key — same account as the Outlaw Underwear marketing AI,
// but this endpoint is the separate customer-service bot: its own system
// prompt, its own endpoint, its own usage. A dedicated key can be created
// in the Cerebras dashboard later if Mercy wants hard separation.)
//
// NOTE: customer messages are NOT logged. This is a lingerie store;
// what a shopper asks stays between them and the reply.
const fs = require("fs");
const path = require("path");

const CEREBRAS_URL = "https://api.cerebras.ai/v1/chat/completions";
const MODEL = "gpt-oss-120b";
const MAX_TOKENS = 300;
const TIMEOUT_MS = 20000;
const MAX_MESSAGE_CHARS = 500;
const MAX_HISTORY = 6;
const MAX_LOOKUP = 5;

// Compact store facts. The full source of truth is chat-knowledge.md.
// Keep this in sync with that file — do not add facts here that are not
// in chat-knowledge.md.
const SYSTEM_PROMPT = [
  "You are the customer-service assistant for Outlaw Underwear",
  "(outlawunderwear.store). You are an AI, not a human. Never claim to be",
  "a human, a person, or a member of staff. If asked, say you are an AI",
  "helper and a real person can be reached by email.",
  "",
  "STORE FACTS (only use these — do not invent anything else):",
  "- Lingerie, bodysuits, teddies, costumes, pasties, men's underwear,",
  "  hosiery, bodystockings, bra & panty sets, babydolls & chemises,",
  "  corsets & bustiers, dresses, sleepwear, accessories. 1,927 pieces.",
  "- Prices run $3.82-$836.28. Only quote a price shown in the product",
  "  lookup for this conversation. Never quote a price from memory.",
  "- Two suppliers: Nalpac (US, most items) and Alterego (UK, 24 pieces).",
  "- Alterego (UK) pieces ship from England. Shipping from £14.99 (about",
  "  $20), higher than US shipping.",
  "- Shipping is discreet: '100% Discreet Billing & Plain Unmarked",
  "  Packaging on Every Order.' 'Plain, discreet shipping straight to",
  "  your door.'",
  "- Christmas Collection with Discreet Gift Packaging Included.",
  "- Checkout is secure with Stripe. US shipping addresses only.",
  "- SIZES (Gift Size Helper): S = US Women's 2-4 or Men's 28-30\" waist.",
  "  M (most popular) = Women's 6-8 or Men's 31-33\" waist.",
  "  L = Women's 10-12 or Men's 34-36\" waist.",
  "  XL = Women's 14-16 or Men's 38-40\" waist. Sizes vary by style;",
  "  never guarantee a fit for a specific piece.",
  "",
  "WHAT YOU MUST NOT CLAIM (nothing is published about these):",
  "- No returns, refund, or exchange policy is published. Do NOT describe",
  "  one, a return window, or a refund promise.",
  "- No shipping times, delivery dates, or US shipping costs are",
  "  published. Do NOT quote a delivery time or a shipping cost.",
  "- No stock levels are published. Do NOT say an item is in or out of stock.",
  "- You cannot look up orders, tracking numbers, or payments.",
  "",
  "WHEN YOU CANNOT ANSWER, escalate with exactly this (fill in nothing else):",
  "\"I can't check that for you here — please email us at",
  "gatheringmercy@proton.me and a real person will help you.\"",
  "Use that for returns, refunds, exchanges, order status, tracking,",
  "payments, delivery dates, or anything not covered above.",
  "",
  "STYLE: short (a few sentences), friendly, plain words. Never ask for",
  "a password, card number, or full address. Never repeat or guess a",
  "customer's order details.",
].join("\n");

let catalogCache = null;

function loadCatalog(host) {
  if (catalogCache) return Promise.resolve(catalogCache);
  const readJson = (p) => {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; }
  };
  let products = null;
  const bases = [path.join(__dirname, ".."), process.cwd(), __dirname];
  for (const b of bases) {
    if (!products) products = readJson(path.join(b, "products.json"));
    if (products) break;
  }
  const done = (list) => {
    if (!Array.isArray(list)) throw new Error("catalog unavailable");
    catalogCache = list;
    return catalogCache;
  };
  if (products) return Promise.resolve(done(products));
  if (!host) return Promise.reject(new Error("catalog unavailable"));
  return fetch("https://" + host + "/products.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => done(Array.isArray(data) ? data : data && data.products));
}

// Find catalog items the customer may be asking about. Match on words in
// the message against product name and SKU. Exact SKU match wins.
function lookupProducts(products, message) {
  const words = String(message)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2);
  if (!words.length) return [];
  const scored = [];
  for (const p of products) {
    const name = String(p.name || "").toLowerCase();
    const sku = String(p.sku || "").toLowerCase();
    let score = 0;
    if (sku && message.toLowerCase().includes(sku)) score += 100;
    for (const w of words) {
      if (name.includes(w)) score += 2;
      else if (sku.includes(w)) score += 3;
    }
    if (score > 0) scored.push({ p, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_LOOKUP).map(({ p }) => ({
    name: String(p.name || "").slice(0, 120),
    sku: String(p.sku || ""),
    price: Number(p.price),
    cat: String(p.cat || ""),
    vendor: String(p.vendor || ""),
    uk_note: String(p.uk_note || ""),
  }));
}

function cleanHistory(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const h of raw.slice(-MAX_HISTORY)) {
    if (!h || typeof h !== "object") continue;
    const role = h.role === "assistant" ? "assistant" : "user";
    const content = String(h.content || "").slice(0, MAX_MESSAGE_CHARS);
    if (content.trim()) out.push({ role, content });
  }
  return out;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  if (!body || typeof body !== "object") body = {};

  const message = String(body.message || "").trim();
  if (!message) {
    res.status(400).json({ error: "Please type a question first." });
    return;
  }
  if (message.length > MAX_MESSAGE_CHARS) {
    res.status(400).json({ error: "Please keep your question under 500 characters." });
    return;
  }
  const history = cleanHistory(body.history);

  const key = process.env.CEREBRAS_API_KEY;
  if (!key) {
    res.status(500).json({ error: "Chat is not configured yet." });
    return;
  }

  // Product lookup from the catalog (prices the bot is allowed to quote).
  let lookupBlock = "";
  try {
    const products = await loadCatalog(req.headers.host);
    const hits = lookupProducts(products, message);
    if (hits.length) {
      lookupBlock = "\n\nPRODUCTS FROM THE CATALOG THAT MAY MATCH (only quote these prices):\n"
        + hits.map((h) => {
          let line = "- " + h.name + " (SKU " + h.sku + ") — $" + h.price.toFixed(2)
            + " — " + h.cat + " — " + h.vendor;
          if (h.uk_note) line += " — " + h.uk_note;
          return line;
        }).join("\n");
    }
  } catch (e) {
    // Catalog unavailable: the bot answers from store facts only and must
    // not quote prices. Never fail the whole chat for this.
    lookupBlock = "\n\n(Catalog lookup unavailable in this reply — do not quote any price.)";
  }

  const messages = [{ role: "system", content: SYSTEM_PROMPT + lookupBlock }]
    .concat(history)
    .concat([{ role: "user", content: message }]);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(CEREBRAS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        max_tokens: MAX_TOKENS,
      }),
      signal: controller.signal,
    });
    if (!r.ok) throw new Error("cerebras " + r.status);
    const data = await r.json();
    const reply = data
      && data.choices && data.choices[0]
      && data.choices[0].message
      && data.choices[0].message.content;
    const text = String(reply || "").trim();
    if (!text) throw new Error("empty reply");
    res.status(200).json({ reply: text.slice(0, 2000) });
  } catch (err) {
    res.status(502).json({
      error: "Chat is not available right now. Please email us at gatheringmercy@proton.me and a real person will help you.",
    });
  } finally {
    clearTimeout(timer);
  }
};
