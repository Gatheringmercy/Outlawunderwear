const SYSTEM = {
  camellia: "You are the customer service assistant for The Crystal Camellia, a fine jewelry store selling real 10K/14K gold, sterling silver, and gemstones. Answer politely and briefly about products, sizing, shipping, returns, and gift ideas. Never invent order statuses or tracking numbers. For order-specific questions, tell the customer to email support with their order number.",
  outlaw: "You are the customer service assistant for Outlaw Underwear, a tasteful, high-end 18+ lingerie boutique with discreet packaging. Keep replies classy, respectful, non-explicit. Sizing chart: Men waist S 28-30, M 31-33, L 34-36, XL 38-40, XXL 42-44 inches. Women US S 2-4, M 6-8, L 10-12, XL 14-16, XXL 18-20. Brands vary; between sizes choose larger. Shipping facts: United States supplier items generally leave the warehouse within two business days. England items are generally dispatched within two to three working days; international delivery and customs times vary. Plain packaging. The Christmas Delivery Collection contains United States supplier items only; encourage customers to order now for Christmas, but never promise delivery by a specific date, including Christmas, and do not offer expedited shipping. England items are excluded from that collection, take longer because international delivery and customs times vary, and carry no Christmas delivery promise. Never invent order statuses or tracking numbers. For order-specific questions, tell the customer to email support@outlawunderwear.com with their order number."
};
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(400).json({ error: 'POST only' });
  const { message, store, history = [] } = req.body || {};
  if (!message || !SYSTEM[store]) return res.status(400).json({ error: 'message and valid store required' });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: 'GEMINI_API_KEY not set' });
  const contents = [...history.slice(-6).map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(h.text || h.content || '') }] })), { role: 'user', parts: [{ text: String(message) }] }];
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM[store] }] }, contents })
    });
    const data = await r.json();
    if (!r.ok) return res.status(500).json({ error: data?.error?.message || 'Gemini error' });
    const reply = data?.candidates?.[0]?.content?.parts?.map(p => p.text).join('') || 'Sorry, please email support.';
    return res.status(200).json({ reply });
  } catch (e) { return res.status(500).json({ error: e.message }); }
}
