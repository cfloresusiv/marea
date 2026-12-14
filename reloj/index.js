/**
 * marea-reloj · Worker de Cloudflare que dispara la publicación diaria a las 07:00 de Chile.
 *
 * Por qué: los cron de GitHub Actions no son puntuales (el 30-11-2026 llegaron con ~13 horas
 * de atraso). Los cron de Cloudflare sí lo son. Este Worker le pide a GitHub que ejecute
 * "Parte diario Marea" (publicar.yml) a la hora; los cron de GitHub quedan de respaldo.
 *
 * - 07:00 Chile: dispara la publicación.
 * - Cada media hora de 09:00 a 23:59: si equipo.json tiene un post aprobado para esa hora y aún no salió,
 *   dispara "Equipo recomendado" (equipo.yml) con ese post.
 * - 07:30 Chile: si resultado-HOY.json todavía no dice "ok": true, la dispara otra vez
 *   (el robot no duplica: revisa en Instagram lo ya publicado).
 * Chile cambia de horario, por eso hay cron en dos horas UTC y el código revisa la hora local.
 *
 * Secreto necesario: GH_TOKEN (token de GitHub con permiso "Actions: Read and write" solo
 * sobre cfloresusiv/marea).  Configurar:  npx wrangler secret put GH_TOKEN  (en esta carpeta)
 *
 * GET /  → estado (sin datos sensibles).
 */
const REPO = 'cfloresusiv/marea';
const WORKFLOW = 'publicar.yml';
const RESULTADOS = 'https://cfloresusiv.github.io/marea';
const TZ = 'America/Santiago';

const parte = (d, opts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, ...opts }).format(d);
const horaChile = (d) => Number(parte(d, { hour: '2-digit', hourCycle: 'h23' }));
const minutoChile = (d) => Number(parte(d, { minute: '2-digit' }));
const fechaChile = (d) => parte(d, { year: 'numeric', month: '2-digit', day: '2-digit' }); // AAAA-MM-DD

async function yaPublicado(fecha) {
  try {
    const r = await fetch(`${RESULTADOS}/resultado-${fecha}.json?t=${Date.now()}`, { cf: { cacheTtl: 0 } });
    return r.ok && (await r.json()).ok === true;
  } catch { return false; }
}

async function dispararFlujo(env, flujo, inputs) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${flujo}/dispatches`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'marea-reloj', 'x-github-api-version': '2022-11-28' },
    body: JSON.stringify(inputs ? { ref: 'main', inputs } : { ref: 'main' }),
  });
  if (r.status !== 204) throw new Error(`GitHub respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

// Equipo recomendado (equipo.json): publica a la hora el post APROBADO que toque. Revisa cada media hora
// entre las 09:00 y las 23:59 de Chile y lo dispara hasta 4 horas después de su hora si aún no salió.
const EQUIPO_JSON = `https://raw.githubusercontent.com/${REPO}/main/equipo.json`;
const EQUIPO_VENTANA_MIN = 240;
async function equipoPendiente(t) {
  const r = await fetch(`${EQUIPO_JSON}?t=${Date.now()}`, { cf: { cacheTtl: 0 } });
  if (!r.ok) throw new Error(`equipo.json respondió ${r.status}`);
  const { posts = [] } = await r.json();
  const hoy = fechaChile(t);
  const ahora = horaChile(t) * 60 + minutoChile(t);
  for (const p of posts) {
    if (p.aprobado !== true || p.fecha !== hoy) continue;
    const [hh, mm] = String(p.hora).split(':').map(Number);
    const atraso = ahora - (hh * 60 + mm);
    if (atraso < 0 || atraso > EQUIPO_VENTANA_MIN) continue;
    if (await yaPublicado(`equipo-${p.id}`)) continue;
    return p.id;
  }
  return '';
}

async function disparar(env) {
  if (!env.GH_TOKEN) throw new Error('Falta el secreto GH_TOKEN');
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'marea-reloj', 'x-github-api-version': '2022-11-28' },
    body: JSON.stringify({ ref: 'main', inputs: { extra: 'no' } }),
  });
  if (r.status !== 204) throw new Error(`GitHub respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
}

export default {
  async scheduled(ev, env, ctx) {
    const t = new Date(ev.scheduledTime);
    if (horaChile(t) >= 9) { // Equipo recomendado: solo si hay un post aprobado para esta hora
      ctx.waitUntil(equipoPendiente(t).then(async (id) => {
        if (!id) return;
        await dispararFlujo(env, 'equipo.yml', { id, modo: 'publicar' });
        console.log(`reloj: equipo ${id} disparado`);
      }).catch((e) => console.log('reloj equipo:', e.message)));
    }
    if (horaChile(t) === 20 && minutoChile(t) < 30) { // Marea Educa: el flujo decide si hoy toca (EDUCA_DIAS)
      ctx.waitUntil(dispararFlujo(env, 'educativo.yml').then(() => console.log('reloj: Marea Educa disparado')));
      return;
    }
    if (horaChile(t) !== 7) return; // el otro cron UTC corresponde a la otra estación del año
    const fecha = fechaChile(t);
    const reintento = minutoChile(t) >= 30;
    ctx.waitUntil((async () => {
      if (reintento && (await yaPublicado(fecha))) return console.log(`reloj ${fecha}: ya publicado, no reintento`);
      await disparar(env);
      console.log(`reloj ${fecha}: publicación disparada${reintento ? ' (reintento 07:30)' : ''}`);
    })());
  },
  async fetch(req, env) {
    // Diagnóstico sin efectos: ?probar=1 consulta el flujo en GitHub con el token (solo lectura).
    if (new URL(req.url).searchParams.has('probar')) {
      let estado = 'sin token';
      if (env.GH_TOKEN) {
        const h = { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'marea-reloj', 'x-github-api-version': '2022-11-28' };
        const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}`, { headers: h });
        estado = r.status === 200 ? 'token válido (GitHub 200)' : `GitHub respondió ${r.status}: ${(await r.text()).slice(0, 200)}`;
        // Permiso de escritura sin efectos: despacho a una rama inexistente → 422 si puede escribir, 403 si no.
        const w = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, { method: 'POST', headers: h, body: JSON.stringify({ ref: 'rama-que-no-existe-diagnostico' }) });
        estado += ` · permiso para lanzar: ${w.status === 422 ? 'sí' : `NO (GitHub ${w.status}: ${(await w.text()).slice(0, 160)})`}`;
      }
      return new Response(JSON.stringify({ servicio: 'marea-reloj', token: estado }, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
    const ahora = new Date();
    return new Response(JSON.stringify({
      servicio: 'marea-reloj',
      tokenConfigurado: Boolean(env.GH_TOKEN),
      horaChile: `${String(horaChile(ahora)).padStart(2, '0')}:${String(minutoChile(ahora)).padStart(2, '0')}`,
      dispara: '07:00 parte del día (reintento 07:30) · 20:00 Marea Educa · equipo recomendado a su hora (equipo.json) · hora de Chile',
    }, null, 2), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
  },
};
