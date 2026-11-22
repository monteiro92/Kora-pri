import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isBuiltHtml(htmlPath) {
  try {
    if (!fs.existsSync(htmlPath)) return false;
    const content = fs.readFileSync(htmlPath, 'utf8');
    // Ignora o index.html de desenvolvimento que aponta para /src/main.tsx
    return !content.includes('/src/main.tsx');
  } catch {
    return false;
  }
}

function findDistDir() {
  const candidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    path.resolve(__dirname, '..', 'dist'),
    path.resolve(__dirname),
    path.resolve(process.cwd()),
  ];

  for (const dir of candidates) {
    if (isBuiltHtml(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

let resolvedDistDir = findDistDir();
let buildPromise = null;

async function ensureDistReady() {
  if (resolvedDistDir && fs.existsSync(path.join(resolvedDistDir, 'index.html'))) {
    return resolvedDistDir;
  }

  resolvedDistDir = findDistDir();
  if (resolvedDistDir) return resolvedDistDir;

  if (!buildPromise) {
    buildPromise = (async () => {
      try {
        const { build } = await import('vite');
        const rootDir = fs.existsSync(path.join(__dirname, 'index.html'))
          ? __dirname
          : process.cwd();
        await build({ root: rootDir });
        resolvedDistDir = findDistDir() ?? path.resolve(rootDir, 'dist');
      } catch (err) {
        console.error('Falha ao gerar build do frontend:', err);
      } finally {
        buildPromise = null;
      }
      return resolvedDistDir;
    })();
  }

  return buildPromise;
}

// Dispara verificação/build em segundo plano já na inicialização
void ensureDistReady();

const app = express();
const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

// Garante que o dist exista antes de servir arquivos estáticos
app.use(async (req, res, next) => {
  const distDir = await ensureDistReady();
  if (!distDir) return next();
  express.static(distDir, { index: 'index.html' })(req, res, next);
});

// Fallback para arquivos em public/ caso necessário
const publicDir = path.resolve(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

// Fallback SPA para todas as rotas GET/HEAD (/, /home, /cidade, /login, /loja, /admin, /mestre, /cadastro)
app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const distDir = await ensureDistReady();
  if (!distDir) {
    return res
      .status(503)
      .type('text/plain')
      .send('Build do aplicativo indisponivel. Execute npm run build.');
  }
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return res
      .status(503)
      .type('text/plain')
      .send('Arquivo dist/index.html nao encontrado.');
  }
  return res.sendFile(indexPath);
});

app.listen(port, host, () => {
  console.log(`Kora rodando em http://${host}:${port}`);
});

export default app;
