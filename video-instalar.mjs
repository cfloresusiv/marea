// Reel "Instala Marea en tu celular" (vertical 1080×1920): la grabación real de un iPhone
// (videos/instalar-iphone.mp4, con los contactos difuminados y sin barra de estado) dentro de un
// celular, con pasos, toques marcados, zoom, voz, música, la pantalla de inicio animada y el atajo de Android.
//   node video-instalar.mjs [salida.mp4]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import * as audio from './audio.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FUENTE = path.join(DIR, 'videos', 'instalar-iphone.mp4'); // 384×792, 30 fps, 18,9 s
const FPS = 30;
const VW = 384, VH = 792; // tamaño de la grabación
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

/**
 * Guion. `clip` = tramo de la grabación [desde, hasta] en segundos; `tap` = toque {t, x, y} en
 * coordenadas de la grabación; `foco` = punto al que se acerca la cámara; `marca` = recuadro a destacar.
 */
export const ESCENAS = [
  { id: 'intro', tipo: 'tarjeta', titulo: 'Instala Marea<br>en tu celular', sub: 'Gratis · sin App Store · 10 segundos',
    texto: 'Instala Marea gratis, sin App Store. Así de fácil.' },
  { id: 'menu', tipo: 'clip', paso: 'Abre marea.usiv.cl en Safari', clip: [9.4, 11.25], tap: { t: 10.9, x: 130, y: 744 }, foco: { x: 192, y: 640, z: 1.18 },
    texto: 'En Safari, abre marea.usiv.cl y toca el menú.' },
  { id: 'compartir', tipo: 'clip', paso: 'Toca «Compartir»', clip: [11.25, 13.15], tap: { t: 12.65, x: 196, y: 375 }, foco: { x: 230, y: 380, z: 1.3 },
    texto: 'Toca «Compartir».' },
  { id: 'inicio', tipo: 'clip', paso: 'Elige «Agregar a Inicio»', clip: [13.15, 16.6], tap: { t: 16.4, x: 125, y: 569 }, foco: { x: 190, y: 560, z: 1.28 },
    texto: 'Sube y elige «Agregar a Inicio».' },
  { id: 'agregar', tipo: 'clip', paso: 'Toca «Agregar»', clip: [16.6, 18.93], tap: { t: 18.6, x: 325, y: 35 }, marca: { t: [17.3, 18.3], x: 300, y: 214, w: 74, h: 26 }, foco: { x: 300, y: 140, z: 1.22 },
    texto: 'Deja «Abrir como app web» activado y toca «Agregar».' },
  { id: 'listo', tipo: 'home', paso: '¡Listo!',
    texto: '¡Listo! Ya tienes Marea como app.' },
  { id: 'android', tipo: 'android', paso: '¿Tienes Android?',
    texto: 'En Android: Chrome, menú ⋮ e «Instalar app».' },
  { id: 'como', tipo: 'clip', paso: 'Tip: toca «Cómo» en Marea', clip: [0.8, 3.1], tap: { t: 2.2, x: 289, y: 568 }, foco: { x: 230, y: 520, z: 1.22 },
    texto: '¿Dudas? En Marea toca «Cómo» y te guía.' },
  { id: 'outro', tipo: 'tarjeta', titulo: 'marea.usiv.cl', sub: 'Un desarrollo de USIV · @mareausiv',
    texto: 'Marea, un desarrollo de USIV. ¡Buena pesca!' },
];

const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LOGO = (px) => `<svg width="${px}" height="${px}" viewBox="0 0 100 100"><path d="M30 38 Q45 22 66 38 Q45 54 30 38Z" fill="#fff"/><path d="M30 38 L18 29 L18 47Z" fill="#fff"/><circle cx="58" cy="35" r="2.6" fill="#0b5fd6"/><path d="M14 62 Q27 52 40 60 T66 60 T88 56" stroke="#bfe6ff" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;

// Pantalla del celular: 564 px de ancho → escala de la grabación.
const SW = 564, SH = Math.round(SW * VH / VW), K = SW / VW;

function html(escenas, maxF) {
  const pasos = escenas.filter((e) => e.tipo === 'clip' && e.id !== 'como').length;
  // íconos genéricos de la pantalla de inicio (sin marcas)
  const tonos = ['#ff9f0a', '#34c759', '#5e5ce6', '#ff375f', '#64d2ff', '#ffd60a', '#bf5af2', '#30d158', '#0a84ff', '#ff6482', '#ac8e68', '#66d4cf', '#ff9f0a', '#5856d6', '#32ade6', '#ff453a', '#a2845e', '#30b0c7', '#e5e5ea'];
  const icons = tonos.map((c, i) => `<div class="ic" style="--c:${c};--i:${i}"><i></i><span></span></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif;color:#fff}
  body{background:radial-gradient(circle at 25% 8%,#3cc2ff,#1a7ff0 45%,#06398f)}
  .bg{position:absolute;inset:-200px;background:radial-gradient(circle at 80% 85%,rgba(60,194,255,.35),transparent 45%),radial-gradient(circle at 10% 60%,rgba(255,255,255,.12),transparent 35%)}
  .esc{position:absolute;inset:0;opacity:0;will-change:opacity,transform}
  .paso{position:absolute;top:92px;left:0;right:0;text-align:center}
  .paso b{display:inline-flex;align-items:center;gap:18px;background:rgba(255,255,255,.16);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.32);border-radius:99px;padding:16px 38px 16px 18px;font-size:42px;letter-spacing:-.3px}
  .paso b i{font-style:normal;width:62px;height:62px;border-radius:50%;background:#fff;color:#0a5fd6;display:grid;place-items:center;font-size:34px;font-weight:800}
  .paso b.sin{padding-left:38px}
  .dots{position:absolute;top:196px;left:0;right:0;display:flex;justify-content:center;gap:12px}
  .dots s{width:14px;height:14px;border-radius:7px;background:rgba(255,255,255,.35);text-decoration:none}
  .dots s.on{width:44px;background:#fff}
  .phone{position:absolute;left:50%;top:262px;width:${SW + 36}px;height:${SH + 36}px;margin-left:-${(SW + 36) / 2}px;border-radius:88px;background:#0b0b0f;padding:18px;box-sizing:border-box;box-shadow:0 50px 120px rgba(0,20,60,.6),inset 0 0 0 3px #2a2a30;transform-origin:50% 40%}
  .screen{position:relative;width:${SW}px;height:${SH}px;border-radius:72px;overflow:hidden;background:#000}
  .cam{position:absolute;left:0;top:0;width:${SW}px;height:${SH}px;transform-origin:0 0}
  .cam img{display:block;width:${SW}px;height:${SH}px}
  .island{position:absolute;top:30px;left:50%;margin-left:-76px;width:152px;height:44px;border-radius:24px;background:#000;z-index:5}
  .tap{position:absolute;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;background:rgba(255,255,255,.55);border:5px solid #fff;box-shadow:0 0 0 0 rgba(255,255,255,.6),0 8px 30px rgba(0,0,0,.35);opacity:0}
  .ring{position:absolute;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:6px solid #fff;opacity:0}
  .marca{position:absolute;border:5px solid #ffd60a;border-radius:22px;box-shadow:0 0 0 9999px rgba(0,0,0,.35);opacity:0}
  .cap{position:absolute;left:60px;right:60px;bottom:96px;text-align:center}
  .cap span{display:inline-block;font-size:50px;font-weight:800;line-height:1.2;letter-spacing:-.5px;text-shadow:0 4px 24px rgba(0,0,0,.45)}
  .card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 90px}
  .logo{width:280px;height:280px;border-radius:66px;background:linear-gradient(160deg,#3cc2ff,#0a5fd6);display:grid;place-items:center;box-shadow:0 30px 80px rgba(0,0,0,.35),inset 0 2px 0 rgba(255,255,255,.35)}
  .card h1{font-size:112px;line-height:1.02;margin:64px 0 26px;letter-spacing:-3.5px}
  .card p{font-size:46px;opacity:.92;margin:0;font-weight:600}
  .chips{display:flex;gap:18px;margin-top:46px}
  .chips em{font-style:normal;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.3);border-radius:99px;padding:14px 28px;font-size:36px;font-weight:700}
  /* pantalla de inicio */
  .home{position:absolute;inset:0;background:linear-gradient(170deg,#1b5ea8,#0d2f66 55%,#081a3a)}
  .home .clock{position:absolute;top:96px;left:0;right:0;text-align:center;font-size:30px;font-weight:600;opacity:.85}
  .grid{position:absolute;top:170px;left:38px;right:38px;display:grid;grid-template-columns:repeat(4,1fr);row-gap:42px;justify-items:center}
  .ic{display:flex;flex-direction:column;align-items:center;gap:10px}
  .ic i{display:block;width:104px;height:104px;border-radius:26px;background:linear-gradient(160deg,color-mix(in srgb,var(--c) 80%,#fff),var(--c));opacity:.9}
  .ic span{display:block;width:70px;height:12px;border-radius:6px;background:rgba(255,255,255,.35)}
  .nuevo{position:relative}
  .nuevo i{background:linear-gradient(160deg,#3cc2ff,#0a5fd6);display:grid;place-items:center;opacity:1;box-shadow:0 10px 30px rgba(0,0,0,.35)}
  .nuevo span{width:auto;height:auto;background:none;font-size:24px;font-weight:600}
  .halo{position:absolute;left:50%;top:52px;width:104px;height:104px;margin:-52px 0 0 -52px;border-radius:30px;border:5px solid #fff;opacity:0}
  .dock{position:absolute;left:26px;right:26px;bottom:26px;height:150px;border-radius:52px;background:rgba(255,255,255,.18);display:flex;justify-content:space-around;align-items:center}
  .dock i{width:104px;height:104px;border-radius:26px;background:rgba(255,255,255,.55)}
  .abre{position:absolute;inset:0;transform-origin:var(--ox) var(--oy);opacity:0}
  .abre img{width:100%;height:100%}
  /* Android */
  .and{position:absolute;inset:0;background:#f1f3f4;color:#202124}
  .and .bar{position:absolute;top:86px;left:22px;right:22px;height:84px;border-radius:42px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.12);display:flex;align-items:center;padding:0 26px;font-size:30px;gap:16px}
  .and .bar u{flex:1;text-decoration:none}
  .and .kebab{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font-size:40px;font-weight:900;line-height:0}
  .and .pag{position:absolute;top:200px;left:0;right:0;bottom:0;background:linear-gradient(180deg,#e9f4ff,#fff);padding:40px 34px;box-sizing:border-box}
  .and .pag b{display:block;font-size:44px;letter-spacing:-1px;color:#0a2a5c}
  .and .pag .hero{margin-top:24px;height:250px;border-radius:40px;background:linear-gradient(150deg,#3cc2ff,#0a5fd6)}
  .and .pag .fila{margin-top:22px;height:110px;border-radius:30px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.06)}
  .menu{position:absolute;top:150px;right:22px;width:380px;border-radius:26px;background:#fff;box-shadow:0 14px 40px rgba(0,0,0,.25);padding:14px 0;transform-origin:100% 0;opacity:0}
  .menu div{padding:22px 32px;font-size:30px;color:#3c4043}
  .menu div.ins{font-weight:700;color:#0a5fd6}
  .dlg{position:absolute;left:40px;right:40px;bottom:60px;border-radius:40px;background:#fff;box-shadow:0 20px 50px rgba(0,0,0,.3);padding:40px;box-sizing:border-box;opacity:0}
  .dlg h3{margin:0 0 26px;font-size:38px;color:#202124}
  .dlg .app{display:flex;align-items:center;gap:24px;font-size:32px;color:#3c4043}
  .dlg .app i{width:96px;height:96px;border-radius:24px;background:linear-gradient(160deg,#3cc2ff,#0a5fd6);display:grid;place-items:center}
  .dlg .btns{display:flex;justify-content:flex-end;gap:40px;margin-top:34px;font-size:32px;font-weight:700;color:#0a5fd6}
  .marcaurl{position:absolute;bottom:36px;left:0;right:0;text-align:center;font-size:30px;font-weight:700;opacity:.8}
  </style></head><body><div class="bg"></div>
  ${escenas.map((e, i) => {
    if (e.tipo === 'tarjeta') return `<div class="esc" id="e${i}"><div class="card">
      <div class="logo" id="lg${i}">${LOGO(200)}</div><h1>${e.titulo}</h1><p>${esc(e.sub)}</p>
      ${e.id === 'intro' ? '<div class="chips"><em>iPhone</em><em>Android</em></div>' : ''}</div>
      <div class="cap" style="bottom:170px"><span>${esc(e.texto)}</span></div></div>`;
    const n = e.tipo === 'clip' && e.id !== 'como' ? escenas.slice(0, i + 1).filter((x) => x.tipo === 'clip' && x.id !== 'como').length : 0;
    let pantalla = '';
    if (e.tipo === 'clip') pantalla = `<div class="cam" id="c${i}"><img id="v${i}" src="v/f00001.jpg">
        <div class="marca" id="m${i}"></div><div class="ring" id="r${i}"></div><div class="tap" id="t${i}"></div></div>`;
    if (e.tipo === 'home') pantalla = `<div class="home"><div class="clock">sábado 5 de diciembre</div>
        <div class="grid">${icons}<div class="ic nuevo" id="n${i}"><i>${LOGO(80)}</i><span>Marea</span><div class="halo" id="h${i}"></div></div></div>
        <div class="dock"><i></i><i></i><i></i><i></i></div>
        <div class="tap" id="t${i}"></div><div class="abre" id="a${i}"><img src="v/f00001.jpg"></div></div>`;
    if (e.tipo === 'android') pantalla = `<div class="and"><div class="bar"><span>🔒</span><u>marea.usiv.cl</u><span class="kebab" id="k${i}">⋮</span></div>
        <div class="pag"><b>Marea</b><div class="hero"></div><div class="fila"></div><div class="fila"></div></div>
        <div class="menu" id="mn${i}"><div>Nueva pestaña</div><div>Favoritos</div><div>Historial</div><div class="ins" id="in${i}">⊕ Instalar app</div><div>Compartir…</div></div>
        <div class="dlg" id="d${i}"><h3>¿Instalar app?</h3><div class="app"><i>${LOGO(70)}</i><div><b>Marea</b><br>marea.usiv.cl</div></div><div class="btns"><span style="color:#5f6368">Cancelar</span><span>Instalar</span></div></div>
        <div class="tap" id="t${i}"></div></div>`;
    return `<div class="esc" id="e${i}">
      <div class="paso"><b class="${n ? '' : 'sin'}">${n ? `<i>${n}</i>` : ''}${esc(e.paso)}</b></div>
      ${n ? `<div class="dots">${Array.from({ length: pasos }, (_, j) => `<s class="${j + 1 === n ? 'on' : ''}"></s>`).join('')}</div>` : ''}
      <div class="phone" id="p${i}"><div class="screen">${pantalla}</div><div class="island"></div></div>
      <div class="cap"><span>${esc(e.texto)}</span></div></div>`;
  }).join('')}
  <div class="marcaurl">marea.usiv.cl · @mareausiv</div>
  <script>
    const E = ${JSON.stringify(escenas.map(({ ini, dur, tipo, clip, tap, foco, marca, id }) => ({ ini, dur, tipo, clip, tap, foco, marca, id })))};
    const K = ${K}, FPS = ${FPS};
    const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const ease = (x) => (x = cl(x), x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2);
    const spring = (x) => { x = cl(x); return 1 - Math.exp(-6*x) * Math.cos(10*x); };
    const $ = (id) => document.getElementById(id);
    // tiempo de la grabación según el tiempo de la escena: velocidad normal (o algo más lenta) y se queda en el último cuadro
    const tClip = (e, lt) => { const L = e.clip[1] - e.clip[0]; const v = Math.max(L / e.dur, .7); return e.clip[0] + Math.min(L, lt * v); };
    function tapUI(el, ring, dt) { // dt = segundos respecto del toque
      const a = dt > -.45 && dt < .55;
      el.style.opacity = a ? (dt < 0 ? cl((dt + .45) / .2) : cl(1 - (dt - .25) / .3)) : 0;
      el.style.transform = 'scale(' + (dt < 0 ? 1.25 - .25 * cl((dt + .45) / .45) : .82 + .18 * cl(dt / .2)) + ')';
      if (ring) { const r = cl(dt / .6); ring.style.opacity = dt > 0 && dt < .6 ? .9 * (1 - r) : 0; ring.style.transform = 'scale(' + (1 + 1.8 * r) + ')'; }
    }
    window.render = async (t) => {
      const waits = [];
      E.forEach((e, i) => {
        const el = $('e' + i), lt = t - e.ini, F = .35;
        let o = 0;
        if (lt >= -F && lt <= e.dur + F) o = cl(Math.min((lt + F) / F, (e.dur + F - lt) / F));
        el.style.opacity = o;
        el.style.display = o > 0 ? 'block' : 'none';
        if (!o) return;
        el.style.transform = o < 1 ? 'translateY(' + ((1 - o) * 26) + 'px) scale(' + (.985 + .015 * o) + ')' : 'none';
        const x = cl(lt / e.dur);
        if (e.tipo === 'tarjeta') {
          const lg = $('lg' + i); const s = spring(lt / .9);
          lg.style.transform = 'scale(' + (.4 + .6 * s) + ') rotate(' + (-8 * (1 - s)) + 'deg) translateY(' + (Math.sin(lt * 2.2) * 6) + 'px)';
          return;
        }
        const ph = $('p' + i);
        ph.style.transform = 'translateY(' + ((1 - ease(lt / .6)) * 60) + 'px) rotate(' + (Math.sin(lt * 1.3) * .35) + 'deg)';
        if (e.tipo === 'clip') {
          const vt = tClip(e, Math.max(0, lt));
          const img = $('v' + i);
          const src = 'v/f' + String(Math.min(${maxF}, Math.round(vt * FPS) + 1)).padStart(5, '0') + '.jpg';
          if (!img.src.endsWith(src)) { img.src = src; waits.push(img.decode().catch(() => {})); }
          // cámara: se acerca al punto del toque y vuelve
          const f = e.foco; const tz = e.tap ? e.tap.t : e.clip[1];
          const zi = ease((vt - (tz - 1.3)) / .8) * (1 - ease((vt - (tz + .35)) / .5));
          const z = 1 + (f.z - 1) * zi;
          const fx = f.x * K, fy = f.y * K;
          const tx = cl(${SW / 2} - fx * z, ${SW} - ${SW} * z, 0) * zi + 0, ty = cl(${SH / 2} - fy * z, ${SH} - ${SH} * z, 0) * zi;
          $('c' + i).style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')';
          if (e.tap) {
            const tp = $('t' + i), rg = $('r' + i);
            tp.style.left = rg.style.left = e.tap.x * K + 'px'; tp.style.top = rg.style.top = e.tap.y * K + 'px';
            tapUI(tp, rg, vt - e.tap.t);
          }
          if (e.marca) {
            const m = $('m' + i), mk = e.marca;
            m.style.left = (mk.x * K - 10) + 'px'; m.style.top = (mk.y * K - 10) + 'px'; m.style.width = (mk.w * K + 20) + 'px'; m.style.height = (mk.h * K + 20) + 'px';
            m.style.opacity = vt > mk.t[0] && vt < mk.t[1] ? cl(Math.min((vt - mk.t[0]) / .25, (mk.t[1] - vt) / .25)) : 0;
          }
        }
        if (e.tipo === 'home') {
          const n = $('n' + i), h = $('h' + i), tp = $('t' + i), ab = $('a' + i);
          document.querySelectorAll('#e' + i + ' .grid .ic:not(.nuevo)').forEach((ic, j) => { const s = ease((lt - j * .025) / .5); ic.style.opacity = s; ic.style.transform = 'scale(' + (.7 + .3 * s) + ')'; });
          const s = spring((lt - .7) / 1.1);
          n.style.transform = 'translateY(' + (-260 * (1 - ease((lt - .7) / .7))) + 'px) scale(' + (lt < .7 ? 0 : .2 + .8 * s) + ')';
          n.style.opacity = lt < .7 ? 0 : 1;
          const hp = ((lt - 1.4) % 1.2) / 1.2;
          h.style.opacity = lt > 1.4 && lt < e.dur - 1.6 ? .8 * (1 - hp) : 0;
          h.style.transform = 'scale(' + (1 + .6 * hp) + ')';
          const cx = ${38 + 122 * 3 + 61}, cy = ${170 + 4 * 168 + 52}; // 20.º ícono: fila 5, columna 4
          const tt = e.dur - 1.5;
          tp.style.left = cx + 'px'; tp.style.top = cy + 'px';
          tapUI(tp, null, lt - tt);
          ab.style.setProperty('--ox', cx + 'px'); ab.style.setProperty('--oy', cy + 'px');
          const a = ease((lt - tt - .15) / .55);
          ab.style.opacity = lt > tt + .1 ? 1 : 0;
          ab.style.transform = 'scale(' + (.18 + .82 * a) + ')';
          ab.style.borderRadius = (60 * (1 - a)) + 'px'; ab.style.overflow = 'hidden';
        }
        if (e.tipo === 'android') {
          const tp = $('t' + i), mn = $('mn' + i), d = $('d' + i), ins = $('in' + i);
          const t1 = .9, t2 = 2.2, t3 = 3.5;
          const pos = lt < t1 + .5 ? [${SW - 22 - 26 - 29}, 128] : lt < t2 + .5 ? [${SW - 22 - 190}, 423] : [${SW - 110}, ${SH - 118}];
          tp.style.left = pos[0] + 'px'; tp.style.top = pos[1] + 'px';
          tapUI(tp, null, lt < t1 + .5 ? lt - t1 : lt < t2 + .5 ? lt - t2 : lt - t3);
          const m = ease((lt - t1 - .1) / .3) * (1 - ease((lt - t2 - .25) / .25));
          mn.style.opacity = m; mn.style.transform = 'scale(' + (.85 + .15 * m) + ')';
          ins.style.background = lt > t2 - .3 && lt < t2 + .3 ? '#e8f0fe' : 'transparent';
          const dd = ease((lt - t2 - .35) / .4);
          d.style.opacity = dd; d.style.transform = 'translateY(' + ((1 - dd) * 120) + 'px)';
        }
      });
      await Promise.all(waits);
    };
  </script></body></html>`;
}

/** Genera el reel completo con voz y música. Devuelve { segundos, musica }. */
export async function reelInstalar(salida, hoy, log0 = log) {
  if (!fs.existsSync(FUENTE)) throw new Error(`falta la grabación ${FUENTE}`);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-instalar-'));
  try {
    fs.mkdirSync(path.join(tmp, 'v'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', FUENTE, '-vf', `fps=${FPS},scale=${SW * 2}:-2:flags=lanczos`, '-q:v', '3', path.join(tmp, 'v', 'f%05d.jpg')]);
    const maxF = fs.readdirSync(path.join(tmp, 'v')).length;

    let t = 0.3;
    const ritmo = process.env.VOZ_RITMO;
    process.env.VOZ_RITMO = process.env.VOZ_RITMO_INSTALAR || '+14%'; // tutorial corto: voz algo más ágil
    const escenas = [];
    const voces = [];
    for (const e of ESCENAS) {
      const v = await audio.prepararVoz([{ t: 0, texto: e.texto }], log0).catch(() => null);
      const clipLen = e.clip ? e.clip[1] - e.clip[0] : 0;
      const min = e.tipo === 'home' ? 4.6 : e.tipo === 'android' ? 4.7 : e.tipo === 'tarjeta' ? 2.8 : clipLen / 1.0 + .5;
      const dur = Math.max(min, (v ? v.duracion - 0.7 : 3.5)); // duracion ya trae 0,9 s de margen
      if (v) for (const x of v.voces) voces.push({ ...x, t: t + 0.2 });
      escenas.push({ ...e, ini: t, dur });
      log0(`  ${e.id}: ${dur.toFixed(1)} s (voz ${v ? v.duracion.toFixed(1) : '—'} s)`);
      t += dur + 0.2;
    }
    if (ritmo === undefined) delete process.env.VOZ_RITMO; else process.env.VOZ_RITMO = ritmo;
    const total = t + 0.4;
    log0(`Reel de instalación: ${escenas.length} escenas, ${total.toFixed(1)} s`);
    fs.writeFileSync(path.join(tmp, 'index.html'), html(escenas, maxF));
    const frames = path.join(tmp, 'frames');
    fs.mkdirSync(frames);
    const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
      await page.goto('file://' + path.join(tmp, 'index.html'), { waitUntil: 'load' });
      await page.waitForTimeout(300);
      const N = Math.round(total * FPS);
      for (let i = 0; i < N; i++) {
        await page.evaluate((x) => window.render(x), i / FPS);
        await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
        if (i % 300 === 0) log0(`  ${i}/${N}`);
      }
    } finally { await browser.close(); }
    const mudo = path.join(tmp, 'mudo.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mudo]);
    const musica = await audio.musicaDelDia(hoy, log0);
    audio.mezclar(mudo, salida, voces, musica, log0);
    return { segundos: total, musica: musica?.tema ?? null };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Texto del post (Instagram/TikTok sin link; Facebook con link). */
export function textoInstalar(conLink) {
  return [
    '📲 Instala Marea en tu celular (gratis, sin App Store)',
    '',
    'Marea se instala desde el navegador en 10 segundos y queda como una app más: pantalla completa y siempre al día.',
    '',
    '🍎 iPhone (Safari)',
    '1️⃣ Abre marea.usiv.cl y toca el menú',
    '2️⃣ Compartir',
    '3️⃣ Agregar a Inicio',
    '4️⃣ Agregar ✅',
    '',
    '🤖 Android (Chrome): ⋮ → Instalar app',
    '',
    'Si llegas desde Instagram, ábrela primero en Safari o Chrome.',
    '',
    conLink ? 'Instálala 👉 https://marea.usiv.cl' : 'Instálala en marea.usiv.cl (link en la bio) 👆',
    'Guárdalo para tenerlo a mano 🔖',
    '',
    '#comousarmarea #pescachile #pescadeorilla #surfcasting #mareausiv',
  ].join('\n');
}

if (process.argv[1] && process.argv[1].endsWith('video-instalar.mjs')) {
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
  const salida = path.resolve(process.argv[2] || 'reel-instalar.mp4');
  reelInstalar(salida, hoy).then((r) => log(`Listo: ${salida} (${r.segundos.toFixed(1)} s)${r.musica ? ` · ${audio.creditoMusica(r.musica)}` : ''}`))
    .catch((e) => { console.error('ERROR:', e); process.exit(1); });
}
