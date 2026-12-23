// node vues.mjs <sortie> w h id[:json] …
import p from 'puppeteer-core'; import fs from 'fs';
const [out, w, h, ...ids] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const b = await p.launch({ browser: 'firefox', executablePath: '/usr/bin/firefox', headless: true, extraPrefsFirefox: { 'webgl.force-enabled': true, 'webgl.disabled': false } });
const g = await b.newPage(); g.on('console', (m) => ['error', 'warn'].includes(m.type()) && console.log(m.text().slice(0, 300))); g.on('pageerror', (e) => console.log('ERR', e.message));
await g.setViewport({ width: 1600, height: 900 }); await g.goto('http://127.0.0.1:8480/modeles/index.html'); await g.waitForFunction('window.pret');
console.log(await g.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'); return c ? c.getParameter(c.RENDERER) : 'pas de webgl'; }));
for (const a of ids) { const k = a.indexOf(':'), id = k < 0 ? a : a.slice(0, k), o = k < 0 ? {} : JSON.parse(a.slice(k + 1)); try { const d = await g.evaluate((i, w, h, o) => window.vue(i, w, h, o), id, +w, +h, o); fs.writeFileSync(`${out}/${o.nom || id}.jpg`, Buffer.from(d.split(',')[1], 'base64')); } catch (e) { console.log(id, e.message); } }
await b.close();
