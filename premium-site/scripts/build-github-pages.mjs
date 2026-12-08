import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = fileURLToPath(new URL('../', import.meta.url));
const publicDir = path.join(projectDir, 'public');
const outputDir = path.join(projectDir, 'pages-site');
const settings = JSON.parse(await fs.readFile(path.join(projectDir, 'server/settings.json'), 'utf8'));

await fs.rm(outputDir, { recursive: true, force: true });
await fs.cp(publicDir, outputDir, { recursive: true });

const indexPath = path.join(outputDir, 'index.html');
let index = await fs.readFile(indexPath, 'utf8');
index = index.replace('<html lang="en">', '<html lang="en" data-hosting="github-pages">');
await fs.writeFile(indexPath, index);

await Promise.all(['staff.html', 'staff.css', 'staff.js'].map(file => fs.rm(path.join(outputDir, file), { force: true })));
await fs.writeFile(path.join(outputDir, '.nojekyll'), '');
await fs.writeFile(path.join(outputDir, 'CNAME'), new URL(settings.siteUrl).hostname + '\n');

const privacyPath = path.join(outputDir, 'privacy.html');
let privacy = await fs.readFile(privacyPath, 'utf8');
privacy = privacy.replace('href=\"/\"', 'href=\"./\"');
await fs.writeFile(privacyPath, privacy);

console.log('Prepared the GitHub Pages site with WhatsApp ordering and no server-only staff files.');
