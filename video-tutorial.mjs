// Video tutorial completo de Marea (vertical 1080×1920): capturas reales de marea.usiv.cl dentro de un
// celular, narración (voz neuronal chilena), subtítulos y música. Se regenera cuando cambia la app:
//   node video-tutorial.mjs [salida.mp4]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import * as audio from './audio.mjs';

const URL_APP = (process.env.MAREA_URL || 'https://marea.usiv.cl/').replace(/#.*$/, '');
const FPS = 24;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** Guion: cada escena = una captura (o tarjeta) + una frase. `pan` desplaza la captura (scroll suave). */
const ESCENAS = [
  { id: 'intro', tarjeta: true, titulo: 'Marea', sub: 'La mejor hora para pescar en tu playa', texto: 'Esto es Marea: la mejor hora para pescar en tu playa. Te muestro cómo usarla en un minuto.' },
  { id: 'hoy', paso: 'Hoy', texto: 'En Hoy ves el índice de pesca, de 0 a 100, y el mejor momento del día para tu playa.' },
  { id: 'elegir', paso: 'Hoy', zoom: true, texto: 'Arriba eliges tu playa y la especie que buscas. El índice se ajusta a cada pez.' },
  { id: 'hora', paso: 'Hora a hora', texto: 'Más abajo, el gráfico hora a hora: verde es buena hora, amarillo regular y naranjo mala.' },
  { id: 'calculo', paso: '¿Cómo se calculó?', pan: 0.35, texto: 'Toca cómo se calculó y verás cada factor: marea, luz, luna, viento, presión, oleaje y temperatura del agua.' },
  { id: 'condiciones', paso: 'Condiciones y marea', pan: 0.4, texto: 'También tienes el viento, el oleaje, la presión y la curva de la marea con la hora de la pleamar.' },
  { id: 'agua', paso: 'Agua y señuelos', texto: 'Marea estima el color del agua y te sugiere los colores de señuelo, según la guía de un pescador local.' },
  { id: 'puntos', paso: 'Dónde lanzar', texto: 'Y te muestra dónde lanzar: los pozones y canalones de la playa.' },
  { id: 'mapa', paso: 'Lugares · Mapa 3D', texto: 'En Lugares tienes un mapa satelital en 3D con el índice de hoy en 30 playas de Chile.' },
  { id: 'playa', paso: 'Lugares · Cómo llegar', texto: 'Toca una playa para volar hasta ella, ver su mejor hora y abrir Waze o Google Maps para llegar.' },
  { id: 'especies', paso: 'Especies', pan: 0.3, texto: 'En Especies están las temporadas, carnadas, técnicas, vedas y tallas mínimas de cada pez.' },
  { id: 'salidas', paso: 'Salidas', texto: 'En Salidas armas la salida con tus amigos y ves cuántos van a cada lugar.' },
  { id: 'instalar', paso: 'Instálala', texto: 'Y es gratis: en iPhone toca Compartir y Agregar a inicio; en Android, Instalar app.' },
  { id: 'outro', tarjeta: true, titulo: 'marea.usiv.cl', sub: 'Un desarrollo de USIV · @mareausiv', texto: 'Marea, un desarrollo de USIV. Entra a marea.usiv.cl. ¡Buena pesca!' },
];

// ---------- 1. capturas de la app real ----------
export async function capturar(dir) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'es-CL', timezoneId: 'America/Santiago', userAgent: IPHONE, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('marea:onboarded', 'true');
      localStorage.setItem('marea:consent', '"denied"');
      localStorage.setItem('marea:spotView', '"mapa"');
    } catch { /* */ }
  });
  const page = await ctx.newPage();
  const shot = async (id, opts = {}) => { const f = path.join(dir, `${id}.png`); await page.screenshot({ path: f, ...opts }); return f; };
  const irA = async (texto, offset = 70) => {
    await page.getByText(texto).first().evaluate((el, o) => {
      const y = el.getBoundingClientRect().top + window.scrollY - o;
      window.scrollTo(0, Math.max(0, y));
    }, offset);
    await page.waitForTimeout(700);
  };
  const tab = async (nombre) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.locator('nav').getByText(nombre, { exact: true }).click(); await page.waitForTimeout(1500); };
  const out = {};
  try {
    await page.goto(URL_APP, { waitUntil: 'networkidle', timeout: 60000 });
    await page.getByText('MEJOR MOMENTO').first().waitFor({ timeout: 45000 });
    await page.waitForTimeout(1500);
    out.hoy = await shot('hoy');
    out.elegir = out.hoy;
    await irA(/hora a hora/i, 110);
    out.hora = await shot('hora');
    await page.getByText(/cómo se calculó/i).first().click();
    await page.waitForTimeout(800);
    await irA(/cómo se calculó/i, 260);
    out.calculo = await shot('calculo', { fullPage: true }); // panorámica: se recorre con "pan"
    await page.getByText(/cómo se calculó/i).first().click();
    await page.waitForTimeout(500);
    await irA(/^Condiciones/);
    out.condiciones = await shot('condiciones', { fullPage: true });
    await irA(/color del agua y señuelos/i);
    out.agua = await shot('agua');
    await irA(/puntos clave/i);
    out.puntos = await shot('puntos');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: /^Cómo$/ }).first().click().catch(() => {});
    await page.waitForTimeout(900);
    out.instalar = await shot('instalar');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    await tab('Lugares');
    await page.waitForFunction(() => window.__marea && window.__marea.ranked.length > 0, null, { timeout: 60000 }).catch(() => log('AVISO: el mapa no trajo el índice a tiempo'));
    await page.waitForTimeout(6000);
    out.mapa = await shot('mapa');
    const mejor = await page.evaluate(() => window.__marea?.ranked[0]?.id);
    if (mejor) {
    await page.evaluate((id) => {
      const m = window.__marea; const s = m.ranked.find((x) => x.id === id);
      m.select(id);
      m.map.jumpTo({ center: [s.lon, s.lat], zoom: 13.8, pitch: 66, bearing: -25, padding: { top: 0, bottom: 260, left: 0, right: 0 } });
    }, mejor);
    await page.evaluate(() => new Promise((r) => { window.__marea.map.once('idle', r); setTimeout(r, 8000); }));
    await page.waitForTimeout(800);
    out.playa = await shot('playa');
    }

    await tab('Especies');
    out.especies = await shot('especies', { fullPage: true });
    await tab('Salidas');
    out.salidas = await shot('salidas');
  } finally {
    await browser.close();
  }
  return out;
}

// ---------- 2. render cuadro a cuadro ----------
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function html(escenas) {
  const data = escenas.map((e) => ({ id: e.id, ini: e.ini, dur: e.dur, tarjeta: !!e.tarjeta, titulo: e.titulo || '', sub: e.sub || '', paso: e.paso || '', texto: e.texto, img: e.img || '', pan: e.pan || 0, zoom: !!e.zoom, n: e.n }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  body{background:radial-gradient(circle at 25% 8%,#3cc2ff,#1a7ff0 45%,#06398f)}
  .esc{position:absolute;inset:0;opacity:0}
  .paso{position:absolute;top:96px;left:0;right:0;text-align:center}
  .paso b{display:inline-block;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.3);border-radius:99px;padding:14px 34px;font-size:40px;letter-spacing:.5px}
  .paso i{font-style:normal;opacity:.8;margin-right:14px}
  .phone{position:absolute;left:50%;top:210px;width:600px;height:1298px;margin-left:-300px;border-radius:92px;background:#0b0b0f;padding:18px;box-sizing:border-box;box-shadow:0 40px 100px rgba(0,20,60,.55),inset 0 0 0 3px #2a2a30}
  .screen{position:relative;width:100%;height:100%;border-radius:76px;overflow:hidden;background:#f2f2f7}
  .screen img{position:absolute;left:0;top:0;width:100%;transform-origin:50% 0}
  .island{position:absolute;top:40px;left:50%;margin-left:-80px;width:160px;height:46px;border-radius:26px;background:#000}
  .cap{position:absolute;left:70px;right:70px;bottom:120px;text-align:center;font-size:50px;font-weight:800;line-height:1.22;text-shadow:0 4px 24px rgba(0,0,0,.45)}
  .card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 90px}
  .card .logo{width:260px;height:260px;border-radius:60px;background:linear-gradient(160deg,#3cc2ff,#0a5fd6);display:grid;place-items:center;box-shadow:0 30px 80px rgba(0,0,0,.35)}
  .card h1{font-size:120px;margin:60px 0 10px;letter-spacing:-3px}
  .card p{font-size:46px;opacity:.9;margin:0}
  .marca{position:absolute;bottom:40px;left:0;right:0;text-align:center;font-size:30px;font-weight:700;opacity:.75}
  </style></head><body>
  ${data.map((e, i) => e.tarjeta ? `
  <div class="esc" id="e${i}"><div class="card">
    <div class="logo"><svg width="190" height="190" viewBox="0 0 100 100"><path d="M30 38 Q45 22 66 38 Q45 54 30 38Z" fill="#fff"/><path d="M30 38 L18 29 L18 47Z" fill="#fff"/><circle cx="58" cy="35" r="2.6" fill="#0b5fd6"/><path d="M14 62 Q27 52 40 60 T66 60 T88 56" stroke="#bfe6ff" stroke-width="6" fill="none" stroke-linecap="round"/></svg></div>
    <h1>${esc(e.titulo)}</h1><p>${esc(e.sub)}</p></div>
    <div class="cap" style="bottom:200px">${esc(e.texto)}</div></div>` : `
  <div class="esc" id="e${i}">
    <div class="paso"><b><i>${e.n}</i>${esc(e.paso)}</b></div>
    <div class="phone"><div class="screen"><img id="i${i}" src="${e.img}"></div><div class="island"></div></div>
    <div class="cap">${esc(e.texto)}</div>
  </div>`).join('')}
  <div class="marca">marea.usiv.cl · @mareausiv</div>
  <script>
    const E = ${JSON.stringify(data.map(({ img, ...r }) => r))};
    const ease = (x) => x < .5 ? 2*x*x : 1 - Math.pow(-2*x + 2, 2) / 2;
    window.render = (t) => {
      E.forEach((e, i) => {
        const el = document.getElementById('e' + i);
        const lt = t - e.ini;
        const F = 0.35;
        let o = 0;
        if (lt >= -F && lt <= e.dur + F) o = Math.min(1, (lt + F) / F, (e.dur + F - lt) / F);
        el.style.opacity = Math.max(0, o);
        if (o > 0 && !e.tarjeta) {
          const img = document.getElementById('i' + i);
          const x = Math.max(0, Math.min(1, lt / e.dur));
          const scr = img.parentElement.clientHeight;
          const extra = Math.max(0, img.clientHeight - scr);
          const y = e.pan ? -extra * e.pan * ease(x) : 0;
          const z = e.zoom ? 1 + 0.35 * ease(Math.min(1, x * 1.6)) : 1 + 0.03 * x;
          img.style.transform = 'translateY(' + y + 'px) scale(' + z + ')';
        }
        el.style.transform = o > 0 && o < 1 ? 'translateY(' + ((1 - o) * 30) + 'px)' : 'none';
      });
    };
  </script></body></html>`;
}

/** Renderiza una lista de escenas a un mp4 con voz y música. `n0` = numeración inicial de los pasos. */
async function renderizarVideo(lista, cap, salida, hoy, n0 = 0) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-video-'));
  try {
    let t = 0.3, n = n0;
    const escenas = [];
    const voces = [];
    for (const e of lista) {
      if (!e.tarjeta && !cap[e.id]) { log('Sin captura, salto escena', e.id); continue; }
      const v = await audio.prepararVoz([{ t: 0, texto: e.texto }], log);
      const dur = Math.max(2.5, (v ? v.duracion : 4) + 0.15);
      if (v) for (const x of v.voces) voces.push({ ...x, t: t + 0.15 });
      escenas.push({ ...e, ini: t, dur, n: e.tarjeta ? '' : ++n, img: e.tarjeta ? '' : 'data:image/png;base64,' + fs.readFileSync(cap[e.id]).toString('base64') });
      t += dur + 0.25;
    }
    const total = t + 0.6;
    log(`${path.basename(salida)}: ${escenas.length} escenas, ${total.toFixed(1)} s`);
    const frames = path.join(tmp, 'frames');
    fs.mkdirSync(frames);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html(escenas), { waitUntil: 'load' });
    await page.waitForTimeout(500);
    const N = Math.round(total * FPS);
    for (let i = 0; i < N; i++) {
      await page.evaluate((x) => window.render(x), i / FPS);
      await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 86 });
      if (i % 480 === 0) log(`  ${i}/${N}`);
    }
    await browser.close();
    const mudo = path.join(tmp, 'mudo.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', mudo]);
    const musica = await audio.musicaDelDia(hoy, log);
    audio.mezclar(mudo, salida, voces, musica ? { ...musica } : null, log);
    return { segundos: total, musica: musica?.tema ?? null };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Partes para historias (máx. 60 s cada una), cortadas entre pasos. */
export const PARTES_HISTORIAS = [
  { archivo: 'como-usar-1.mp4', ids: ['intro', 'hoy', 'elegir', 'hora', 'calculo'] },
  { archivo: 'como-usar-2.mp4', ids: ['condiciones', 'agua', 'puntos'] },
  { archivo: 'como-usar-3.mp4', ids: ['mapa', 'playa', 'especies', 'salidas', 'outro'] },
  { archivo: 'instalar.mp4', ids: ['instalar', 'outro'] },
];

async function main() {
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
  const iH = process.argv.indexOf('--historias');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-tutorial-'));
  try {
    log('Capturando la app…');
    const cap = await capturar(tmp);
    if (iH > 0) {
      const dir = path.resolve(process.argv[iH + 1] || 'historias');
      fs.mkdirSync(dir, { recursive: true });
      let n = 0;
      for (const parte of PARTES_HISTORIAS) {
        const lista = parte.ids.map((id) => ESCENAS.find((e) => e.id === id)).filter(Boolean);
        const r = await renderizarVideo(lista, cap, path.join(dir, parte.archivo), hoy, parte.archivo === 'instalar.mp4' ? 0 : n);
        if (parte.archivo !== 'instalar.mp4') n += lista.filter((e) => !e.tarjeta).length;
        log(`Listo ${parte.archivo} (${r.segundos.toFixed(1)} s)${r.segundos > 60 ? ' ⚠️ más de 60 s' : ''}`);
      }
      return;
    }
    const salida = path.resolve(process.argv[2] || 'video-tutorial-marea.mp4');
    const r = await renderizarVideo(ESCENAS, cap, salida, hoy);
    log(`Listo: ${salida}${r.musica ? ` · música “${r.musica}” (crédito: ${audio.creditoMusica(r.musica)})` : ''}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && process.argv[1].endsWith('video-tutorial.mjs')) main().catch((e) => { console.error('ERROR:', e); process.exit(1); });
