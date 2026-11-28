# Marea · publicador automático de redes

Cada mañana este script:

1. Abre https://marea.usiv.cl/#hoy en un Chrome sin pantalla y lee el **parte real del día**: índice, mejor momento, avisos, oleaje, agua y luna.
2. Genera un **reel vertical** (y opcionalmente una imagen) con el diseño de Marea. Los martes, jueves y sábados genera además un **Tip de pescador** con un consejo real de la página.
3. Publica en **Instagram** (@mareausiv) con la API oficial. Una vez que vincules Instagram con la página **Marea** y actives "Compartir en Facebook", Instagram comparte cada post sola en la página de Facebook. Si prefieres publicar en Facebook por API, completa `FB_PAGE_TOKEN`.

### Vincular Instagram con la página de Facebook (una vez)

1. En Facebook, actuando como la página **Marea**, ve a **Configuración → Cuentas vinculadas → Instagram → Conectar cuenta → Conectar → Continuar** e inicia sesión con **mareausiv**.
2. En la app de Instagram, ve a **Configuración → Centro de cuentas → Compartir entre perfiles → mareausiv → Compartir en: Marea (página)** y activa **"Compartir automáticamente las publicaciones"**.

Si el parte viene incompleto, **no publica**. Así nunca se muestra un dato inventado.

## Calendario automático de contenido

Todo sale de datos reales de marea.usiv.cl: parte del día, fichas de especies y normativa oficial que muestra la app.

| Día | Contenido |
|---|---|
| Todos los días, 07:40 | 🎬 **Reel + Historia** con el parte de pesca del día |
| Lunes | 🐟 **Especie de la semana**: ficha con descripción, consejo de pescador local, condiciones ideales y dónde pescarla. Rota entre las especies en temporada |
| Martes, jueves y sábado | 💡 **Tip de pescador** del día: espuma, color del agua, señuelos |
| Miércoles | ⚖️ **Pesca responsable**: talla mínima y límites de captura de la especie de la semana, con su fuente oficial |
| Automático | ⏰ **Aviso de temporada**: el día antes y el día en que termina una veda, por ejemplo "Mañana parte la temporada de Corvina" |

Se configura en `.env` o en las variables del repositorio: `TIP_DAYS`, `ESPECIE_DIAS`, `NORMATIVA_DIAS` (0 = domingo … 6 = sábado).
Si falla la lectura de especies, el parte del día igual se publica.

## Dos instalaciones sin duplicados

Puedes tenerlo instalado en **GitHub Actions y en tu servidor a la vez** (o en dos servidores). Antes de cada publicación, el programa **revisa en Instagram** lo publicado hoy:

- Si el reel o el tip de hoy ya está en el perfil, lo salta.
- Si ya hay una historia de hoy, no sube otra.

Para que no lleguen exactamente al mismo segundo, deja una a las 07:40 y la otra a las 07:55. El servidor puede llevar además `ESPERA_MAX_SEG=300`, una espera al azar de hasta 5 minutos. Así una queda como principal y la otra como respaldo: si la primera falla ese día, la segunda publica.

`--forzar` ignora este control. Úsalo solo si quieres publicar de nuevo a propósito.

## Opción A: GitHub Actions (gratis, sin servidor)

GitHub ejecuta el programa todos los días en sus computadores.

1. Crea un repositorio **público** en GitHub, por ejemplo `marea-social`, y sube **todo el contenido** de esta carpeta, incluida la carpeta oculta `.github`. **No subas `.env`.**
2. En el repositorio, ve a **Settings → Secrets and variables → Actions → New repository secret** y crea `IG_ACCESS_TOKEN` con el token.
3. Ve a **Settings → Actions → General → Workflow permissions** y elige **Read and write permissions**.
4. Ve a **Actions → Parte diario Marea → Run workflow** para la primera prueba. Esa corrida crea la rama `medios`.
5. Ve a **Settings → Pages → Source: Deploy from a branch → Branch: `medios` / `(root)` → Save**. Ahí quedan los videos e imágenes públicos para que Instagram los descargue.
6. Vuelve a ejecutar **Run workflow**. Desde ese momento corre solo cada día a las 07:40 de Chile en horario de verano.

La renovación del token no corre en GitHub, porque no puede cambiar sus propios secretos. Si el servidor lo renueva y el token cambia, actualiza el secreto `IG_ACCESS_TOKEN`. Si no, genera uno nuevo en Meta antes de 60 días.

## Reels e Historias (por defecto)

El parte diario sale como **reel vertical de 12 segundos** (1080×1920). La animación tiene cuatro escenas: "¿Sale pesca hoy?", el índice que sube, el mejor momento y las condiciones con el llamado a marea.usiv.cl. El mismo video se publica también como **Historia de Instagram**.

- El video se dibuja y graba en el mismo servidor con Chrome y ffmpeg. Es **gratis, sin marca de agua y sin cuentas externas**, y tarda unos 25 segundos.
- Necesita `ffmpeg` instalado: `sudo apt install ffmpeg`.
- Con `FORMATO=imagen` vuelve a la imagen cuadrada; con `FORMATO=ambos` publica las dos.
- Con `HISTORIAS=no` desactivas la historia diaria.
- **TikTok:** el archivo `reel-AAAA-MM-DD.mp4` queda en la carpeta pública y sirve tal cual para TikTok. Mientras la API de TikTok no esté auditada, súbelo desde la app o pídeselo a Claude.

### Historias destacadas

Instagram no permite crear destacadas por API ni desde la web, así que se arman una vez desde la app: **Perfil → Nuevo (+) → elige historias → Siguiente → Editar portada**. En la carpeta `destacadas/` hay portadas listas:

| Destacada | Portada | Qué guardar |
|---|---|---|
| 🌊 Parte del día | `parte.png` | El parte más reciente. Cambia el que guardaste cada semana |
| 🎣 Tips | `tips.png` | Tips de pescador: espuma, señuelos por color de agua, canalones |
| 📍 Playas | `playas.png` | Una historia por playa o lugar que cubre Marea |
| 📲 Cómo usar | `como-usar.png` | Capturas de la app: elegir playa, ver el mejor momento, armar salida |

### ¿Y Higgsfield u otras IA de video?

El plan gratis de Higgsfield no incluye créditos, deja marca de agua y no permite uso comercial, y su API se paga por cada generación. Por eso el reel diario se genera localmente. Si más adelante quieres clips con IA (olas, caña, atardecer) para cuentas especiales, se puede agregar como paso opcional con una API de pago.

## Opción B: tu servidor

### Requisitos

- Un servidor Linux con Node.js 18 o superior. Sirve el mismo de marea.usiv.cl.
- Una carpeta del servidor web visible en `https://marea.usiv.cl/social/`, por ejemplo `/var/www/marea/social`. Instagram descarga la imagen desde ahí.

### Instalación (una sola vez)

```bash
# 1. Copiar la carpeta marea-social al servidor, por ejemplo a /opt/marea-social
cd /opt/marea-social
npm install
npx playwright install --with-deps chromium

# 2. Configuración
cp .env.example .env
chmod 600 .env
nano .env        # pegar IG_ACCESS_TOKEN y revisar PUBLIC_DIR / PUBLIC_URL

# 3. Carpeta pública para las imágenes
sudo mkdir -p /var/www/marea/social
sudo chown $USER /var/www/marea/social
```

### Cómo obtener el token (IG_ACCESS_TOKEN)

1. Entra a developers.facebook.com → **Marea USIV** → Casos de uso → **API de Instagram** → paso **2. Genera identificadores de acceso**.
2. En la fila **mareausiv** toca **Generar identificador**, inicia sesión y copia el token.
3. Pégalo en `.env`, en `IG_ACCESS_TOKEN=`. **No lo compartas con nadie ni lo pegues en chats.**

El ID de la cuenta (`IG_USER_ID=17841475187456968`) ya viene puesto. Revisa que coincida con el número que aparece bajo *mareausiv* en ese mismo paso.

### Probar antes de activar

```bash
npm run prueba
```

Genera `salida/parte-AAAA-MM-DD.jpg` y su texto **sin publicar nada**. Revisa la imagen.

Para la primera publicación real:

```bash
npm run publicar
```

### Activar la publicación diaria (cron)

```bash
crontab -e
```

y agrega estas líneas:

```cron
CRON_TZ=America/Santiago
# Parte de pesca todos los días a las 07:55 (respaldo de GitHub Actions; si ya se publicó, no repite)
55 7 * * *  cd /opt/marea-social && ESPERA_MAX_SEG=300 /usr/bin/node publicar-parte.mjs >> publicar.log 2>&1
# Renovar el token de Instagram cada lunes (dura 60 días; así nunca vence)
15 3 * * 1  cd /opt/marea-social && /usr/bin/node publicar-parte.mjs --renovar-token >> publicar.log 2>&1
```

Si tu cron no acepta `CRON_TZ`, ajusta la hora a la del servidor. Las 07:55 de Chile en verano son las 10:55 UTC.

## Revisar que funciona

```bash
tail -n 50 /opt/marea-social/publicar.log
```

- `Instagram publicado: 1789...`: todo bien.
- `Ya estaba publicado hoy en Instagram, lo salto`: la otra instalación ya publicó. Es lo esperado.
- `ERROR Instagram: ... (#190) ...`: el token expiró o es inválido. Genera uno nuevo y pégalo en `.env`.
- `ERROR Instagram: ... media download ...`: Instagram no pudo descargar la imagen. Revisa que `https://marea.usiv.cl/social/` sea pública.
- `No encontré "MEJOR MOMENTO"`: cambió el diseño de marea.usiv.cl y hay que ajustar `parsearParte()`.

## Opciones

| Comando | Qué hace |
|---|---|
| `npm run prueba` | Genera el reel, las imágenes y los textos en `./salida`, sin publicar |
| `npm run publicar` | Genera y publica el parte de hoy, con control de duplicados |
| `node publicar-parte.mjs --generar` | Solo genera los archivos del día |
| `node publicar-parte.mjs --publicar` | Solo publica lo ya generado |
| `node publicar-parte.mjs --forzar` | Publica aunque ya se haya publicado hoy |
| `npm run renovar-token` | Renueva el token de Instagram y lo guarda en `.env` |

En `.env`, `TIP_DAYS` define qué días sale el tip (0 = domingo … 6 = sábado).

## TikTok

La API de TikTok (Content Posting API) solo permite publicar en modo **privado** hasta que TikTok audite la app, lo que toma semanas. Por eso TikTok no está en el script. Opciones mientras tanto:

- Publicar en TikTok a mano o pedírselo a Claude, usando el mismo `reel-AAAA-MM-DD.mp4`.
- Solicitar la auditoría en developers.tiktok.com y, cuando la aprueben, agregar TikTok al script.
