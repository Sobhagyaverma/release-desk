// Local server: serves the page and runs the API the way Vercel does.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/generate.js';

const FILES = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css' };
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css' };

createServer(async (req, res) => {
  const file = FILES[req.url];
  if (file) {
    res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] });
    return res.end(await readFile(new URL(file, import.meta.url)));
  }
  if (req.url !== '/api/generate') return res.writeHead(404).end();
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) return res.writeHead(413).end();
  }
  try { req.body = JSON.parse(raw); } catch {}
  res.status = code => ((res.statusCode = code), res);
  res.json = body => res.setHeader('content-type', 'application/json').end(JSON.stringify(body));
  await handler(req, res);
}).listen(process.env.PORT || 3000, '127.0.0.1', () => console.log(`http://localhost:${process.env.PORT || 3000}`));
