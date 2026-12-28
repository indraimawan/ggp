import express from 'express';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Cache index.html (raw + gzip + brotli) in memory for instant sub-millisecond delivery on new devices
const indexPath = path.join(__dirname, 'index.html');
let cachedIndex = { mtimeMs: 0, raw: null, gzip: null, br: null };

function getIndexPayloads() {
  const stat = fs.statSync(indexPath);
  if (!cachedIndex.raw || cachedIndex.mtimeMs !== stat.mtimeMs) {
    const raw = fs.readFileSync(indexPath);
    cachedIndex = {
      mtimeMs: stat.mtimeMs,
      raw,
      gzip: zlib.gzipSync(raw, { level: 6 }),
      br: typeof zlib.brotliCompressSync === 'function'
        ? zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } })
        : null
    };
  }
  return cachedIndex;
}

function sendIndex(req, res) {
  try {
    const payloads = getIndexPayloads();
    const accept = String(req.headers['accept-encoding'] || '');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Vary', 'Accept-Encoding');
    // Revalidate HTML quickly while still allowing instant 304/conditional hits
    res.setHeader('Cache-Control', 'no-cache');

    if (payloads.br && accept.includes('br')) {
      res.setHeader('Content-Encoding', 'br');
      return res.send(payloads.br);
    }
    if (accept.includes('gzip')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.send(payloads.gzip);
    }
    return res.send(payloads.raw);
  } catch {
    return res.sendFile(indexPath);
  }
}

app.disable('x-powered-by');

app.get('/api/supabase-config', (_req, res) => {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  res.setHeader('Cache-Control', 'no-store');
  res.json({
    configured: Boolean(url && anonKey),
    url,
    anonKey,
    source: url && anonKey ? 'env' : 'none'
  });
});

app.use(express.static(path.join(__dirname, 'public'), {
  dotfiles: 'ignore',
  maxAge: '7d',
  setHeaders(res, filePath) {
    if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.json')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  }
}));

app.get('/', sendIndex);

app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  return sendIndex(req, res);
});

app.listen(PORT, '0.0.0.0', () => {
  // Pre-warm index cache before first visitor arrives
  try { getIndexPayloads(); } catch {}
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
