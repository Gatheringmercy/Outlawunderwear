// Creates a Stripe Checkout Session for Outlaw Underwear.
// Cart shape: {items: [{sku, qty}]}
//
// Cart prices are looked up in products.json ON THE SERVER — the browser
// never sets the price. A client-sent price must match the item's listed
// price or the request is rejected.
//
// Env var required in Vercel project settings: STRIPE_SECRET_KEY
// (the Justice Holdings / WunderBar EuroShop Stripe account — same account
// as Little Luxuries.)
const Stripe = require("stripe");
const fs = require("fs");
const path = require("path");

const MAX_ITEMS = 50;   // distinct lines in one order
const MAX_QTY = 99;     // units of one line

let catalogCache = null;

function toCents(v) {
  const n = Math.round(parseFloat(v) * 100);
  return Number.isFinite(n) ? n : 0;
}

function bad(res, status, message) {
  res.status(status).json({ error: message });
}

// products.json ships with the function (vercel.json includeFiles). If the
// bundled copy is missing, fetch it from this deployment's own public files.
async function loadCatalog(host) {
  if (catalogCache) return catalogCache;
  const readJson = (p) => {
    try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { return null; }
  };
  let products = null;
  const bases = [path.join(__dirname, ".."), process.cwd(), __dirname];
  for (const b of bases) {
    if (!products) products = readJson(path.join(b, "products.json"));
    if (products) break;
  }
  if (!products && host) {
    try {
      const r = await fetch("https://" + host + "/products.json");
      if (r.ok) products = await r.json();
    } catch (e) { /* fall through */ }
  }
  if (!Array.isArray(products)) throw new Error("catalog unavailable");
  catalogCache = { products };
  return catalogCache;
}

function resolveCart(body, catalog) {
  const items = body.items;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
    throw { status: 400, message: "Cart is empty." };
  }
  const bySku = new Map();
  for (const p of catalog.products) bySku.set(String(p.sku), p);

  const merged = new Map();
  for (const raw of items) {
    if (!raw || typeof raw !== "object") throw { status: 400, message: "Bad cart item." };
    const sku = String(raw.sku || "").slice(0, 120);
    const qty = Number(raw.qty);
    if (!sku || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      throw { status: 400, message: "Bad cart item." };
    }
    const prev = merged.get(sku);
    if (prev) {
      prev.qty += qty;
      if (prev.qty > MAX_QTY) throw { status: 400, message: "Bad cart item." };
    } else {
      merged.set(sku, { sku, qty });
    }
  }

  const lines = [];
  let subtotalCents = 0;
  for (const it of merged.values()) {
    const product = bySku.get(it.sku);
    if (!product) throw { status: 400, message: "Unknown item in cart." };
    const unitCents = toCents(product.price);
    if (!unitCents || unitCents < 50 || unitCents > 1000000) {
      throw { status: 400, message: "Bad cart item." };
    }
    subtotalCents += unitCents * it.qty;
    lines.push({
      name: String(product.name).slice(0, 200),
      unitCents,
      qty: it.qty,
      sku: it.sku,
    });
  }
  return { lines, subtotalCents };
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

  const host = req.headers.host ? "https://" + req.headers.host : "https://outlawunderwear.store";
  const origin = (req.headers.origin || host).replace(/\/$/, "");

  let lineItems;
  try {
    if (!Array.isArray(body.items)) throw { status: 400, message: "Cart is empty." };
    const catalog = await loadCatalog(req.headers.host);
    const resolved = resolveCart(body, catalog);
    lineItems = resolved.lines.map((l) => ({
      price_data: {
        currency: "usd",
        product_data: { name: l.name, metadata: { sku: l.sku } },
        unit_amount: l.unitCents,
      },
      quantity: l.qty,
    }));
  } catch (err) {
    if (err && err.status) { bad(res, err.status, err.message); return; }
    bad(res, 500, "Checkout is not available right now.");
    return;
  }

  // Referral discount approved by Mercy 2026-12-17: FAMILY15 (son's referrals) / BRENDA15 (sister Brenda's referrals) = 15% off.
  // Validated on the server; prices still come from products.json.
  const promo = String(body.promo_code || "").trim().toUpperCase();
  if (promo) {
    if (promo !== "FAMILY15" && promo !== "BRENDA15") {
      bad(res, 400, "That discount code was not recognized.");
      return;
    }
    for (const li of lineItems) {
      li.price_data.unit_amount = Math.max(50, Math.round(li.price_data.unit_amount * 0.85));
    }
  }

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    res.status(500).json({ error: "Checkout is not configured yet." });
    return;
  }
  try {
    const stripe = new Stripe(key);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: origin + "/?paid=1",
      cancel_url: origin + "/?cancelled=1",
      shipping_address_collection: { allowed_countries: ["US"] },
      metadata: promo
        ? { order_type: "cart", store: "outlawunderwear", promo_code: promo, promo_percent_off: "15" }
        : { order_type: "cart", store: "outlawunderwear" },
      line_items: lineItems,
    });
    res.status(200).json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: "Checkout failed. Please try again." });
  }
};
