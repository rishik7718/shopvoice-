'use strict';
const { answerInventoryQuestion } = require('../lib/rag');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST for inventory questions.' });
  try {
    const body = req.body || {};
    const query = String(body.query || '').trim();
    const products = Array.isArray(body.products) ? body.products : [];
    const language = String(body.language || 'en-IN');
    if (!query || query.length > 500) return res.status(400).json({ error: 'Enter a question under 500 characters.' });
    if (products.length > 500) return res.status(400).json({ error: 'The demo supports up to 500 inventory records per request.' });
    const clean = products.map(p => ({
      id: String(p.id ?? ''), name: String(p.name ?? '').slice(0, 100),
      category: String(p.category ?? '').slice(0, 60), colour: String(p.colour ?? '').slice(0, 40),
      size: String(p.size ?? '').slice(0, 40), aisle: String(p.aisle ?? '').slice(0, 20),
      shelf: String(p.shelf ?? '').slice(0, 20), stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
      price: Math.max(0, Number(p.price) || 0), backroom: Math.max(0, Math.floor(Number(p.backroom) || 0))
    }));
    const result = await answerInventoryQuestion({ query, products: clean, language });
    return res.status(200).json(result);
  } catch (error) {
    console.error('ShopVoice RAG error:', error);
    return res.status(500).json({ error: error.message || 'RAG request failed.' });
  }
};
