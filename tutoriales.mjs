// Contenido "Cómo usar Marea": capturas reales de marea.usiv.cl dentro de un celular,
// con 3 pasos simples, y un reel grabado del mapa satelital 3D.
import fs from 'node:fs';
import path from 'node:path';

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HASH = '#comousarmarea #pescachile #pescadeorilla #surfcasting #mareausiv';

/** Rotan: uno por publicación (viernes y domingo por defecto). */
export const TUTORIALES = [
  {
    id: 'desafio', tab: 'Juegos', abrir: /^Jugar ahora$|^Ver mi resultado/, promo: true,
    titulo: 'Desafío Marea: ¿armas la salida perfecta?',
    pasos: ['Abre marea.usiv.cl y toca 🎮 Juegos → Desafío diario.', 'Elige especie, hora y carnada con el pronóstico real de hoy.', 'Pesca con responsabilidad, suma puntos y comparte: ¿me ganas?'],
    texto: 'Nuevo en Marea: un desafío de pesca cada día, el mismo para todos. Con el mar real de hoy, la normativa oficial y 4 decisiones. ¿Cuántos puntos sacas? 🏆',
  },
  {
    id: 'pesca-al-vuelo', tab: 'Juegos', bajarA: /Pesca al Vuelo/, margen: 330, promo: true,
    titulo: 'Pesca al Vuelo: el juego de Marea en TikTok',
    pasos: ['Abre el efecto “Pesca al Vuelo” de @mareausiv en TikTok.', 'Mueve la cabeza para llevar la red y atrapar peces.', 'Esquiva jaibas y basura: tienes 30 segundos. ¡Graba tu récord!'],
    texto: 'Nuevo juego de Marea en TikTok: tu cabeza mueve la red y atrapas los peces que saltan. 🐟 +1, 🐠 dorado +3, 🦀 y basura te quitan vidas. ¿Cuántos sacas en 30 segundos?',
    emoji: '🎮', etiqueta: 'JUEGO EN TIKTOK',
    cta: (conLink) => (conLink ? 'Juega en TikTok 👉 https://vt.tiktok.com/ZSsG8DNux/' : 'Juégalo en TikTok: busca “Pesca al Vuelo” en @mareausiv 🎮'),
    pie: 'Etiquétanos con tu puntaje 👇',
    hash: '#pescaalvuelo #juegotiktok #pescachile #mareausiv',
  },
  {
    id: 'mejor-hora', tab: 'Hoy',
    titulo: '¿A qué hora conviene pescar hoy?',
    pasos: ['Elige tu playa arriba, bajo “Pesca de hoy”.', 'Mira el índice de 0 a 100 y el MEJOR MOMENTO.', 'Baja al gráfico para ver cada hora del día.'],
    texto: 'Marea, luna, viento, oleaje y presión en un solo número: el índice de pesca. Así lo lees en 10 segundos 👇',
  },
  {
    id: 'mapa-3d', tab: 'Lugares', mapa: true,
    titulo: 'Mapa 3D: dónde pescar hoy',
    pasos: ['Abre Lugares → 🛰️ Mapa 3D.', 'Cada pin muestra el índice de hoy. Los 3 mejores laten.', 'Toca un pin y vuela a la playa. ▶︎ Recorrido te muestra las 5 mejores.'],
    texto: 'Nuevo en Marea: un mapa satelital en 3D con el índice de pesca de hoy en 30 playas de Chile, de Arica a Punta Arenas 🌎',
  },
  {
    id: 'senuelos', tab: 'Hoy', bajarA: /color del agua/i,
    titulo: '¿Qué color de señuelo uso hoy?',
    pasos: ['En Hoy, baja a “Color del agua y señuelos”.', 'Marea estima si el agua está clara o turbia.', 'Te sugiere colores según la guía de un pescador local.'],
    texto: 'Agua clara, algo turbia o turbia: cada una pide colores distintos. Marea te dice cuál usar 🎣',
  },
  {
    id: 'como-se-calcula', tab: 'Hoy', abrir: /cómo se calculó/i,
    titulo: '¿Cómo se calcula el índice?',
    pasos: ['Toca “¿Cómo se calculó?” bajo el gráfico.', 'Ves cada factor: marea, luna, luz, viento, oleaje, presión y agua.', 'Datos de Open-Meteo + reglas validadas por pescadores.'],
    texto: 'Nada de magia: cada punto del índice tiene una razón. Así puedes ver el detalle hora por hora 🔍',
  },
  {
    id: 'salidas', tab: 'Salidas',
    titulo: 'Arma tu salida y avisa quién va',
    pasos: ['En Hoy toca “Armar salida a esta hora”.', 'Guarda el lugar, la hora y la especie.', 'Comparte con tus amigos y mira cuántos van a ese lugar.'],
    texto: 'Organiza la salida con los amigos sin mil mensajes: lugar, hora y quiénes van ✅',
  },
  {
    id: 'instalar', tab: 'Hoy', abrir: /^Cómo$/,
    titulo: 'Déjala en tu pantalla de inicio',
    pasos: ['Abre marea.usiv.cl en Safari o Chrome.', 'iPhone: Compartir → “Agregar a inicio”. Android: ⋮ → “Instalar app”.', 'Listo: se abre como una app y se actualiza sola.'],
    texto: 'Marea no necesita App Store ni Play Store: la instalas desde el navegador en 10 segundos 📲 Si estás en Instagram, ábrela primero en Safari o Chrome.',
  },
  {
    id: 'especies', tab: 'Especies',
    titulo: 'Especies, vedas y tallas mínimas',
    pasos: ['Abre Especies para ver qué hay en temporada.', 'Cada ficha trae carnada, técnica y dato de pescador.', 'Revisa vedas, tallas mínimas y cuántas puedes llevar.'],
    texto: 'Corvina, lenguado, róbalo, pejerrey y más: cuándo y cómo buscarlos, y la normativa al día 📋',
  },
];

export function elegirTutorial(hoy, dia) {
  const semana = Math.floor((Date.parse(hoy) - Date.parse('2026-01-02')) / (7 * 864e5));
  const i = semana * 2 + (dia === 0 ? 1 : 0);
  return TUTORIALES[((i % TUTORIALES.length) + TUTORIALES.length) % TUTORIALES.length];
}

async function abrirApp(browser, mareaUrl, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'es-CL', timezoneId: 'America/Santiago',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    ...opts,
  });
  // Sin bienvenida ni banner de cookies; analítica rechazada para no ensuciar las estadísticas.
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('marea:onboarded', 'true');
      localStorage.setItem('marea:consent', '"denied"');
      localStorage.setItem('marea:spotView', '"mapa"');
    } catch { /* sin storage */ }
  });
  const page = await ctx.newPage();
  await page.goto(mareaUrl.replace(/#.*$/, ''), { waitUntil: 'networkidle', timeout: 60000 });
  await page.getByText('MEJOR MOMENTO', { exact: false }).first().waitFor({ timeout: 45000 });
  return { ctx, page };
}

async function irATab(page, tab) {
  if (tab === 'Hoy') return;
  await page.locator('nav').getByText(tab, { exact: true }).last().click();
  await page.waitForTimeout(1500);
}

/** Captura de la app real para un tutorial (PNG, 1170×2532). */
export async function capturar(browser, mareaUrl, t, archivo) {
  const { ctx, page } = await abrirApp(browser, mareaUrl);
  try {
    await irATab(page, t.tab);
    if (t.mapa) await page.waitForTimeout(12000); // globo + vuelo a Chile + índice
    if (t.bajarA) {
      if (t.margen) {
        // deja el texto a `margen` px del borde superior (para que se vea la tarjeta completa)
        await page.getByText(t.bajarA).first().evaluate((el, m) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - m), t.margen);
      } else {
        await page.getByText(t.bajarA).first().scrollIntoViewIfNeeded();
        await page.evaluate(() => window.scrollBy(0, -90));
      }
      await page.waitForTimeout(800);
    }
    if (t.abrir) {
      await page.getByText(t.abrir).first().click();
      await page.waitForTimeout(1500);
    }
    await page.screenshot({ path: archivo });
  } finally {
    await ctx.close();
  }
}

/** Post 1080×1350: título, pasos y la captura dentro de un celular. */
export function htmlTutorial(t, capturaDataUrl, PEZ) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1350px;overflow:hidden}
  body{background:radial-gradient(circle at 20% 10%,#3cc2ff,#1a7ff0 45%,#073f99);font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  .tag{position:absolute;left:64px;top:60px;display:flex;align-items:center;gap:14px;font-size:30px;font-weight:700;letter-spacing:1px}
  .tag span{background:rgba(255,255,255,.2);border-radius:99px;padding:8px 20px;font-size:24px}
  h1{position:absolute;left:64px;top:140px;width:470px;margin:0;font-size:64px;line-height:1.05;letter-spacing:-1.5px}
  ol{position:absolute;left:64px;top:520px;width:450px;margin:0;padding:0;list-style:none;counter-reset:p}
  li{counter-increment:p;position:relative;padding-left:78px;margin-bottom:38px;font-size:32px;line-height:1.25;font-weight:600}
  li::before{content:counter(p);position:absolute;left:0;top:-4px;width:56px;height:56px;border-radius:50%;background:#fff;color:#0a5fd6;display:grid;place-items:center;font-weight:800;font-size:30px}
  .phone{position:absolute;right:56px;top:70px;width:452px;height:978px;border-radius:72px;background:#0b0b0f;padding:16px;box-sizing:border-box;box-shadow:0 30px 80px rgba(0,20,60,.55),inset 0 0 0 3px #2a2a30}
  .screen{width:100%;height:100%;border-radius:58px;overflow:hidden;background:#000}
  .screen img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
  .island{position:absolute;top:34px;left:50%;margin-left:-62px;width:124px;height:36px;border-radius:20px;background:#000}
  .foot{position:absolute;left:64px;right:64px;bottom:56px;display:flex;justify-content:space-between;align-items:center;font-size:32px;font-weight:700}
  .url{background:#fff;color:#0a5fd6;border-radius:99px;padding:14px 30px}
  </style></head><body>
  <div class="tag">${PEZ(54)} MAREA <span>${t.etiqueta || (t.promo ? 'NUEVO · JUEGA GRATIS' : 'CÓMO USAR')}</span></div>
  <h1>${esc(t.titulo)}</h1>
  <ol>${t.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>
  <div class="phone"><div class="screen"><img src="${capturaDataUrl}"></div><div class="island"></div></div>
  <div class="foot"><span class="url">marea.usiv.cl</span><span>@mareausiv</span></div>
  </body></html>`;
}

export function textoTutorial(t, conLink) {
  if (t.promo) {
    return [
      `${t.emoji || '🏆'} ${t.titulo}`,
      '',
      t.texto,
      '',
      ...t.pasos.map((p, i) => `${i + 1}️⃣ ${p}`),
      '',
      t.cta ? t.cta(conLink) : conLink ? 'Juega gratis 👉 https://marea.usiv.cl/#desafio' : 'Juega gratis en marea.usiv.cl (link en la bio) 👆',
      t.pie || 'Comenta tu puntaje 👇',
      '',
      t.hash || '#desafiomarea #pescachile #pescadeorilla #surfcasting #mareausiv',
    ].join('\n');
  }
  return [
    `📲 Cómo usar Marea: ${t.titulo}`,
    '',
    t.texto,
    '',
    ...t.pasos.map((p, i) => `${i + 1}️⃣ ${p}`),
    '',
    conLink ? 'Pruébala gratis 👉 https://marea.usiv.cl' : 'Pruébala gratis en marea.usiv.cl (link en la bio) 👆',
    '',
    HASH,
  ].join('\n');
}

/** Overlay transparente 1080×1920 para el reel del mapa (título arriba, URL abajo). */
function htmlOverlayReel(t, PEZ) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1920px;background:transparent;font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  .top{position:absolute;left:0;right:0;top:0;height:420px;background:linear-gradient(180deg,rgba(0,15,40,.85),rgba(0,15,40,0));padding:90px 70px 0;box-sizing:border-box}
  .tag{display:flex;align-items:center;gap:14px;font-size:34px;font-weight:700;letter-spacing:1px}
  h1{margin:18px 0 0;font-size:76px;line-height:1.05;letter-spacing:-1.5px;text-shadow:0 4px 20px rgba(0,0,0,.4)}
  .bot{position:absolute;left:0;right:0;bottom:0;height:300px;background:linear-gradient(0deg,rgba(0,15,40,.85),rgba(0,15,40,0));display:flex;align-items:flex-end;justify-content:center;padding-bottom:110px;box-sizing:border-box}
  .url{background:#fff;color:#0a5fd6;border-radius:99px;padding:18px 40px;font-size:44px;font-weight:800}
  </style></head><body>
  <div class="top"><div class="tag">${PEZ(60)} MAREA · CÓMO USAR</div><h1>${esc(t.titulo)}</h1></div>
  <div class="bot"><span class="url">marea.usiv.cl</span></div>
  </body></html>`;
}

/**
 * Reel del mapa, cuadro a cuadro: la app real (Mapa 3D en pantalla completa) con la cámara
 * movida por el robot. En cada cuadro espera a que carguen las imágenes satelitales, así no
 * quedan tramos negros aunque el computador sea lento. 1080×1920, 15 fps, ~21 s, audio mudo.
 */
export async function reelMapa(chromium, mareaUrl, t, archivo, PEZ, log = console.log) {
  const { execFileSync } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(path.dirname(archivo), '.frames-mapa-'));
  const FPS = 15;
  const limite = Date.now() + 20 * 60_000; // si el computador es muy lento, se usa la imagen
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const { ctx, page } = await abrirApp(browser, mareaUrl, { viewport: { width: 432, height: 768 }, deviceScaleFactor: 2.5 });
    await irATab(page, 'Lugares');
    await page.getByRole('button', { name: /pantalla completa/i }).click();
    await page.waitForFunction(() => window.__marea && window.__marea.ranked.length > 0, null, { timeout: 60000 });
    await page.addStyleTag({ content: '.maplibregl-ctrl-top-right,.maplibregl-ctrl-bottom-right,.map-actions,.map-top,.map-legend{display:none!important}.map-card{bottom:110px!important}' });
    const top = await page.evaluate(() => window.__marea.ranked.slice(0, 3));
    log('Reel del mapa: ' + top.map((x) => x.name).join(', '));

    // Guion de cámara: del espacio a Chile y luego vuelo a los 3 mejores lugares.
    const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    const lerp = (a, b, x) => a + (b - a) * x;
    const chile = { lon: -71.5, lat: -35, zoom: 3.6, pitch: 30, bearing: 0 };
    const tramos = [{ from: { lon: -60, lat: -20, zoom: 1.2, pitch: 0, bearing: 0 }, to: chile, seg: 2.5, sel: null, bump: 0 }];
    let prev = chile;
    for (const s of top) {
      const cerca = { lon: s.lon, lat: s.lat, zoom: s.habitat === 'desembocadura' ? 12.8 : 13.6, pitch: 66, bearing: -30 };
      tramos.push({ from: prev, to: cerca, seg: 4, sel: null, bump: prev === chile ? 0 : 2.5 });
      tramos.push({ from: cerca, to: { ...cerca, bearing: cerca.bearing + 25 }, seg: 2.2, sel: s.id, bump: 0, lineal: true });
      prev = { ...cerca, bearing: cerca.bearing + 25 };
    }

    let n = 0;
    for (const tr of tramos) {
      await page.evaluate((id) => window.__marea.select(id), tr.sel);
      const frames = Math.round(tr.seg * FPS);
      for (let i = 0; i < frames; i++) {
        if (Date.now() > limite) throw new Error('el reel del mapa tardó más de 20 min');
        const x = tr.lineal ? i / frames : ease(i / frames);
        const cam = {
          center: [lerp(tr.from.lon, tr.to.lon, x), lerp(tr.from.lat, tr.to.lat, x)],
          zoom: lerp(tr.from.zoom, tr.to.zoom, x) - tr.bump * Math.sin(Math.PI * x),
          pitch: lerp(tr.from.pitch, tr.to.pitch, x),
          bearing: lerp(tr.from.bearing, tr.to.bearing, x),
        };
        await page.evaluate((c) => new Promise((res) => {
          const m = window.__marea.map;
          m.jumpTo({ ...c, padding: { top: 0, bottom: 240, left: 0, right: 0 } });
          const done = () => res();
          m.once('idle', done);
          setTimeout(done, 2500);
        }), cam);
        await page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
      }
    }
    await ctx.close();

    const overlay = path.join(tmp, 'overlay.png');
    const p = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await p.setContent(htmlOverlayReel(t, PEZ), { waitUntil: 'load' });
    await p.screenshot({ path: overlay, omitBackground: true });
    await p.close();

    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f%04d.jpg'), '-i', overlay,
      '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-filter_complex', '[0:v]scale=1080:1920,fps=30[v];[v][1:v]overlay=0:0,format=yuv420p[out]',
      '-map', '[out]', '-map', '2:a', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
      '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', archivo]);
    log(`Reel del mapa listo: ${n} cuadros (${archivo})`);
    return top;
  } finally {
    await browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
