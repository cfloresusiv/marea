#!/usr/bin/env node
// Marea · recolector de interacciones de Instagram para el admin (marea.usiv.cl/admin).
// Lee seguidores, las últimas publicaciones con likes y comentarios (y vistas/alcance si el token lo permite)
// y los envía a la app con la clave ADMIN_KEY. No publica nada.
//
// Uso: IG_ACCESS_TOKEN=... ADMIN_KEY=... node interacciones.mjs [--prueba]   (--prueba solo muestra el resumen)

const token = (process.env.IG_ACCESS_TOKEN || '').trim().replace(/^IG_ACCESS_TOKEN=/, '').replace(/^["']|["']$/g, '').replace(/\s+/g, '');
const igId = process.env.IG_USER_ID || '17841475167456968';
const ver = process.env.GRAPH_VERSION || 'v21.0';
const base = token.startsWith('EAA') ? 'https://graph.facebook.com' : (process.env.IG_API_BASE || 'https://graph.instagram.com').replace(/\/$/, '');
const adminUrl = (process.env.ADMIN_URL || 'https://marea.usiv.cl').replace(/\/$/, '');
const adminKey = process.env.ADMIN_KEY || '';
const PRUEBA = process.argv.includes('--prueba');
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function get(ruta, params = {}) {
  const u = new URL(`${base}/${ver}/${ruta}`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set('access_token', token);
  const j = await fetch(u).then((r) => r.json());
  if (j.error) throw new Error(`${ruta}: ${j.error.message || JSON.stringify(j.error)}`);
  return j;
}

async function main() {
  if (!token) throw new Error('Falta IG_ACCESS_TOKEN');
  if (!adminKey && !PRUEBA) { log('Aún no está el secreto ADMIN_KEY (la misma clave del admin en Cloudflare): no envío nada.'); return; }

  const p = await get(igId, { fields: 'username,followers_count,follows_count,media_count' });
  const perfil = { usuario: p.username, seguidores: p.followers_count ?? null, siguiendo: p.follows_count ?? null, publicaciones: p.media_count ?? null };
  log(`@${perfil.usuario}: ${perfil.seguidores} seguidores, ${perfil.publicaciones} publicaciones`);

  const media = await get(`${igId}/media`, {
    fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url',
    limit: '30',
  });

  let conInsights = true; // si el token no tiene permiso de estadísticas, se deja de intentar
  const publicaciones = [];
  for (const m of media.data || []) {
    const x = {
      id: m.id,
      fecha: m.timestamp,
      tipo: m.media_product_type === 'REELS' ? 'Reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'Carrusel' : m.media_type === 'VIDEO' ? 'Video' : 'Imagen',
      texto: (m.caption || '').slice(0, 300),
      link: m.permalink,
      miniatura: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : null),
      likes: m.like_count ?? null,
      comentarios: m.comments_count ?? 0,
      ultimosComentarios: [],
    };
    if (x.comentarios > 0) {
      try {
        const c = await get(`${m.id}/comments`, { fields: 'text,username,timestamp', limit: '5' });
        x.ultimosComentarios = (c.data || []).map((k) => ({ usuario: k.username, texto: (k.text || '').slice(0, 300), fecha: k.timestamp }));
      } catch (e) { log('Comentarios no disponibles:', e.message.slice(0, 120)); }
    }
    if (conInsights) {
      try {
        const metricas = x.tipo === 'Reel' || x.tipo === 'Video' ? 'reach,views' : 'reach';
        const ins = await get(`${m.id}/insights`, { metric: metricas });
        for (const d of ins.data || []) {
          const v = d.values?.[0]?.value ?? d.total_value?.value;
          if (d.name === 'reach') x.alcance = v;
          if (d.name === 'views') x.vistas = v;
        }
      } catch (e) {
        conInsights = false;
        log('Sin estadísticas de alcance/vistas (falta el permiso de insights en el token):', e.message.slice(0, 120));
      }
    }
    publicaciones.push(x);
  }
  const likes = publicaciones.reduce((a, x) => a + (x.likes || 0), 0);
  const com = publicaciones.reduce((a, x) => a + (x.comentarios || 0), 0);
  log(`${publicaciones.length} publicaciones · ❤️ ${likes} · 💬 ${com}`);

  if (PRUEBA) return;
  const r = await fetch(`${adminUrl}/api/admin/instagram`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${adminKey}` },
    body: JSON.stringify({ perfil, publicaciones }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`El admin respondió ${r.status}: ${j.error || ''}`);
  log(`Enviado al admin (${adminUrl}/admin): ${j.publicaciones} publicaciones`);
}

main().catch((e) => { log('ERROR:', e.message); process.exit(1); });
