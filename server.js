'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ask = require('./api/ask');
const root = __dirname;
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/ask') {
    let raw = ''; req.on('data', chunk => { raw += chunk; if (raw.length > 3_000_000) req.destroy(); });
    req.on('end', async () => {
      try { req.body = raw ? JSON.parse(raw) : {}; } catch { res.writeHead(400, {'Content-Type':'application/json'}); return res.end(JSON.stringify({error:'Invalid JSON body.'})); }
      res.status = code => { res.statusCode = code; return res; };
      res.json = data => { res.setHeader('Content-Type','application/json; charset=utf-8'); res.end(JSON.stringify(data)); };
      await ask(req, res);
    });
    return;
  }
  const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.resolve(root, '.' + requested);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); res.end(data);
  });
});
const port = Number(process.env.PORT || 3000);
server.listen(port, () => console.log(`ShopVoice running at http://localhost:${port}`));
