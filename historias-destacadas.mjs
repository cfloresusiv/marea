// Historias para las destacadas del perfil (Instagram no deja crear destacadas por API: se publican
// las historias y en la app se agrupan con "+ Nuevo").
//   node historias-destacadas.mjs destacadas/historias      → genera tips-*.jpg (1080×1920)
// Los videos "como-usar-*.mp4" e "instalar.mp4" salen de: node video-tutorial.mjs --historias destacadas/historias
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = (process.env.MAREA_URL || 'https://marea.usiv.cl/').replace(/#.*$/, '').replace(/\/?$/, '/');
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PEZ = `<svg width="64" height="64" viewBox="0 0 100 100"><path d="M30 38 Q45 22 66 38 Q45 54 30 38Z" fill="#fff"/><path d="M30 38 L18 29 L18 47Z" fill="#fff"/><circle cx="58" cy="35" r="2.6" fill="#0b5fd6"/><path d="M14 62 Q27 52 40 60 T66 60 T88 56" stroke="#bfe6ff" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;

/** Tips elegidos para la destacada (por título, de marea.usiv.cl/tips.json). */
const ELEGIDOS = [/^Corvina/, /^Lenguado/, /^Presión bajando/, /^Tras el temporal/, /canalones/i, /^Agua clara/, /^Agua turbia/];

function html(tip, i, total) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  body{background:radial-gradient(circle at 20% 10%,#3cc2ff,#1a7ff0 45%,#06398f)}
  .top{position:absolute;top:110px;left:80px;right:80px;display:flex;align-items:center;gap:18px;font-size:40px;font-weight:800;letter-spacing:1px}
  .top span{margin-left:auto;font-size:32px;opacity:.85;font-weight:700}
  .chip{position:absolute;top:300px;left:80px;background:rgba(255,255,255,.2);border-radius:99px;padding:14px 30px;font-size:36px;font-weight:700}
  h1{position:absolute;top:420px;left:80px;right:80px;margin:0;font-size:96px;line-height:1.05;letter-spacing:-2px}
  .card{position:absolute;top:1000px;left:80px;right:80px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:44px;padding:56px;font-size:50px;line-height:1.35;font-weight:600}
  .ok{position:absolute;top:1560px;left:80px;font-size:36px;font-weight:700;opacity:.92}
  .foot{position:absolute;bottom:110px;left:0;right:0;text-align:center}
  .foot b{background:#fff;color:#0a5fd6;border-radius:99px;padding:20px 44px;font-size:46px}
  </style></head><body>
  <div class="top">${PEZ} MAREA <span>${i}/${total}</span></div>
  <div class="chip">💡 Tip de pescador</div>
  <h1>${esc(tip.titulo)}</h1>
  <div class="card">${esc(tip.texto)}</div>
  ${tip.validado ? '<div class="ok">✅ Validado por un pescador local</div>' : ''}
  <div class="foot"><b>marea.usiv.cl</b></div>
  </body></html>`;
}

async function main() {
  const dir = path.resolve(process.argv[2] || 'destacadas/historias');
  fs.mkdirSync(dir, { recursive: true });
  const tips = process.env.TIPS_FILE ? JSON.parse(fs.readFileSync(process.env.TIPS_FILE, 'utf8')) : await fetch(new URL('tips.json', BASE)).then((r) => r.json());
  const lista = ELEGIDOS.map((re) => tips.find((t) => re.test(t.titulo))).filter(Boolean);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const [i, tip] of lista.entries()) {
    await page.setContent(html(tip, i + 1, lista.length), { waitUntil: 'load' });
    const f = path.join(dir, `tips-${i + 1}.jpg`);
    await page.screenshot({ path: f, type: 'jpeg', quality: 90 });
    console.log('Generado', f);
  }
  await browser.close();
}

if (process.argv[1] && process.argv[1].endsWith('historias-destacadas.mjs')) main().catch((e) => { console.error(e); process.exit(1); });
