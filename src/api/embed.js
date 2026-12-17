// Vercel serverless twin of scripts/server.ps1's /api/embed.
// >>> MODEL CALL: Param 2 Embedding — the only model the product uses. <<<
// Env vars (set in Vercel project settings): PARAM_API_URL, PARAM_API_KEY, PARAM_MODEL
const cache = new Map();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  const text = String((body && body.input) || '').trim();
  if (!text || text.length > 1000) return res.status(400).json({ error: 'input must be 1-1000 characters' });

  const t0 = Date.now();
  let vec = cache.get(text);
  const cached = !!vec;
  if (!vec) {
    let r;
    try {
    r = await fetch(process.env.PARAM_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.PARAM_API_KEY}` },
      body: JSON.stringify({ model: process.env.PARAM_MODEL || 'param2-embedding', input: [text] }),
    });
    if (!r.ok) return res.status(502).json({ error: `embedding API ${r.status}` });
    const j = await r.json();
    vec = j.data[0].embedding;
    const n = Math.sqrt(vec.reduce((s, x) => s + x * x, 0)) || 1;
    vec = vec.map((x) => +(x / n).toPrecision(6));
    if (cache.size > 500) cache.clear();
    cache.set(text, vec);
    } catch (e) { return res.status(502).json({ error: 'embedding API unreachable' }); }
  }
  res.status(200).json({ model: process.env.PARAM_MODEL || 'param2-embedding', cached, ms: Date.now() - t0, embedding: vec });
};
