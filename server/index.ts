import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createApiRouter } from './routes';
import { ensureVaultDirs, VAULT_DIR } from './vault';

ensureVaultDirs();

const app = new Hono();

app.use('/api/*', cors());
app.route('/api', createApiRouter());

// Serve built client assets when running in production / one-click mode
const clientDistDir = path.join(process.cwd(), 'dist', 'client');
if (fs.existsSync(clientDistDir)) {
  app.use('/assets/*', serveStatic({ root: './dist/client' }));
  app.get('*', (c) => {
    const reqPath = c.req.path;
    if (reqPath.startsWith('/api')) {
      return c.json({ error: 'Not Found' }, 404);
    }
    const candidate = path.join(clientDistDir, reqPath === '/' ? 'index.html' : reqPath);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.png': 'image/png',
        '.ico': 'image/x-icon',
        '.json': 'application/json',
      };
      return c.body(fs.readFileSync(candidate), 200, {
        'Content-Type': mimeMap[ext] || 'application/octet-stream',
      });
    }
    const indexHtml = fs.readFileSync(path.join(clientDistDir, 'index.html'), 'utf-8');
    return c.html(indexHtml);
  });
}

const port = Number(process.env.PORT || 3456);

serve(
  {
    fetch: app.fetch,
    port,
    hostname: '127.0.0.1',
  },
  (info) => {
    console.log('');
    console.log('=======================================================');
    console.log('  ResearchForge（研铸）本地知识工作台已启动');
    console.log(`  访问地址:  http://127.0.0.1:${info.port}`);
    console.log(`  资产目录:  ${VAULT_DIR}`);
    console.log('=======================================================');
    console.log('');
  }
);
