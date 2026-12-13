// "Marea Educa": reels nocturnos educativos (fauna marina de Chile, clima y pesca, cómo Chile protege
// sus especies). Otro narrador (voz chilena masculina) para distinguirlos del parte de la mañana.
// Solo datos establecidos y con su fuente oficial en pantalla: nada de cifras inventadas.
//   node educativo.mjs --generar [dir]     → genera el reel del día (educativo-AAAA-MM-DD.mp4 + .json)
//   node educativo.mjs --tema <id> [dir]   → genera un tema concreto (pruebas)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import * as audio from './audio.mjs';

const FPS = 30;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CAT = {
  fauna: { chip: 'FAUNA MARINA · CHILE', color: '#21a67a', tag: '#faunamarina' },
  clima: { chip: 'CLIMA Y PESCA · CHILE', color: '#e8622c', tag: '#cambioclimatico' },
  conservacion: { chip: 'ASÍ CUIDAMOS EL MAR', color: '#2f7de1', tag: '#conservacionmarina' },
};

/**
 * Temas. narracion: [portada, mapa, datos, acción, cierre]. mapa: puntos {r: región, lat}.
 * Cada dato es conocimiento establecido y verificable en la fuente indicada.
 */
export const TEMAS = [
  {
    id: 'chungungo', cat: 'fauna', icono: '🦦', t1: 'EL CHUNGUNGO', t2: 'NUTRIA DE NUESTRA COSTA',
    mapa: [{ r: 'Atacama', lat: -27.4 }, { r: 'Valparaíso', lat: -33 }, { r: 'Los Lagos', lat: -41.5 }, { r: 'Aysén', lat: -45.5 }],
    datos: ['Es la nutria marina más pequeña del mundo', 'Vive en costas rocosas de Perú y Chile', 'Está en peligro de extinción'],
    accion: ['Obsérvalo de lejos, sin perros', 'No dejes redes ni basura en las rocas', 'Respeta las zonas protegidas'],
    fuente: { nombre: 'Lista Roja UICN · Ministerio del Medio Ambiente', url: 'https://www.iucnredlist.org' },
    narracion: [
      '¿Sabías que en las rocas de nuestra costa vive la nutria marina más pequeña del mundo? Es el chungungo.',
      'Habita en costas rocosas desde el norte del Perú hasta el extremo sur de Chile.',
      'Está en peligro de extinción: la caza en el pasado, la pérdida de hábitat y los perros sueltos lo amenazan.',
      'Si lo ves, obsérvalo de lejos, sin perros, y no dejes redes ni basura en las rocas.',
      'Cuidar al chungungo es cuidar nuestra costa. Datos de la Lista Roja de la UICN.',
    ],
  },
  {
    id: 'humboldt', cat: 'clima', icono: '🌊', t1: 'LA CORRIENTE', t2: 'DE HUMBOLDT',
    mapa: [{ r: 'Arica', lat: -18.5 }, { r: 'Antofagasta', lat: -23.6 }, { r: 'Coquimbo', lat: -30 }, { r: 'Biobío', lat: -36.8 }],
    datos: ['Trae agua fría desde el sur', 'La surgencia sube nutrientes a la superficie', 'Es uno de los mares más productivos del planeta'],
    accion: ['Por eso nuestro mar es tan rico en peces', 'Cuidarlo asegura la pesca del futuro', 'Respeta vedas y tallas mínimas'],
    fuente: { nombre: 'SHOA · IFOP', url: 'https://www.shoa.cl' },
    narracion: [
      '¿Por qué el mar de Chile es tan frío y tan rico en peces? Por la corriente de Humboldt.',
      'Esta corriente recorre nuestra costa desde el sur hacia el norte, con aguas frías.',
      'Con el viento, el agua profunda sube a la superficie y trae nutrientes. Eso se llama surgencia, y alimenta a todo el ecosistema.',
      'Gracias a ella, el nuestro es uno de los mares más productivos del planeta. Cuidarlo es asegurar la pesca del futuro.',
      'La corriente de Humboldt, el motor de nuestro mar. Fuentes: SHOA e IFOP.',
    ],
  },
  {
    id: 'el-nino', cat: 'clima', icono: '🌡️', t1: 'EL NIÑO', t2: 'Y LA PESCA EN CHILE',
    mapa: [{ r: 'Arica', lat: -18.5 }, { r: 'Antofagasta', lat: -23.6 }, { r: 'Coquimbo', lat: -30 }, { r: 'Valparaíso', lat: -33 }],
    datos: ['El mar se calienta más de lo normal', 'Peces de aguas frías se alejan o bajan', 'Aparecen especies de aguas cálidas'],
    accion: ['Fíjate en la temperatura del agua en Marea', 'Respeta tallas: los peces están bajo estrés', 'Informa especies raras a Sernapesca'],
    fuente: { nombre: 'SHOA · Comité ERFEN', url: 'https://www.shoa.cl' },
    narracion: [
      'Cuando llega El Niño, el mar de Chile cambia. Y la pesca también.',
      'Las aguas del norte y del centro se calientan más de lo normal.',
      'Los peces de aguas frías, como la anchoveta, se alejan o bajan a mayor profundidad, y aparecen especies de aguas cálidas que casi nunca vemos.',
      'Revisa la temperatura del agua en Marea antes de salir, y si ves una especie rara, avísale a Sernapesca.',
      'Entender El Niño nos ayuda a pescar mejor. Fuentes: SHOA y Comité ERFEN.',
    ],
  },
  {
    id: 'marea-roja', cat: 'clima', icono: '🦪', t1: 'MAREA ROJA', t2: 'LO QUE DEBES SABER',
    mapa: [{ r: 'Los Lagos', lat: -41.5 }, { r: 'Aysén', lat: -45.5 }, { r: 'Magallanes', lat: -53 }],
    datos: ['Son floraciones de microalgas tóxicas', 'Los mariscos acumulan la toxina', 'Cocinarlos NO elimina el veneno'],
    accion: ['No extraigas mariscos en zonas con alerta', 'Compra solo mariscos con origen autorizado', 'Revisa los avisos de la Seremi de Salud'],
    fuente: { nombre: 'Minsal · Sernapesca', url: 'https://www.sernapesca.cl' },
    narracion: [
      'Marea roja: lo que todo pescador del sur debe saber.',
      'Es más frecuente en Los Lagos, Aysén y Magallanes.',
      'Son floraciones de microalgas que producen toxinas. Los mariscos las acumulan, y cocinarlos no elimina el veneno.',
      'No saques mariscos en zonas con alerta sanitaria, y revisa siempre los avisos de la Seremi de Salud.',
      'Infórmate antes de mariscar. Fuentes: Ministerio de Salud y Sernapesca.',
    ],
  },
  {
    id: 'vedas', cat: 'conservacion', icono: '🐟', t1: '¿PARA QUÉ', t2: 'SIRVEN LAS VEDAS?',
    mapa: null,
    datos: ['Protegen a los peces cuando se reproducen', 'La corvina tiene veda en octubre y noviembre', 'También rigen para la pesca recreativa'],
    accion: ['Revisa las vedas en Marea antes de salir', 'Si capturas una especie en veda, suéltala', 'Sernapesca fiscaliza y multa'],
    fuente: { nombre: 'Subpesca · Sernapesca', url: 'https://www.subpesca.cl' },
    narracion: [
      '¿Para qué sirven las vedas? Te lo explico en un minuto.',
      'Una veda es un período en que no se puede capturar una especie.',
      'Se fijan cuando los peces se reproducen, para que dejen crías. La corvina, por ejemplo, tiene veda en octubre y noviembre, y también rige para la pesca recreativa.',
      'Revisa las vedas en Marea antes de salir. Si capturas una especie en veda, suéltala con cuidado.',
      'Respetar las vedas es asegurar peces para mañana. Fuentes: Subpesca y Sernapesca.',
    ],
  },
  {
    id: 'tallas', cat: 'conservacion', icono: '📏', t1: 'TALLAS MÍNIMAS', t2: 'MEDIR ANTES DE LLEVAR',
    mapa: null,
    datos: ['Un pez chico aún no se ha reproducido', 'Cada especie tiene su talla mínima legal', 'Hay un máximo de piezas por jornada'],
    accion: ['Lleva una huincha en tu equipo', 'Suelta los peces bajo la talla', 'Revisa límites por especie en Marea'],
    fuente: { nombre: 'Subpesca · Res. Ex. 443/2025', url: 'https://www.subpesca.cl' },
    narracion: [
      'Tallas mínimas: por qué medir antes de llevarte un pez.',
      'Cada especie tiene una talla mínima legal.',
      'Un pez más chico que esa talla probablemente aún no se ha reproducido. Si lo sacamos, no deja descendencia. Además, hay un máximo de piezas por jornada.',
      'Lleva una huincha en tu equipo, suelta los peces bajo la talla, y revisa los límites por especie en Marea.',
      'Medir es cuidar. Fuente: Subsecretaría de Pesca.',
    ],
  },
  {
    id: 'amerb', cat: 'conservacion', icono: '🐚', t1: 'ÁREAS DE MANEJO', t2: 'EL MAR CUIDADO POR SU GENTE',
    mapa: [{ r: 'Coquimbo', lat: -30 }, { r: 'Valparaíso', lat: -33 }, { r: 'Biobío', lat: -36.8 }, { r: 'Los Lagos', lat: -41.5 }],
    datos: ['Sindicatos de pescadores administran sectores de costa', 'Cuidan recursos como el loco y las algas', 'El loco se recuperó gracias a este sistema'],
    accion: ['No extraigas recursos dentro de un área de manejo', 'Respeta la señalética de las caletas', 'Compra productos con origen legal'],
    fuente: { nombre: 'Subpesca · Ley General de Pesca', url: 'https://www.subpesca.cl' },
    narracion: [
      'En Chile hay pedazos de mar cuidados por los propios pescadores. Se llaman áreas de manejo.',
      'Están a lo largo de casi toda la costa, frente a las caletas.',
      'En ellas, los sindicatos de pescadores artesanales administran recursos como el loco y las algas, y deciden cuánto sacar. Así el loco se recuperó.',
      'Dentro de un área de manejo no se puede extraer sin autorización. Respeta la señalética de las caletas.',
      'Un modelo chileno que el mundo estudia. Fuente: Subsecretaría de Pesca.',
    ],
  },
  {
    id: 'areas-protegidas', cat: 'conservacion', icono: '🐋', t1: 'ÁREAS MARINAS', t2: 'PROTEGIDAS DE CHILE',
    mapa: [{ r: 'Coquimbo', lat: -29.3 }, { r: 'Los Lagos', lat: -43 }, { r: 'Magallanes', lat: -54 }],
    datos: ['Chile protege más del 40 % de su mar', 'Incluye parques en Rapa Nui y Juan Fernández', 'También reservas costeras como Pingüino de Humboldt'],
    accion: ['Infórmate antes de pescar cerca de una reserva', 'En parques marinos no se pesca', 'Avisa a Sernapesca si ves pesca ilegal'],
    fuente: { nombre: 'Ministerio del Medio Ambiente', url: 'https://mma.gob.cl' },
    narracion: [
      'Chile es uno de los países que más protege su mar.',
      'Hay áreas protegidas desde el norte hasta Magallanes, además de grandes parques en Rapa Nui y Juan Fernández.',
      'En total, más del cuarenta por ciento de nuestra zona marina tiene alguna protección. En los parques marinos no se puede pescar.',
      'Antes de pescar cerca de una reserva, infórmate de sus reglas, y si ves pesca ilegal, avísale a Sernapesca.',
      'Un mar protegido es un mar con futuro. Fuente: Ministerio del Medio Ambiente.',
    ],
  },
  {
    id: 'pinguino', cat: 'fauna', icono: '🐧', t1: 'PINGÜINO', t2: 'DE HUMBOLDT',
    mapa: [{ r: 'Atacama', lat: -27.4 }, { r: 'Coquimbo', lat: -29.3 }, { r: 'Valparaíso', lat: -32.5 }],
    datos: ['Anida en islas e islotes del norte y centro', 'Se alimenta de anchovetas y sardinas', 'Es una especie vulnerable'],
    accion: ['No te acerques a sus colonias', 'No dejes líneas ni anzuelos en el mar', 'Visítalo solo con operadores autorizados'],
    fuente: { nombre: 'Lista Roja UICN · CONAF', url: 'https://www.iucnredlist.org' },
    narracion: [
      'No todos los pingüinos viven en el hielo. En nuestra costa vive el pingüino de Humboldt.',
      'Anida en islas e islotes del norte y centro de Chile, como los de la Reserva Nacional Pingüino de Humboldt.',
      'Se alimenta de anchovetas y sardinas, y es una especie vulnerable: las redes, el plástico y la perturbación de sus colonias lo afectan.',
      'No te acerques a sus colonias, no dejes líneas ni anzuelos en el mar, y visítalo solo con operadores autorizados.',
      'Un vecino de nuestra costa que merece cuidado. Fuentes: UICN y CONAF.',
    ],
  },
  {
    id: 'ballena-azul', cat: 'fauna', icono: '🐳', t1: 'LA BALLENA AZUL', t2: 'EN EL SUR DE CHILE',
    mapa: [{ r: 'Los Lagos', lat: -42 }, { r: 'Aysén', lat: -43.8 }],
    datos: ['Es el animal más grande que ha existido', 'Llega al golfo de Corcovado a alimentarse', 'Come krill: toneladas al día'],
    accion: ['Navega lento si las ves', 'Mantén distancia de al menos 100 metros', 'Prefiere tours certificados'],
    fuente: { nombre: 'Ministerio del Medio Ambiente', url: 'https://mma.gob.cl' },
    narracion: [
      'El animal más grande que ha existido en la Tierra visita cada año el sur de Chile: la ballena azul.',
      'Llega al norte de la Patagonia, entre Chiloé y el golfo de Corcovado.',
      'Viene a alimentarse de krill, pequeños crustáceos que come por toneladas cada día. Es una especie en peligro.',
      'Si navegas y las ves, baja la velocidad, mantén al menos cien metros de distancia y prefiere tours certificados.',
      'Chile es uno de sus santuarios. Fuente: Ministerio del Medio Ambiente.',
    ],
  },
  {
    id: 'acidificacion', cat: 'clima', icono: '🧪', t1: 'EL MAR', t2: 'SE ESTÁ ACIDIFICANDO',
    mapa: null,
    datos: ['El océano absorbe parte del CO₂ que emitimos', 'El agua se vuelve más ácida', 'Afecta a choritos, ostras y locos'],
    accion: ['Reduce tu huella: comparte el auto a la playa', 'Apoya la acuicultura y pesca responsables', 'Infórmate con fuentes científicas'],
    fuente: { nombre: 'IPCC · Ministerio del Medio Ambiente', url: 'https://www.ipcc.ch' },
    narracion: [
      'El cambio climático también se nota bajo el agua: el mar se está acidificando.',
      'El océano absorbe una parte del dióxido de carbono que emitimos.',
      'Al absorberlo, el agua se vuelve más ácida, y a los choritos, ostras y locos les cuesta más formar sus conchas.',
      'Pequeñas acciones suman: comparte el auto para ir a la playa y apoya la pesca responsable.',
      'Un mar sano depende de todos. Fuentes: IPCC y Ministerio del Medio Ambiente.',
    ],
  },
  {
    id: 'kelp', cat: 'fauna', icono: '🌿', t1: 'BOSQUES', t2: 'BAJO EL MAR',
    mapa: [{ r: 'Antofagasta', lat: -23.6 }, { r: 'Coquimbo', lat: -30 }, { r: 'Los Lagos', lat: -41.5 }, { r: 'Magallanes', lat: -53 }],
    datos: ['Las algas pardas forman bosques submarinos', 'Son refugio y comedor de muchos peces', 'Su extracción está regulada'],
    accion: ['Pesca cerca de los bosques, sin dañarlos', 'No arranques algas sin autorización', 'Recoge tus líneas y plásticos'],
    fuente: { nombre: 'Subpesca · IFOP', url: 'https://www.subpesca.cl' },
    narracion: [
      'Bajo el mar de Chile hay bosques. Son los bosques de huiro.',
      'Se encuentran a lo largo de toda la costa, desde el norte hasta Magallanes.',
      'Estas algas pardas crecen como árboles y son refugio, guardería y comedor de muchos peces. Por eso su extracción está regulada.',
      'Puedes pescar cerca de ellos, pero no los dañes, y nunca arranques algas sin autorización.',
      'Donde hay bosque, hay pesca. Fuentes: Subpesca e IFOP.',
    ],
  },
  {
    id: 'lobo-marino', cat: 'fauna', icono: '🦭', t1: 'EL LOBO MARINO', t2: 'PROTEGIDO POR LEY',
    mapa: [{ r: 'Antofagasta', lat: -23.6 }, { r: 'Valparaíso', lat: -33 }, { r: 'Biobío', lat: -36.8 }, { r: 'Los Lagos', lat: -41.5 }],
    datos: ['Vive en toda la costa de Chile', 'Está prohibido cazarlo o dañarlo', 'Alimentarlo lo pone en peligro'],
    accion: ['No le des comida en caletas y muelles', 'No te acerques a sus loberas', 'Si ves uno herido, avisa a Sernapesca'],
    fuente: { nombre: 'Sernapesca', url: 'https://www.sernapesca.cl' },
    narracion: [
      'Es el vecino más famoso de las caletas: el lobo marino común.',
      'Vive a lo largo de toda la costa de Chile, en loberas sobre las rocas.',
      'Está protegido: está prohibido cazarlo o dañarlo. Y aunque parezca buena idea, darle comida lo acostumbra a las personas y lo pone en peligro.',
      'No lo alimentes en caletas ni muelles, y si ves uno herido o enredado, avísale a Sernapesca.',
      'Respetarlo es la mejor forma de cuidarlo. Fuente: Sernapesca.',
    ],
  },
  {
    id: 'licencia', cat: 'conservacion', icono: '🎣', t1: 'LICENCIA', t2: 'DE PESCA RECREATIVA',
    mapa: null,
    datos: ['La pesca recreativa requiere licencia', 'Se obtiene en línea en Sernapesca', 'Ayuda a conocer y cuidar las especies'],
    accion: ['Saca tu licencia antes de salir', 'Llévala contigo al pescar', 'Practica la captura y suelta'],
    fuente: { nombre: 'Sernapesca · Ley 20.256', url: 'https://www.sernapesca.cl' },
    narracion: [
      '¿Sabías que para pescar por deporte en Chile necesitas una licencia?',
      'Así lo establece la ley de pesca recreativa.',
      'La licencia se obtiene en línea en el sitio de Sernapesca, y ayuda a conocer cuántos pescadores hay y a cuidar mejor las especies.',
      'Sácala antes de salir, llévala contigo, y practica la captura y suelta.',
      'Pescar con licencia es pescar con responsabilidad. Fuente: Sernapesca.',
    ],
  },
];

export function temaDelDia(hoy) {
  const n = Math.floor(Date.parse(hoy) / 864e5);
  return TEMAS[((n % TEMAS.length) + TEMAS.length) % TEMAS.length];
}

/**
 * Frases completas para el formato "¿Sabías que…?" (una por cada dato del tema, en el mismo orden).
 * Llevan sujeto para que se entiendan solas: "¿Sabías que el chungungo es…?" y no "¿Sabías qué? Es…".
 * Solo reescriben los datos del tema; no agregan información nueva.
 */
export const SABIAS = {
  chungungo: ['el chungungo es la nutria marina más pequeña del mundo', 'el chungungo vive en costas rocosas de Perú y Chile', 'el chungungo está en peligro de extinción'],
  humboldt: ['la corriente de Humboldt trae agua fría desde el sur', 'en la corriente de Humboldt la surgencia sube nutrientes a la superficie', 'la corriente de Humboldt hace de nuestro mar uno de los más productivos del planeta'],
  'el-nino': ['con El Niño el mar se calienta más de lo normal', 'con El Niño los peces de aguas frías se alejan o bajan', 'con El Niño aparecen especies de aguas cálidas'],
  'marea-roja': ['la marea roja es una floración de microalgas tóxicas', 'con la marea roja los mariscos acumulan la toxina', 'cocinar mariscos con marea roja NO elimina el veneno'],
  vedas: ['las vedas protegen a los peces cuando se reproducen', 'la corvina tiene veda en octubre y noviembre', 'las vedas también rigen para la pesca recreativa'],
  tallas: ['un pez chico aún no se ha reproducido', 'cada especie tiene su talla mínima legal', 'hay un máximo de piezas por jornada de pesca'],
  amerb: ['en las áreas de manejo, sindicatos de pescadores administran sectores de costa', 'las áreas de manejo cuidan recursos como el loco y las algas', 'el loco se recuperó gracias a las áreas de manejo'],
  'areas-protegidas': ['Chile protege más del 40 % de su mar', 'Chile tiene parques marinos en Rapa Nui y Juan Fernández', 'Chile también protege reservas costeras como Pingüino de Humboldt'],
  pinguino: ['el pingüino de Humboldt anida en islas e islotes del norte y centro', 'el pingüino de Humboldt se alimenta de anchovetas y sardinas', 'el pingüino de Humboldt es una especie vulnerable'],
  'ballena-azul': ['la ballena azul es el animal más grande que ha existido', 'la ballena azul llega al golfo de Corcovado a alimentarse', 'la ballena azul come toneladas de krill al día'],
  acidificacion: ['el océano absorbe parte del CO₂ que emitimos', 'al absorber CO₂, el agua del mar se vuelve más ácida', 'la acidificación del mar afecta a choritos, ostras y locos'],
  kelp: ['las algas pardas forman bosques submarinos', 'los bosques de huiro son refugio y comedor de muchos peces', 'la extracción del huiro está regulada'],
  'lobo-marino': ['el lobo marino vive en toda la costa de Chile', 'está prohibido cazar o dañar al lobo marino', 'alimentar al lobo marino lo pone en peligro'],
  licencia: ['la pesca recreativa requiere licencia', 'la licencia de pesca recreativa se obtiene en línea en Sernapesca', 'la licencia de pesca ayuda a conocer y cuidar las especies'],
};
const mayus = (x) => x.charAt(0).toUpperCase() + x.slice(1);

/** Formatos: rotan para que los videos no se vean todos iguales. */
export const FORMATOS = ['completo', 'dato', 'mezcla', 'mapa', 'accion'];
const diaN = (hoy) => Math.floor(Date.parse(hoy) / 864e5);
/** Rota por publicación, no por fecha: cada formato sale una vez cada 5 videos (el "¿Sabías que…?" incluido),
 *  contando solo los días de EDUCA_DIAS. El lunes 2026-12-14 es la publicación 1 ("dato"). */
const BASE_FORMATO = diaN('2026-12-14');
export function formatoDelDia(hoy, dias = process.env.EDUCA_DIAS || '0,1,3,5') {
  const ds = new Set(String(dias).split(',').map((x) => Number(x.trim())).filter((x) => x >= 0 && x <= 6));
  if (!ds.size) [0, 1, 3, 5].forEach((x) => ds.add(x));
  const fin = diaN(hoy), signo = fin >= BASE_FORMATO ? 1 : -1;
  let n = 0;
  for (let d = BASE_FORMATO; d !== fin; d += signo) if (ds.has(new Date(d * 864e5).getUTCDay())) n += signo;
  const L = FORMATOS.length;
  return FORMATOS[(((n + 1) % L) + L) % L];
}
const NOMBRES = {
  chungungo: 'El chungungo', humboldt: 'La corriente de Humboldt', 'el-nino': 'El Niño y la pesca', 'marea-roja': 'La marea roja',
  vedas: 'Las vedas', tallas: 'Las tallas mínimas', amerb: 'Las áreas de manejo', 'areas-protegidas': 'Las áreas marinas protegidas',
  pinguino: 'El pingüino de Humboldt', 'ballena-azul': 'La ballena azul', acidificacion: 'La acidificación del mar', kelp: 'Los bosques de huiro',
  'lobo-marino': 'El lobo marino', licencia: 'La licencia de pesca recreativa',
};
const nombre = (t) => NOMBRES[t.id] || `${t.t1} ${t.t2}`.toLowerCase().replace(/^./, (c) => c.toUpperCase());

/**
 * Plan del video: lista de escenas { tipo, texto (narración), ...datos de pantalla }.
 * tipos: portada · mapa · lista (datos o acciones) · dato (uno grande) · cierre.
 */
export function planVideo(tema, formato, hoy) {
  const c = CAT[tema.cat];
  const portada = { tipo: 'portada', chip: c.chip, color: c.color, t1: tema.t1, t2: tema.t2, icono: tema.icono, texto: tema.narracion[0] };
  const mapa = tema.mapa && { tipo: 'mapa', chip: c.chip, color: c.color, t1: tema.t1, t2: tema.t2, puntos: tema.mapa, texto: tema.narracion[1] };
  const datos = { tipo: 'lista', chip: c.chip, color: c.color, h: 'DATOS CLAVE', hColor: '#ffcc33', borde: '#ffb02e', marca: '•', items: tema.datos, icono: tema.icono, texto: tema.narracion[2] };
  const accion = { tipo: 'lista', chip: c.chip, color: c.color, h: '¿QUÉ PUEDES HACER TÚ?', hColor: '#5fe3a1', borde: '#3fd18b', marca: '✓', items: tema.accion, icono: '🎣', texto: tema.narracion[3] };
  const cierre = { tipo: 'cierre', t1: tema.t1, t2: tema.t2, fuente: tema.fuente.nombre, texto: tema.narracion[4] };
  if (formato === 'mezcla') {
    // Un dato de tres temas distintos (de categorías variadas), en un solo video.
    const n = diaN(hoy);
    const otros = TEMAS.filter((x) => x.id !== tema.id);
    const elegidos = [tema, otros[(n * 3) % otros.length], otros[(n * 3 + 5) % otros.length]].filter((x, k, a) => a.findIndex((y) => y.id === x.id) === k);
    return {
      titulo: '3 datos del mar de Chile', temas: elegidos,
      escenas: [
        { tipo: 'portada', chip: 'MAREA EDUCA', color: '#7b5cff', t1: '3 DATOS', t2: 'DEL MAR DE CHILE', icono: '🌊', texto: 'Tres datos del mar de Chile que quizás no conocías.' },
        ...elegidos.map((t, k) => ({ tipo: 'dato', chip: CAT[t.cat].chip, color: CAT[t.cat].color, n: k + 1, titulo: `${t.t1} ${t.t2}`, dato: t.datos[0], icono: t.icono, texto: `${['Uno', 'Dos', 'Tres'][k]}: ${nombre(t)}. ${t.datos[0]}.` })),
        { tipo: 'cierre', t1: '3 DATOS', t2: 'DEL MAR DE CHILE', fuente: [...new Set(elegidos.map((t) => t.fuente.nombre))].join(' · '), texto: '¿Cuál te sorprendió más? Síguenos para más datos del mar de Chile.' },
      ],
    };
  }
  if (formato === 'mapa' && !mapa) formato = 'dato'; // tema sin mapa: dato rápido
  if (formato === 'dato') {
    const k = diaN(hoy) % tema.datos.length;
    const frase = SABIAS[tema.id]?.[k];
    const d = frase ? `${mayus(frase)}.` : tema.datos[k];
    const texto = frase ? `¿Sabías que ${frase}?` : `¿Sabías que…? ${tema.datos[k]}.`;
    return { titulo: nombre(tema), temas: [tema], gancho: texto, escenas: [portada, { tipo: 'dato', chip: c.chip, color: c.color, n: '', titulo: '¿SABÍAS QUE…?', dato: d, icono: tema.icono, texto }, cierre] };
  }
  if (formato === 'mapa' && mapa) return { titulo: nombre(tema), temas: [tema], escenas: [portada, mapa, cierre] };
  if (formato === 'accion') return { titulo: nombre(tema), temas: [tema], escenas: [portada, accion, cierre] };
  return { titulo: nombre(tema), temas: [tema], escenas: [portada, ...(mapa ? [mapa] : []), datos, accion, cierre] };
}

// ---------- mapa de Chile (silueta estilizada, ensanchada para leerse en vertical) ----------
const CONTORNO = [[-70.3, -18.4], [-70.2, -23.6], [-71.4, -30], [-71.6, -33], [-72.6, -36.8], [-73.6, -37.6], [-73.4, -39.8], [-73.9, -41.8], [-74.3, -43.5], [-75.5, -47], [-75.3, -50], [-74.5, -52.5], [-71, -54], [-68.6, -55],
  [-68.6, -52.3], [-71.9, -52], [-72.3, -50], [-71.9, -48], [-71.8, -46], [-71.9, -44], [-71.7, -42], [-71.6, -40], [-71.2, -38], [-70.7, -36], [-70, -34], [-69.9, -32], [-70, -30], [-69.6, -28], [-68.4, -26], [-68.2, -24], [-67, -23], [-68.2, -21], [-68.8, -19], [-69.5, -17.5]];
const MX = (lon) => 640 + (lon + 72) * 46; // escala horizontal exagerada (estilizado)
const MY = (lat) => 470 + (-17.5 - lat) * 30;
const siluetaChile = () => CONTORNO.map(([lo, la], i) => `${i ? 'L' : 'M'}${MX(lo).toFixed(0)},${MY(la).toFixed(0)}`).join(' ') + ' Z';
const costaX = (lat) => { // x de la costa a esa latitud (interpolando la línea oeste)
  const oeste = CONTORNO.slice(0, 14);
  for (let i = 0; i < oeste.length - 1; i++) {
    const [a, b] = [oeste[i], oeste[i + 1]];
    if (lat <= a[1] && lat >= b[1]) { const f = (lat - a[1]) / (b[1] - a[1]); return MX(a[0] + (b[0] - a[0]) * f); }
  }
  return MX(-72);
};

// ---------- render ----------
function htmlEscena(e, i) {
  const chip = (txt, color) => `<div class="chip" style="background:${color}">${esc(txt)}</div>`;
  if (e.tipo === 'portada') return `<div class="esc" id="e${i}" data-tipo="portada">${chip(e.chip, e.color)}<h1>${esc(e.t1)}<b>${esc(e.t2)}</b></h1><div class="icono flota">${e.icono}</div></div>`;
  if (e.tipo === 'mapa') {
    const pts = e.puntos.map((p, k) => ({ ...p, x: costaX(p.lat) + 6, y: MY(p.lat), k }));
    return `<div class="esc" id="e${i}" data-tipo="mapa">${chip(e.chip, e.color)}<h1 style="font-size:78px">${esc(e.t1)}<b>${esc(e.t2)}</b></h1>
      <svg width="1080" height="1920" style="position:absolute;inset:0"><path d="${siluetaChile()}" fill="rgba(40,50,70,.85)" stroke="#d8e3f0" stroke-width="5"/>
      ${pts.map((p) => `<circle class="pc" cx="${p.x}" cy="${p.y}" r="16" fill="#ff4a3d"/><circle class="pr" cx="${p.x}" cy="${p.y}" r="16" fill="none" stroke="#ff4a3d" stroke-width="5"/>`).join('')}</svg>
      ${pts.map((p) => `<div class="etq" style="right:${1080 - p.x + 50}px;top:${p.y - 34}px;opacity:0">${esc(p.r.toUpperCase())}</div>`).join('')}</div>`;
  }
  if (e.tipo === 'lista') return `<div class="esc" id="e${i}" data-tipo="lista">${chip(e.chip, e.color)}<div class="caja" style="top:420px;border-color:${e.borde}"><h2 style="color:${e.hColor}">${esc(e.h)}</h2><ul>${e.items.map((d) => `<li>${e.marca} ${esc(d)}</li>`).join('')}</ul></div><div class="icono flota" style="top:1050px;font-size:240px">${e.icono}</div></div>`;
  if (e.tipo === 'dato') return `<div class="esc" id="e${i}" data-tipo="dato">${chip(e.chip, e.color)}${e.n ? `<div class="num">${e.n}</div>` : ''}<div class="icono flota" style="top:${e.n ? 470 : 330}px;font-size:260px">${e.icono}</div><div class="caja grande" style="top:${e.n ? 860 : 760}px"><h2>${esc(e.titulo)}</h2><p>${esc(e.dato)}</p></div></div>`;
  return `<div class="esc" id="e${i}" data-tipo="cierre">${chip('MAREA EDUCA', '#7b5cff')}<div class="logo">🌊</div><h1 style="top:820px;font-size:80px">${esc(e.t1)}<b>${esc(e.t2)}</b></h1><div class="fuente">Fuente: ${esc(e.fuente)}</div><div class="marca"><b>marea.usiv.cl</b></div></div>`;
}

function html(escenas) {
  const tl = escenas.map((e) => ({ ini: e.ini, dur: e.dur, sub: e.sub }));
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;width:1080px;height:1920px;overflow:hidden;font-family:"Arial Black","Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#fff}
  body{background:linear-gradient(180deg,#0d3a63 0%,#0a2747 45%,#061425 100%)}
  .rayo{position:absolute;top:-200px;width:160px;height:1500px;background:linear-gradient(180deg,rgba(150,210,255,.18),rgba(150,210,255,0));transform-origin:top center}
  .burbuja{position:absolute;border-radius:50%;background:rgba(190,225,255,.25)}
  .esc{position:absolute;inset:0;opacity:0}
  .chip{position:absolute;top:70px;left:50%;transform:translateX(-50%);border-radius:999px;padding:16px 38px;font-size:34px;letter-spacing:1px;white-space:nowrap;box-shadow:0 8px 30px rgba(0,0,0,.35)}
  h1{position:absolute;top:170px;left:40px;right:40px;margin:0;text-align:center;font-size:96px;line-height:1.02;letter-spacing:-1px;text-shadow:0 6px 24px rgba(0,0,0,.5)}
  h1 b{display:block;color:#ffcc33}
  .icono{position:absolute;left:0;right:0;top:820px;text-align:center;font-size:300px;filter:drop-shadow(0 20px 40px rgba(0,0,0,.5))}
  .caja{position:absolute;left:60px;right:60px;border:4px solid #ffb02e;border-radius:28px;background:rgba(10,18,32,.82);padding:40px 46px;box-shadow:0 20px 50px rgba(0,0,0,.45)}
  .caja h2{margin:0 0 22px;color:#ffcc33;font-size:46px}
  .caja li{font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-weight:800;font-size:46px;line-height:1.25;margin:0 0 20px;list-style:none;opacity:0}
  .caja ul{margin:0;padding:0}
  .caja.grande p{margin:0;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-weight:800;font-size:62px;line-height:1.2}
  .num{position:absolute;top:180px;left:0;right:0;text-align:center;font-size:200px;color:#ffcc33;text-shadow:0 10px 30px rgba(0,0,0,.5)}
  .etq{position:absolute;border:3px solid #ffb02e;border-radius:16px;background:rgba(10,18,32,.9);padding:12px 22px;font-size:34px;white-space:nowrap}
  .sub{position:absolute;left:30px;right:30px;bottom:110px;min-height:150px;border-radius:26px;background:rgba(5,10,20,.88);border:2px solid rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;text-align:center;padding:20px 40px;font-size:44px;line-height:1.2}
  .barra{position:absolute;left:60px;right:60px;bottom:60px;height:8px;border-radius:4px;background:rgba(255,255,255,.2)}
  .barra i{display:block;height:100%;width:0;background:#fff;border-radius:4px}
  .fuente{position:absolute;left:60px;right:60px;top:1080px;text-align:center;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-weight:700;font-size:40px;opacity:.9}
  .marca{position:absolute;left:0;right:0;top:1250px;text-align:center}
  .marca b{background:#fff;color:#0a5fd6;border-radius:999px;padding:22px 50px;font-size:56px}
  .logo{position:absolute;top:620px;left:0;right:0;text-align:center;font-size:120px}
  </style></head><body>
  ${[...Array(6)].map((_, i) => `<div class="rayo" id="r${i}" style="left:${80 + i * 170}px"></div>`).join('')}
  ${[...Array(28)].map((_, i) => `<div class="burbuja" id="b${i}"></div>`).join('')}
  ${escenas.map(htmlEscena).join('')}
  <div class="sub" id="sub"></div><div class="barra"><i id="bar"></i></div>
  <script>
    const E = ${JSON.stringify(tl)};
    const B = [...Array(28)].map((_, i) => ({ x: (i * 397) % 1080, s: 8 + (i * 7) % 22, v: 40 + (i * 13) % 60, f: i * 0.37 }));
    const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
    window.render = (t) => {
      for (let i = 0; i < 6; i++) { const r = document.getElementById('r' + i); r.style.transform = 'rotate(' + (Math.sin(t * 0.4 + i) * 6 + (i - 2.5) * 4) + 'deg)'; r.style.opacity = 0.5 + 0.5 * Math.sin(t * 0.7 + i * 1.3); }
      B.forEach((b, i) => { const el = document.getElementById('b' + i); const y = 1920 - ((t * b.v + b.f * 400) % 2100); el.style.cssText = 'left:' + (b.x + Math.sin(t + b.f) * 20) + 'px;top:' + y + 'px;width:' + b.s + 'px;height:' + b.s + 'px'; });
      const total = E[E.length - 1].ini + E[E.length - 1].dur;
      document.getElementById('bar').style.width = (100 * Math.min(1, t / total)) + '%';
      let sub = '';
      E.forEach((e, i) => {
        const lt = t - e.ini, F = 0.35;
        let o = 0;
        if (lt >= -F && lt <= e.dur + F) o = Math.min(1, (lt + F) / F, (e.dur + F - lt) / F);
        const el = document.getElementById('e' + i);
        el.style.opacity = Math.max(0, o);
        if (o <= 0) return;
        el.style.transform = 'scale(' + (1 + 0.02 * Math.max(0, lt) / e.dur) + ')';
        if (lt >= 0 && lt <= e.dur) sub = e.sub;
        el.querySelectorAll('.flota').forEach((f) => { f.style.transform = 'translateY(' + Math.sin(t * 1.6) * 18 + 'px) rotate(' + Math.sin(t * 1.1) * 4 + 'deg)'; });
        const tipo = el.dataset.tipo;
        if (tipo === 'mapa') {
          const pc = el.querySelectorAll('.pc'), pr = el.querySelectorAll('.pr'), pe = el.querySelectorAll('.etq');
          pc.forEach((_, k) => {
            const a = ease((lt - 0.4 - k * 0.6) / 0.5);
            pe[k].style.opacity = a; pe[k].style.transform = 'translateX(' + (1 - a) * -30 + 'px)';
            const ph = Math.max(0, ((lt - k * 0.6) % 1.6) / 1.6);
            pr[k].setAttribute('r', 16 + ph * 46); pr[k].style.opacity = a * (1 - ph); pc[k].style.opacity = a;
          });
        }
        if (tipo === 'lista') { const n = el.querySelectorAll('li'); n.forEach((li, k) => { const a = ease((lt - 0.5 - k * (e.dur - 1) / n.length) / 0.5); li.style.opacity = a; li.style.transform = 'translateX(' + (1 - a) * -30 + 'px)'; }); }
        if (tipo === 'dato') { const c = el.querySelector('.caja'); const a = ease((lt - 0.3) / 0.6); c.style.opacity = a; c.style.transform = 'translateY(' + (1 - a) * 60 + 'px)'; }
      });
      document.getElementById('sub').textContent = sub;
    };
  </script></body></html>`;
}

/** Subtítulo corto por escena (la narración completa se oye; en pantalla, la idea principal). */
const subtitulo = (s) => {
  const t = s.replace(/\s+/g, ' ').trim();
  const corte = t.split(/(?<=[.?!])\s/)[0];
  return (corte.length <= 90 ? corte : t.slice(0, 87).replace(/\s\S*$/, '') + '…').toUpperCase();
};

export function textoEducativo(plan, conLink, tema_musica) {
  const [t0] = plan.temas;
  const lineas = plan.temas.length > 1
    ? [`🌊 ${plan.titulo}`, '', ...plan.temas.map((t, k) => `${k + 1}. ${t.icono} ${nombre(t)}: ${t.datos[0]}`)]
    : [`${t0.icono} ${plan.titulo}`, '', plan.gancho || t0.narracion[0], '', ...t0.datos.map((d) => `• ${d}`), '', '¿Qué puedes hacer tú?', ...t0.accion.map((d) => `✓ ${d}`)];
  const fuentes = [...new Set(plan.temas.map((t) => t.fuente.nombre))].join(' · ');
  const tags = [...new Set(plan.temas.map((t) => CAT[t.cat].tag))].join(' ');
  return [
    ...lineas, '',
    `📚 Fuente: ${fuentes}`,
    conLink ? 'Revisa vedas, tallas y la mejor hora para pescar 👉 https://marea.usiv.cl' : 'Vedas, tallas y la mejor hora para pescar en marea.usiv.cl (link en la bio)',
    ...(tema_musica ? ['', audio.creditoMusica(tema_musica)] : []),
    '',
    `#mareaeduca ${tags} #marchileno #pescachile #pescaresponsable #mareausiv`,
  ].join('\n');
}

/** Genera el reel educativo. Devuelve { archivo, tema, formato, ig, fb }. */
export async function generarEducativo(tema, dir, hoy, formato = formatoDelDia(hoy)) {
  process.env.VOZ_NEURAL = process.env.VOZ_EDUCA || 'es-CL-LorenzoNeural'; // otro narrador
  const plan = planVideo(tema, formato, hoy);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marea-educa-'));
  try {
    let t = 0.4;
    const escenas = [];
    const voces = [];
    for (const e of plan.escenas) {
      const v = await audio.prepararVoz([{ t: 0, texto: e.texto }], log);
      const dur = Math.max(3, (v ? v.duracion : 5) + 0.3);
      if (v) for (const x of v.voces) voces.push({ ...x, t: t + 0.2 });
      escenas.push({ ...e, ini: t, dur, sub: subtitulo(e.texto) });
      t += dur + 0.2;
    }
    const total = t + 0.8;
    const frames = path.join(tmp, 'f');
    fs.mkdirSync(frames);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(html(escenas), { waitUntil: 'load' });
    await page.waitForTimeout(300);
    const N = Math.round(total * FPS);
    for (let i = 0; i < N; i++) {
      await page.evaluate((x) => window.render(x), i / FPS);
      await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 86 });
    }
    await browser.close();
    const mudo = path.join(tmp, 'mudo.mp4');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, 'f%05d.jpg'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mudo]);
    const archivo = `educativo-${hoy}.mp4`;
    const musica = await audio.musicaDelDia(new Date(Date.parse(hoy) + 3 * 864e5).toISOString().slice(0, 10), log); // otro tema que el de la mañana
    audio.mezclar(mudo, path.join(dir, archivo), voces, musica, log);
    log(`Reel educativo listo: ${archivo} (${formato} · ${plan.temas.map((x) => x.id).join(', ')} · ${total.toFixed(1)} s)`);
    return { archivo, tema: plan.temas.map((x) => x.id).join('+'), formato, reel: true, ig: textoEducativo(plan, false, musica?.tema), fb: textoEducativo(plan, true, musica?.tema) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function main() {
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const tema = arg('--tema') ? TEMAS.find((x) => x.id === arg('--tema')) : temaDelDia(hoy);
  if (!tema) throw new Error('Tema desconocido. Opciones: ' + TEMAS.map((x) => x.id).join(', '));
  const formato = arg('--formato') || process.env.EDUCA_FORMATO || formatoDelDia(hoy);
  if (!FORMATOS.includes(formato)) throw new Error('Formato desconocido. Opciones: ' + FORMATOS.join(', '));
  const dir = path.resolve(process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && !['--tema', '--formato'].includes(all[i - 1])) || process.env.PUBLIC_DIR || 'salida');
  fs.mkdirSync(dir, { recursive: true });
  const post = await generarEducativo(tema, dir, hoy, formato);
  fs.writeFileSync(path.join(dir, `educativo-${hoy}.json`), JSON.stringify(post, null, 1));
  fs.writeFileSync(path.join(dir, `educativo-${hoy}.txt`), `INSTAGRAM / TIKTOK:\n${post.ig}\n\nFACEBOOK:\n${post.fb}\n`);
}

if (process.argv[1] && process.argv[1].endsWith('educativo.mjs')) main().catch((e) => { console.error('ERROR:', e); process.exit(1); });
