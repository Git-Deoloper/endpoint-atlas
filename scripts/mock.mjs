import { createServer } from 'node:http';
const port = Number(process.env.MOCK_PORT || 4400);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('MOCK_PORT must be between 1 and 65535.');
const model = { id: 'atlas-small', local: true, description: 'Fictional fixture; no inference engine is running.' };
createServer(async (req, res) => {
  const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
  let url; try { url = new URL(req.url, 'http://localhost'); } catch { send(400, { error: 'Invalid URL' }); return; }
  if (req.method === 'GET' && url.pathname === '/health') return send(200, { status: 'ok', mode: 'fixture' });
  if (req.method === 'GET' && url.pathname === '/models') {
    const limit = Number(url.searchParams.get('limit') ?? 10);
    if (!Number.isInteger(limit) || limit < 0 || limit > 100) return send(400, { error: 'limit must be an integer from 0 to 100' });
    return send(200, { data: limit ? [model] : [] });
  }
  if (req.method === 'GET' && url.pathname === '/models/atlas-small') return send(200, model);
  if (req.method === 'GET' && url.pathname === '/research/search') {
    const q = url.searchParams.get('q');
    if (!q?.trim()) return send(400, { error: 'q is required' });
    return send(200, { query: q.slice(0, 200), data: [{ title: 'Example evaluation note', fictional: true }] });
  }
  if (req.method === 'POST' && url.pathname === '/research/notes') {
    try {
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 16384) { send(413, { error: 'Request body exceeds 16 KiB' }); return; } chunks.push(chunk); }
      const note = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!note || typeof note.title !== 'string' || !note.title.trim() || note.title.length > 500) return send(400, { error: 'title must contain 1–500 characters' });
      return send(201, { ...note, persisted: false });
    } catch { return send(400, { error: 'Invalid JSON body' }); }
  }
  send(404, { error: 'No matching fixture endpoint' });
}).listen(port, '127.0.0.1', () => console.log(`Fictional Research API: http://127.0.0.1:${port} (no model, no persistence)`));
