// Voz en off (Piper, voz neuronal libre que corre en el mismo computador) + música de fondo
// (Kevin MacLeod, incompetech.com, CC BY 4.0: se acredita en el texto del post) para los reels.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/** Temas alegres/relajados; se elige uno por día. */
export const TEMAS = [
  'Island Meet and Greet', 'Bossa Antigua', 'Carefree', 'Easy Lemon', 'Wholesome',
  'Life of Riley', 'Beachfront Celebration', 'Local Forecast - Elevator', 'Daily Beetle', 'Amazing Plan',
];
export const creditoMusica = (tema) => `🎵 Música: “${tema}”, Kevin MacLeod (incompetech.com) · CC BY 4.0`;

const NUM = ['doce', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
const periodo = (h) => (h >= 5 && h < 12 ? 'de la mañana' : h >= 12 && h < 20 ? 'de la tarde' : 'de la noche');
function horaPalabras(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const base = NUM[h % 12];
  const min = m === 0 ? '' : m === 30 ? ' y media' : ` y ${m}`;
  return { txt: `${h % 12 === 1 ? 'la' : 'las'} ${base}${min}`, h };
}
/** "20:00–22:00" → "de las ocho a las diez de la noche" (Piper lee mal los dos puntos). */
export function horaHablada(rango) {
  const m = String(rango).match(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/);
  if (!m) return rango;
  const a = horaPalabras(m[1]);
  const b = horaPalabras(m[2]);
  return periodo(a.h) === periodo(b.h) ? `de ${a.txt} a ${b.txt} ${periodo(b.h)}` : `de ${a.txt} ${periodo(a.h)} a ${b.txt} ${periodo(b.h)}`;
}
const MAREA = 'marea punto usiv punto ce ele';

/** Guion del parte diario, calzado con las 4 escenas del reel (0 / 2,6 / 6 / 9 s). */
export function guionParte(p) {
  const lugar = p.playa.split('·')[0].trim();
  const n = Number(p.indice);
  const gancho = n >= 70 ? '¿Sale pesca hoy? ¡Sí, y buena!' : n >= 45 ? '¿Sale pesca hoy? Te cuento.' : '¿Sale pesca hoy? Ojo con esto.';
  const chips = (p.chips || []).slice(0, 2).map((c) => c.toLowerCase());
  const con = chips.length ? `, con ${chips.join(' y ')}` : '';
  return [
    { t: 0.2, texto: gancho },
    { t: 2.7, texto: `En ${lugar}, el índice está en ${p.indice} de cien: ${String(p.etiqueta).toLowerCase()}.` },
    { t: 6.1, texto: `La mejor hora es ${horaHablada(p.horario)}${con}.` },
    { t: 9.2, texto: `Revisa tu playa en ${MAREA}.` },
  ];
}

/** Guion del reel del mapa 3D. `top` = [{ name, score }], tramos: intro 2,5 s y 6,2 s por lugar. */
export function guionMapa(top) {
  const g = [{ t: 0.2, texto: 'Mapa 3D de Marea: el índice de pesca de hoy en treinta playas de Chile.' }];
  top.forEach((s, i) => g.push({ t: 2.5 + i * 6.2 + 2.2, texto: `${i === 0 ? 'Lo mejor hoy' : i === 1 ? 'Le sigue' : 'Y también'}: ${s.name}${s.score != null ? `, con ${s.score}` : ''}.` }));
  g.push({ t: 2.5 + top.length * 6.2 - 0.6, texto: `Encuentra tu playa en ${MAREA}.` });
  return g;
}

/** Guion corto para tutoriales e imágenes animadas. */
export const guionTexto = (titulo, pasos = []) => [
  { t: 0.3, texto: titulo },
  ...pasos.slice(0, 3).map((p, i) => ({ t: 2.6 + i * 3.4, texto: p })),
  { t: 2.6 + Math.min(3, pasos.length) * 3.4, texto: `Pruébala gratis en ${MAREA}.` },
];

/** Texto escrito → texto para leer en voz alta. */
export function hablar(t) {
  return String(t)
    .replace(/https?:\/\//g, '')
    .replace(/marea\.usiv\.cl/gi, MAREA)
    .replace(/@mareausiv/gi, 'arroba marea usiv')
    .replace(/\s*→\s*/g, ', luego ')
    .replace(/⋮/g, 'el menú de tres puntos')
    .replace(/[“”"«»]/g, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());

/** Voz con Piper. Devuelve los segmentos con su archivo y duración, o null si Piper no está. */
/**
 * Narración continua y natural (una sola toma, no frases sueltas) con voces neuronales de Microsoft
 * con acento chileno: es-CL-CatalinaNeural (mujer) o es-CL-LorenzoNeural (hombre).
 * Solo opciones gratis, en este orden:
 *  1) edge-tts (servicio de lectura en voz alta de Edge): gratis y sin cuenta, nunca cobra.
 *  2) Si falla, Azure Speech, solo si existen AZURE_SPEECH_KEY y AZURE_SPEECH_REGION. Debe ser un recurso
 *     con plan Free F0 (500 mil caracteres/mes): al llegar al límite Azure responde 429 y no cobra.
 *     AZURE_MAX_CARACTERES (por defecto 1500) corta cualquier texto anómalo antes de enviarlo.
 *  3) Si ambos fallan, Piper (local) frase a frase.
 */
export const VOZ_NEURAL = () => process.env.VOZ_NEURAL || 'es-CL-CatalinaNeural';
const escapeXml = (t) => t.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));

async function azure(texto, archivo) {
  const key = process.env.AZURE_SPEECH_KEY, region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) return false;
  const max = Number(process.env.AZURE_MAX_CARACTERES || 1500);
  if (texto.length > max) throw new Error(`texto de ${texto.length} caracteres supera AZURE_MAX_CARACTERES (${max}); no se envía`);
  const rate = process.env.VOZ_RITMO || '+6%';
  const ssml = `<speak version="1.0" xml:lang="es-CL"><voice name="${VOZ_NEURAL()}"><prosody rate="${rate}">${escapeXml(texto)}</prosody></voice></speak>`;
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3', 'User-Agent': 'marea-publicador' },
    body: ssml,
  });
  if (!r.ok) throw new Error(`Azure Speech HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`);
  fs.writeFileSync(archivo, Buffer.from(await r.arrayBuffer()));
  return true;
}

function edge(texto, archivo) {
  const bin = process.env.EDGE_TTS_BIN || 'edge-tts';
  const args = ['--voice', VOZ_NEURAL(), `--rate=${process.env.VOZ_RITMO || '+6%'}`, ...(process.env.VOZ_TONO ? [`--pitch=${process.env.VOZ_TONO}`] : []), '--text', texto, '--write-media', archivo];
  if (process.env.EDGE_TTS_PROXY) args.push('--proxy', process.env.EDGE_TTS_PROXY);
  execFileSync(bin, args, { stdio: ['ignore', 'ignore', 'pipe'], timeout: 90_000 });
  if (!fs.existsSync(archivo) || fs.statSync(archivo).size < 1000) throw new Error('edge-tts no generó audio');
  return true;
}

/** Une el guion en una narración. Devuelve [{ t, texto, archivo, dur }] (un solo segmento) o null. */
export async function narrar(guion, dir, log = console.log) {
  if ((process.env.VOZ_MOTOR || 'neural') !== 'neural') return null;
  const texto = guion.map((g) => hablar(g.texto)).join(' ');
  const archivo = path.join(dir, 'narracion.mp3');
  for (const [nombre, fn] of [['edge-tts', edge], ['Azure', azure]]) {
    try {
      if (await fn(texto, archivo)) { log(`Voz ${VOZ_NEURAL()} (${nombre})`); return [{ t: guion[0]?.t ?? 0.2, texto, archivo, dur: dur(archivo) }]; }
    } catch (e) { log(`Voz ${nombre} no disponible:`, e.message.slice(0, 160)); }
  }
  return null;
}

export function sintetizar(guion, dir, log = console.log) {
  const bin = process.env.PIPER_BIN || 'piper';
  const modelo = process.env.PIPER_VOZ;
  if (!modelo || !fs.existsSync(modelo)) { log('Sin voz: falta PIPER_VOZ (modelo de Piper)'); return null; }
  const escala = process.env.PIPER_VELOCIDAD || '0.9'; // <1 = más rápido
  return guion.map((g, i) => {
    const archivo = path.join(dir, `voz-${i}.wav`);
    execFileSync(bin, ['-m', modelo, '-f', archivo, '--length-scale', escala, '--sentence-silence', '0.1'], { input: hablar(g.texto), stdio: ['pipe', 'ignore', 'pipe'] });
    return { ...g, archivo, dur: dur(archivo) };
  });
}

/** Descarga (con caché) el tema del día. Devuelve { tema, archivo } o null. */
export async function musicaDelDia(hoy, log = console.log) {
  if ((process.env.MUSICA || 'si') === 'no') return null;
  const dia = Math.floor(Date.parse(hoy) / 864e5);
  const tema = TEMAS[dia % TEMAS.length];
  const cache = path.join(process.env.MUSICA_CACHE || os.tmpdir(), 'marea-musica');
  fs.mkdirSync(cache, { recursive: true });
  const archivo = path.join(cache, tema.replace(/[^a-z0-9]+/gi, '_') + '.mp3');
  if (!fs.existsSync(archivo)) {
    try {
      const r = await fetch(`https://incompetech.com/music/royalty-free/mp3-royaltyfree/${encodeURIComponent(tema)}.mp3`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      fs.writeFileSync(archivo, Buffer.from(await r.arrayBuffer()));
    } catch (e) { log('Sin música (no se pudo descargar):', e.message); return null; }
  }
  return { tema, archivo };
}

/**
 * Pone voz + música al video (reemplaza la pista muda). La música baja sola cuando habla la voz.
 * Si la voz dura más que el video, congela el último cuadro lo necesario.
 */
export function mezclar(videoIn, videoOut, voces, musica, log = console.log) {
  const vDur = dur(videoIn);
  const pistas = [];
  let fin = 0;
  for (const v of voces || []) {
    const ini = Math.max(v.t, fin + 0.15);
    pistas.push({ ...v, ini });
    fin = ini + v.dur;
  }
  const total = Math.max(vDur, fin + 0.8);
  const args = ['-y', '-loglevel', 'error', '-i', videoIn];
  pistas.forEach((p) => args.push('-i', p.archivo));
  if (musica) args.push('-stream_loop', '-1', '-i', musica.archivo);
  const f = [];
  const extra = total - vDur;
  const alargar = extra > 0.05;
  if (alargar) f.push(`[0:v]tpad=stop_mode=clone:stop_duration=${extra.toFixed(2)}[v]`);
  pistas.forEach((p, i) => f.push(`[${i + 1}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${Math.round(p.ini * 1000)}|${Math.round(p.ini * 1000)},volume=1.35[a${i}]`));
  if (pistas.length) f.push(`${pistas.map((_, i) => `[a${i}]`).join('')}amix=inputs=${pistas.length}:normalize=0:duration=longest,apad=whole_dur=${total.toFixed(2)}[voz]`);
  if (musica) {
    const m = pistas.length + 1;
    f.push(`[${m}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${total.toFixed(2)},volume=0.32,afade=t=in:d=0.6,afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2[mus]`);
    if (pistas.length) {
      f.push('[voz]asplit=2[voz1][voz2]');
      f.push('[mus][voz2]sidechaincompress=threshold=0.03:ratio=10:attack=15:release=350[duck]');
      f.push('[duck][voz1]amix=inputs=2:normalize=0:duration=first[aout]');
    } else f.push('[mus]anull[aout]');
  } else if (pistas.length) f.push('[voz]anull[aout]');
  else return fs.copyFileSync(videoIn, videoOut);
  args.push('-filter_complex', f.join(';'), '-map', alargar ? '[v]' : '0:v', '-map', '[aout]',
    '-c:v', alargar ? 'libx264' : 'copy', ...(alargar ? ['-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'] : []),
    '-c:a', 'aac', '-b:a', '160k', '-t', total.toFixed(2), '-movflags', '+faststart', videoOut);
  execFileSync('ffmpeg', args);
  log(`Audio listo: ${pistas.length} frases de voz${musica ? ` + “${musica.tema}”` : ''} (${total.toFixed(1)} s)`);
}

/** Atajo: voz + música sobre un reel ya generado (lo reemplaza). Devuelve el tema usado o null. */
/** Prepara la voz antes de renderizar (para que el video dure lo mismo que la narración). */
export async function prepararVoz(guion, log = console.log) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-voz-'));
  let voces = await narrar(guion, dir, log);
  if (!voces) { try { voces = sintetizar(guion, dir, log); } catch (e) { log('Sin voz (Piper falló):', e.message); } }
  if (!voces) { fs.rmSync(dir, { recursive: true, force: true }); return null; }
  const fin = voces.reduce((m, v) => Math.max(m, v.t + v.dur), 0);
  return { voces, dir, duracion: fin + 0.9 };
}

export async function ponerAudio(video, guion, hoy, log = console.log, voz = undefined) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-audio-'));
  try {
    const v = voz === undefined ? await prepararVoz(guion, log) : voz;
    const musica = await musicaDelDia(hoy, log);
    if (!v && !musica) return null;
    const out = path.join(tmp, 'out.mp4');
    mezclar(video, out, v?.voces ?? null, musica, log);
    fs.copyFileSync(out, video);
    return musica?.tema ?? null;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (voz?.dir) fs.rmSync(voz.dir, { recursive: true, force: true });
  }
}

/**
 * Imagen (1080×1080 o 1080×1350) → reel vertical 1080×1920 con fondo desenfocado y zoom lento,
 * para que tips y tutoriales salgan como reels con voz y música (más alcance que una foto).
 */
export function imagenAReel(imagen, video, segundos = 14) {
  const n = Math.round(segundos * 30);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-framerate', '30', '-t', String(segundos), '-i', imagen,
    '-filter_complex',
    '[0:v]split=2[a][b];' +
    '[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:3,eq=brightness=-0.10:saturation=1.2[bg];' +
    `[b]scale=1080:-2,zoompan=z='1+0.07*on/${n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1350:fps=30[fg];` +
    '[bg][fg]overlay=(W-w)/2:(H-h)/2-40,format=yuv420p[v]',
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', '30', '-movflags', '+faststart', video]);
}

/** Agrega el crédito de la música antes de los hashtags. */
export function conCredito(texto, tema) {
  if (!tema) return texto;
  const lineas = texto.split('\n');
  const i = lineas.findLastIndex((l) => l.trim().startsWith('#'));
  const credito = creditoMusica(tema);
  if (i < 0) return `${texto}\n\n${credito}`;
  lineas.splice(i, 0, credito, '');
  return lineas.join('\n');
}
