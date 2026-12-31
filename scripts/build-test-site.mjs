/** Build the standalone, browser-only Test Mode site from the current development checkout.
 * No server code, API, credentials, or multiplayer client is published.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'test-dist');
if (process.env.CF_PAGES && process.env.CF_PAGES_BRANCH !== 'kingdoms-next') {
  throw new Error('Test site must be built from kingdoms-next only');
}
const live = 'https://kingdoms.swkraths89.workers.dev/';
const read = p => readFileSync(join(root, p), 'utf8');
let html = read('index.html');
const replaceRequired = (source, pattern, replacement) => {
  if (!pattern.test(source)) throw new Error('Test site integration point missing: ' + pattern);
  return source.replace(pattern, replacement);
};
// The hosted build never shows server-backed modes. Preserve panel IDs used by menuPage.
html = replaceRequired(html, /<div id="menuHome" class="menu-actions">[\s\S]*?<\/div><div id="menuNew"/,
  '<div id="menuHome" class="menu-actions"><button class="menu-button primary" onclick="menuPage(\'test-hub\')">Test Mode</button><button class="menu-button" onclick="menuPage(\'tools\')">Tools and Testing</button><button class="menu-button" onclick="location.assign(\'' + live + '\')">Return to live game</button></div><div id="menuNew"');
html = replaceRequired(html, /<div id="menuNew" hidden>[\s\S]*?<div id="menuTools"/,
  '<div id="menuNew" hidden></div><div id="menuTools"');
html = replaceRequired(html, /<button class="menu-button" onclick="openCampaignSettings\(\)">Admin<\/button>/, '');
html = replaceRequired(html, /<script src="multiplayer-client\.js[^"]*"><\/script>/, '');
html = replaceRequired(html, /<title>[^<]+<\/title>/, '<title>Kingdoms · Development Test Mode</title>');
const build = process.env.CF_PAGES_COMMIT_SHA || createHash('sha256').update(html).update(read('game.js')).digest('hex');
if (!/^[a-f0-9]{7,64}$/i.test(build)) throw new Error('Invalid build identity');
const short = build.slice(0, 10);
html = replaceRequired(html, /<div class="menu-version">[^<]*<\/div>/, '<div class="menu-version">Development · ' + short + '</div>');
html = replaceRequired(html, /<\/body>/, '<script>const testParams=new URLSearchParams(location.search),requestedView=testParams.get("view"),entry=({new:"test",saves:"continue-tests",combat:"combat"})[requestedView];if(testParams.get("from")==="live"&&entry){window.menuExternalEntry=entry;window.menuExternalBack=page=>{if(page!==entry)return false;location.assign("https://kingdoms.swkraths89.workers.dev/?menu="+(entry==="combat"?"tools":"test-hub"));return true;};}menuPage(entry||"test-hub");</script></body>');
const game = replaceRequired(read('game.js'), /^async function fetchCampaignSettings\(\)\{.*\}$/m, 'async function fetchCampaignSettings(){return campaignSettings;}');
const files = new Set();
html = html.replace(/(?:src|href)="([\w-]+\.(?:js|css))(?:\?[^"]*)?"/g, (match, file) => {
  files.add(file);
  return match.replace(/"[^"]+"/, '"' + file + '?build=' + short + '"');
});
if (!files.has('game.js') || files.has('multiplayer-client.js')) throw new Error('Incorrect Test Mode browser bundle');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });
for (const f of files) {
  if (f === 'game.js') writeFileSync(join(out, f), game);
  else copyFileSync(join(root, f), join(out, f));
}
for (const entry of readdirSync(join(root, 'assets'), { withFileTypes: true })) {
  if (entry.isFile() && /\.(jpg|webp|png)$/i.test(entry.name)) copyFileSync(join(root, 'assets', entry.name), join(out, 'assets', entry.name));
}
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, 'build.json'), JSON.stringify({ branch: 'kingdoms-next', commit: build, mode: 'solo-test' }) + '\n');
writeFileSync(join(out, '404.html'), '<!doctype html><title>Not found</title><p>Not found. <a href="/">Test Mode</a></p>');
// This isolated site does not need ANY browser network requests to APIs.
writeFileSync(join(out, '_headers'), `/*
  Content-Security-Policy: default-src 'self'; connect-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex, nofollow
/
  Cache-Control: no-cache
/index.html
  Cache-Control: no-cache
/build.json
  Cache-Control: no-store
`);
console.log('Built standalone Test Mode ' + short + ' in ' + resolve(out));
