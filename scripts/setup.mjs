// One-time setup: creates .env.local, gives every site a plugin secret, and writes
// a ready-to-paste wp-config.php snippet for each site into data/wp-config-snippets/.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const appDir = process.cwd();
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(appDir, '../../data');
const cfgPath = path.join(dataDir, 'sites.config.json');

// 1. .env.local
const envPath = path.join(appDir, '.env.local');
if (!existsSync(envPath)) {
  copyFileSync(path.join(appDir, '.env.example'), envPath);
  const env = readFileSync(envPath, 'utf8').replace('TING_API_TOKEN=', `TING_API_TOKEN=${randomBytes(24).toString('hex')}`);
  writeFileSync(envPath, env);
  console.log('Created .env.local with a new API token');
} else {
  console.log('.env.local already exists, left as is');
}

// 2. Secrets
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
let added = 0;
for (const s of cfg.sites) {
  if (!s.secret && ['wordpress', 'nextjs-headless'].includes(s.platform)) { s.secret = randomBytes(24).toString('hex'); added++; }
}
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n');
console.log(`Added ${added} new plugin secrets to data/sites.config.json`);

// 3. wp-config snippets
const endpoint = process.env.TING_PUBLIC_URL ? `${process.env.TING_PUBLIC_URL.replace(/\/$/, '')}/api/ingest` : 'http://localhost:3000/api/ingest';
const outDir = path.join(dataDir, 'wp-config-snippets');
mkdirSync(outDir, { recursive: true });
for (const s of cfg.sites.filter((x) => x.secret)) {
  writeFileSync(path.join(outDir, `${s.key}.php.txt`),
`// Ting Site Ops (${s.name}): paste above "That's all, stop editing!" in wp-config.php
define( 'TING_OPS_ENDPOINT', '${endpoint}' );
define( 'TING_OPS_SITE_KEY', '${s.key}' );
define( 'TING_OPS_SECRET',   '${s.secret}' );
`);
}
console.log(`Wrote wp-config snippets to data/wp-config-snippets/ (endpoint: ${endpoint})`);
