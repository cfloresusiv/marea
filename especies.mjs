// Marea · contenido de especies (ficha semanal, pesca responsable y avisos de veda / temporada)
// Todo se lee de https://marea.usiv.cl/#especies: nunca se inventan tallas, límites ni fechas.

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const soloEmoji = (s) => s.length <= 4 && !/[\p{L}\p{N}]/u.test(s);

// ---------- lectura ----------
export function parsearListaEspecies(texto) {
  const L = texto.split('\n').map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < L.length - 2; i++) {
    // patrón: emoji / Nombre / "Lugar · Lugar" / [✅] / [Temporada|En veda] / ›
    if (soloEmoji(L[i]) && /^[\p{L}][\p{L} ()]+$/u.test(L[i + 1]) && /·|^Playa$|^Embarcado$|^Roquer|^Muelle|^Desembocadura/.test(L[i + 2])) {
      const e = { emoji: L[i], nombre: L[i + 1], lugares: L[i + 2].split('·').map((s) => s.trim()), validado: false, estado: '' };
      let j = i + 3;
      for (; j < L.length && j < i + 7 && L[j] !== '›'; j++) {
        if (L[j] === '✅') e.validado = true;
        else if (/^(temporada|en veda)$/i.test(L[j])) e.estado = L[j];
      }
      out.push(e);
      i = j;
    }
  }
  return out;
}

export function parsearFicha(texto, nombre) {
  const L = texto.split('\n').map((s) => s.trim()).filter(Boolean);
  // la ficha empieza donde aparece "Nombre / emoji / Nombre"
  let s = -1;
  for (let i = 0; i < L.length - 2; i++) if (L[i] === nombre && soloEmoji(L[i + 1]) && L[i + 2] === nombre) s = i;
  if (s < 0) throw new Error(`No encontré la ficha de ${nombre}`);
  const F = L.slice(s);
  const entre = (ini, fin) => {
    const a = F.findIndex((x) => ini.test(x));
    if (a < 0) return [];
    let b = F.findIndex((x, k) => k > a && fin.test(x));
    if (b < 0) b = Math.min(F.length, a + 12);
    return F.slice(a + 1, b).filter((x) => !soloEmoji(x));
  };
  return {
    nombre,
    emoji: F[1],
    cientifico: F[3] || '',
    descripcion: F[4] || '',
    reglas: entre(/VALIDADO POR PESCADOR LOCAL/i, /^Estas reglas|NORMATIVA OFICIAL|^TEMPORADA$/i),
    normativa: entre(/NORMATIVA OFICIAL/i, /^Fuentes|^Revisado|^TEMPORADA$/i),
    fuentes: (F.find((x) => /^Fuentes:/i.test(x)) || '').replace(/^Fuentes:\s*/i, ''),
    condiciones: entre(/^CONDICIONES IDEALES$/i, /^DÓNDE$/i).map((x) => x.replace(/^[^\p{L}\d±]+/u, '').trim()).filter(Boolean),
    donde: entre(/^DÓNDE$/i, /PUNTOS CLAVE|DÓNDE LANZAR/i).map((x) => x.replace(/^[^\p{L}]+/u, '').trim()).filter(Boolean),
  };
}

async function abrirEspecies(browser, url) {
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, locale: 'es-CL', timezoneId: 'America/Santiago' });
  await page.goto(url.replace(/#.*$/, '') + '#especies', { waitUntil: 'networkidle', timeout: 60000 });
  for (const n of [/omitir/i, /no, gracias/i]) {
    const b = page.getByRole('button', { name: n });
    if (await b.count()) await b.first().click().catch(() => {});
  }
  await page.getByText(/en temporada este mes|Especies/i).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  return page;
}
const textoPagina = (page) => page.evaluate(() => (document.querySelector('main') || document.body).innerText);

export async function leerEspecies(browser, url) {
  const page = await abrirEspecies(browser, url);
  try { return parsearListaEspecies(await textoPagina(page)); } finally { await page.close(); }
}

export async function leerFicha(browser, url, nombre) {
  const page = await abrirEspecies(browser, url);
  try {
    const boton = page.locator('button').filter({ hasText: new RegExp('^\\S*\\s*' + nombre.replace(/[()]/g, '\\$&')) }).first();
    await boton.click();
    await page.waitForTimeout(1200);
    return parsearFicha(await textoPagina(page), nombre);
  } finally { await page.close(); }
}

// ---------- fechas de veda / temporada ----------
function fechaDe(texto, anioRef) {
  const m = texto.match(/(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i);
  if (!m) return null;
  const mes = MESES.indexOf(m[2].toLowerCase());
  return `${anioRef}-${String(mes + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}
const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Devuelve {tipo:'abre'|'abre-manana'|'cierra-manana', especie, fecha} si hoy corresponde un aviso.
export function avisoTemporada(ficha, hoy) {
  const anio = Number(hoy.slice(0, 4));
  for (const linea of [...ficha.reglas, ...ficha.normativa]) {
    if (/temporada .*comienza|abre/i.test(linea) || /veda hasta/i.test(linea)) {
      const calc = (a) => { const x = fechaDe(linea, a); return x && /veda hasta/i.test(linea) ? sumarDias(x, 1) : x; }; // la veda "hasta el X" abre el día siguiente
      let f = calc(anio);
      if (!f) continue;
      if (f < sumarDias(hoy, -1)) f = calc(anio + 1);
      if (f === hoy) return { tipo: 'abre', especie: ficha.nombre, fecha: f };
      if (f === sumarDias(hoy, 1)) return { tipo: 'abre-manana', especie: ficha.nombre, fecha: f };
    }
    if (/veda desde|comienza la veda|inicia la veda/i.test(linea)) {
      const f = fechaDe(linea, anio);
      if (f === sumarDias(hoy, 1)) return { tipo: 'cierra-manana', especie: ficha.nombre, fecha: f };
    }
    // Formato de la app: "Veda: del 1 de octubre al 30 de noviembre (...)".
    const rango = linea.match(/veda:?\s+del\s+(\d{1,2} de \p{L}+)\s+al\s+(\d{1,2} de \p{L}+)/iu);
    if (rango) {
      const desde = fechaDe(rango[1], anio);
      if (desde === sumarDias(hoy, 1)) return { tipo: 'cierra-manana', especie: ficha.nombre, fecha: desde };
      const finDe = (a) => { const x = fechaDe(rango[2], a); return x && sumarDias(x, 1); }; // abre el día después del fin de la veda
      for (const f of [finDe(anio - 1), finDe(anio)]) {
        if (f === hoy) return { tipo: 'abre', especie: ficha.nombre, fecha: f };
        if (f === sumarDias(hoy, 1)) return { tipo: 'abre-manana', especie: ficha.nombre, fecha: f };
      }
    }
  }
  return null;
}

// ---------- imágenes (1080x1350, formato 4:5) ----------
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function lienzo45(inner, PEZ, titulo) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1350px;overflow:hidden}
  body{background:linear-gradient(180deg,#2fb4ff,#1a7ff0 50%,#0a4fb8);font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  .box{position:relative;width:1080px;height:1350px;box-sizing:border-box;padding:64px 72px}
  .card{background:rgba(255,255,255,.15);border-radius:32px;padding:26px 32px}
  .chip{display:inline-block;background:rgba(255,255,255,.2);border-radius:99px;padding:10px 24px;font-size:28px;font-weight:600;margin:0 10px 12px 0}
  .h{font-size:28px;letter-spacing:2px;opacity:.9;margin:30px 0 12px}
  .foot{position:absolute;left:72px;right:72px;bottom:52px;display:flex;justify-content:space-between;font-size:30px;font-weight:700}
  </style></head><body><div class="box">
  <div style="display:flex;align-items:center;gap:14px">${PEZ(76)}<span style="font-size:42px;font-weight:800">${esc(titulo)}</span></div>
  ${inner}</div></body></html>`;
}

export function htmlFicha(f, e, PEZ) {
  return lienzo45(`
  <div style="font-size:96px;font-weight:900;line-height:1;margin-top:24px">${esc(f.emoji)} ${esc(f.nombre)}</div>
  <div style="font-size:32px;font-style:italic;opacity:.85;margin-top:8px">${esc(f.cientifico)}${e && e.estado ? ` · <b style="font-style:normal">${esc(e.estado)}</b>` : ''}</div>
  <div class="card" style="font-size:34px;line-height:1.35;margin-top:26px">${esc(f.descripcion)}</div>
  ${f.reglas.length ? `<div class="h">✅ CONSEJO DE PESCADOR LOCAL</div><div style="font-size:32px;line-height:1.35">${f.reglas.slice(0, 2).map(esc).join('<br>')}</div>` : ''}
  ${f.condiciones.length ? `<div class="h">🎯 CONDICIONES IDEALES</div><div>${f.condiciones.slice(0, 6).map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
  ${f.donde.length ? `<div class="h">📍 DÓNDE</div><div>${f.donde.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
  <div class="foot"><span>Ficha completa y mejor hora 👉</span><span>marea.usiv.cl</span></div>`, PEZ, 'Especie de la semana');
}

export function htmlNormativa(f, PEZ) {
  const lineas = f.normativa.slice(0, 5);
  return lienzo45(`
  <div style="font-size:84px;font-weight:900;line-height:1.02;margin-top:28px">⚖️ ${esc(f.nombre)}: pesca responsable</div>
  <div style="display:grid;gap:18px;margin-top:34px">${lineas.map((l) => `<div class="card" style="font-size:36px;line-height:1.3">${esc(l)}</div>`).join('')}</div>
  <div style="font-size:24px;opacity:.85;margin-top:26px;line-height:1.3">Fuente: ${esc(f.fuentes || 'Subpesca / Sernapesca')}. Ante dudas, manda la norma oficial.</div>
  <div class="foot"><span>🐟 Respeta tallas y vedas</span><span>marea.usiv.cl</span></div>`, PEZ, 'Pesca responsable');
}

export function htmlAviso(a, f, PEZ) {
  const titulo = a.tipo === 'abre' ? `¡Hoy parte la temporada de ${f.nombre}!` : a.tipo === 'abre-manana' ? `Mañana parte la temporada de ${f.nombre}` : `Mañana comienza la veda de ${f.nombre}`;
  return lienzo45(`
  <div style="font-size:210px;text-align:center;margin-top:70px">${esc(f.emoji)}</div>
  <div style="font-size:92px;font-weight:900;line-height:1.05;text-align:center;margin-top:20px">${esc(titulo)}</div>
  <div class="card" style="font-size:34px;line-height:1.35;margin-top:44px">${esc(f.reglas[0] || f.descripcion)}</div>
  ${f.normativa.length ? `<div style="font-size:30px;line-height:1.35;margin-top:24px;opacity:.95">⚖️ ${f.normativa.filter((l) => !/veda/i.test(l)).slice(0, 2).map(esc).join('<br>⚖️ ')}</div>` : ''}
  <div class="foot"><span>Revisa la mejor hora 👉</span><span>marea.usiv.cl</span></div>`, PEZ, a.tipo === 'cierra-manana' ? 'Aviso de veda' : 'Temporada');
}

// ---------- textos ----------
const tag = (s) => '#' + s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
export function textoFicha(f, conLink) {
  const link = conLink ? 'https://marea.usiv.cl' : 'marea.usiv.cl (link en la bio)';
  const regla = f.reglas[0] ? `\n\n✅ Consejo de pescador local: ${f.reglas[0]}` : '';
  return `${f.emoji} Especie de la semana: ${f.nombre} (${f.cientifico})\n\n${f.descripcion}${regla}\n\n📍 Dónde: ${f.donde.join(', ')}.\n\nRevisa a qué hora conviene salir por ${f.nombre.toLowerCase()} en tu playa: ${link}\n\n#pesca #pescachile ${tag(f.nombre)} #pescadeorilla`;
}
export function textoNormativa(f, conLink) {
  const link = conLink ? 'https://marea.usiv.cl' : 'marea.usiv.cl';
  return `⚖️ Pesca responsable: ${f.nombre}\n\n${f.normativa.slice(0, 5).map((l) => '• ' + l).join('\n')}\n\nFuente: ${f.fuentes || 'Subpesca / Sernapesca'}. Ante cualquier duda, manda la norma oficial.\n\nComparte con tu grupo de pesca 🙌 Más en ${link}\n\n#pescaresponsable #pescachile ${tag(f.nombre)}`;
}
export function textoAviso(a, f, conLink) {
  const link = conLink ? 'https://marea.usiv.cl' : 'marea.usiv.cl (link en la bio)';
  const t = a.tipo === 'abre' ? `🎉 ¡Hoy parte la temporada de ${f.nombre}!` : a.tipo === 'abre-manana' ? `⏰ Mañana parte la temporada de ${f.nombre}` : `⛔ Mañana comienza la veda de ${f.nombre}`;
  return `${t}\n\n${f.reglas.slice(0, 2).join(' ')}\n\n${f.normativa.filter((l) => !/veda/i.test(l)).slice(0, 2).map((l) => '⚖️ ' + l).join('\n')}\n\nRevisa el mejor momento para tu playa en ${link}\n\n#pescachile ${tag(f.nombre)} #temporadadepesca`;
}
