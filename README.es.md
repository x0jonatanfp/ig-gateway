# ig-gateway

[English](README.md) · **Español**

Servicio aislado que centraliza el acceso a la Instagram Graph API para otros
proyectos locales. Guarda los tokens de Página, respeta la cuota de publicación y
los límites de peticiones, prepara las copias de media que Instagram tiene que
descargar y registra cada publicación. Quien lo llama no ve ningún token: solo
dice qué cuenta usa.

Tres puntos de entrada comparten los mismos casos de uso: una API HTTP, un CLI y
un servidor MCP para agentes.

## Qué hace

- Publica foto, carrusel (2–10), reel e historia.
- Lee la cuenta, la cuota de publicación, la lista de piezas y los insights de
  una pieza, de la cuenta, o de un conjunto concreto de métricas documentadas
  con su periodo y su desglose.
- Lee una pieza en detalle (`mediaProductType`, `likeCount`, `commentsCount`,
  totales), los hijos de un carrusel y los directos en emisión.
- Dice a qué horas están en línea los seguidores de la cuenta: media por hora de
  los últimos 30 días, en la zona horaria que pidas.
- Busca en la biblioteca de audio de Instagram (música de Meta o sonidos
  originales), lee un audio por su id y adjunta una pista al publicar un reel.
- Colabora: lista las invitaciones pendientes, las acepta o rechaza, lista las
  piezas en las que la cuenta es colaboradora y los colaboradores de una pieza.
- Da y quita likes a una pieza o a un comentario (necesita el permiso de
  interacción de Meta).
- Lista, responde, oculta, vuelve a mostrar y borra comentarios; abre o cierra
  los de una pieza.
- Lista las historias activas (24 h) y las respuestas de un comentario, y
  responde a ese comentario.
- Lista las piezas de otras cuentas que etiquetan a esta, lee la pieza o el
  comentario donde la mencionan y comenta esa mención.
- Busca hashtags y lee sus piezas públicas (las más populares o las de las
  últimas 24 h), dentro del tope de Meta de 30 hashtags únicos cada 7 días.
- Borra por API una pieza publicada: post, carrusel, reel o historia. Es
  irreversible y no se reintenta.
- Lee los datos públicos (perfil, contadores y hasta 100 piezas) de **otra**
  cuenta Business/Creator mediante Business Discovery.
- Usa un flujo de publicación en dos pasos (vista previa y confirmación) para que
  nada se publique por accidente.

## Arquitectura

Hexagonal, con las dependencias hacia dentro:

| Directorio | Contenido |
| --- | --- |
| `src/domain/` | Entidades, errores y puertos (`Account`, `MediaItem`, `Publication`, `PublicationError`, `ports.ts`). Lógica pura: sin E/S, sin config, sin logger. |
| `src/application/` | Casos de uso que solo hablan con esos puertos: `PublishMedia`, `PublishStory`, `CheckAccount`, `GetQuota`, `ListMedia`, `GetInsights`, `GetActiveHours`, `DiscoverAccount`, `ModerateComment`, `DeleteMedia`, `ListStories`, `ListReplies`, `ReplyToComment`, `SweepStaging`. |
| `src/infrastructure/` | Adaptadores, la única capa que toca red, disco o Meta: `GraphClient` (operaciones de la Graph API), `GraphTransport` (HTTP, freno de llamadas y traducción de errores), `DiskMediaStaging` (copias preparadas), `EnvAccountResolver` (registro de cuentas), `JsonlPublicationLog` (registro de publicaciones), `Logger`. |
| `src/http/`, `src/cli/`, `src/mcp/` | Tres adaptadores de entrada. Cada uno es un composition root que conecta la infraestructura con los casos de uso. |

El servidor MCP repite la misma separación (`src/mcp/domain`, `application`,
`infrastructure`) y **no** llama a los casos de uso a propósito: es un cliente
HTTP del servicio en marcha, así la cuota, el freno de llamadas y el registro de
publicaciones siguen en un solo sitio.

## Acciones del MCP

El servidor expone una única tool, `instagram`, con `action` más `params`:

| Acción | Tipo | Qué hace |
| --- | --- | --- |
| `check` | lectura | Resuelve la cuenta del proyecto e informa de contadores y llamadas a Meta. |
| `quota` | lectura | Cuota de publicación usada, total y restante. |
| `media` | lectura | Últimas piezas con sus permalinks canónicos. |
| `media_detail` | lectura | Una pieza: tipo, tipo de producto, contadores, totales y caption. |
| `media_children` | lectura | Hijos de un carrusel, en el orden de Meta. |
| `live_media` | lectura | Directos en emisión ahora mismo (sin histórico). |
| `media_collaborators` | lectura | Quién colabora en una pieza y en qué estado está su invitación. |
| `collaboration_invites` | lectura | Invitaciones de colaboración pendientes. |
| `collaborative_media` | lectura | Piezas en las que esta cuenta es colaboradora. |
| `audio` | lectura | Biblioteca de audio de Instagram: música de Meta o sonidos originales, con los ids para adjuntar a un reel. |
| `audio_asset` | lectura | Metadatos de un audio por su id. |
| `insights` | lectura | Métricas de una pieza (`media_id`) o de la cuenta (sin `media_id`); opcionales `metrics`, `period`, `breakdown`, `metric_type` y `timeframe`. |
| `active_hours` | lectura | Media de seguidores en línea por hora (últimos 30 días) en la `timezone` pedida. |
| `comments` | lectura | Comentarios de una pieza. |
| `replies` | lectura | Respuestas de un comentario. |
| `stories` | lectura | Historias activas (Meta solo las guarda 24 h). |
| `tags` | lectura | Piezas de otras cuentas que etiquetan a esta. |
| `mentioned_media` | lectura | Pieza donde mencionan a la cuenta. |
| `mentioned_comment` | lectura | Comentario donde mencionan a la cuenta. |
| `hashtag_search` | lectura | Nombre → id de hashtag; gasta una de las 30 plazas de la ventana de 7 días. |
| `hashtag` | lectura | Nombre de un id de hashtag. |
| `hashtag_media` | lectura | Piezas públicas de un hashtag (`feed=top` o `feed=recent`). |
| `recently_searched_hashtags` | lectura | Hashtags que ocupan la ventana de 7 días ahora mismo. |
| `discover` | lectura | Datos públicos de otra cuenta Business/Creator. |
| `publication_status` | lectura | Estado de una publicación por su id del gateway. |
| `publish_preview` | escritura | Dry run: valida el media y devuelve un `preview_id`. |
| `publish` | escritura | Publica una vista previa creada en el mismo proceso. |
| `reply_comment` | escritura | Comenta en una pieza. |
| `reply_to_comment` | escritura | Responde a un comentario concreto (`/replies`). |
| `reply_to_mention` | escritura | Comenta una mención, en la pieza o en el comentario (`/mentions`). |
| `respond_collaboration_invite` | escritura | Acepta (`accept: true`) o rechaza una invitación de colaboración. |
| `like` | escritura | Da un like a una pieza o a un comentario. |
| `unlike` | escritura | Quita el like de una pieza o de un comentario. |
| `hide_comment` | escritura | Oculta un comentario. |
| `unhide_comment` | escritura | Vuelve a mostrar un comentario oculto. |
| `delete_comment` | escritura | Borra un comentario. Irreversible. |
| `open_comments` | escritura | Vuelve a permitir comentarios en una pieza. |
| `close_comments` | escritura | Cierra los comentarios de una pieza. |
| `delete_media` | escritura | Borra un post, carrusel, reel o historia. Irreversible. |

Ninguna acción de escritura se ejecuta sin `confirm: true` explícito, y
`delete_media` no adivina: necesita el `media_id` que devuelve `media`. Además, `publish` exige el `preview_id` que devolvió
`publish_preview` **en el mismo proceso** y contenido idéntico (tipo, media,
caption y opciones se resumen con SHA-256; cualquier cambio anula la vista
previa).

## Puesta en marcha desde cero

### 1. Crear una app de Meta

Crea una app en [Meta for Developers](https://developers.facebook.com/) y añade
el producto **Instagram API with Facebook Login**. Business Discovery,
publicación, comentarios e insights van todos por `graph.facebook.com` con un
**token de Página** de Facebook; el flujo antiguo de Instagram Login no está
soportado.

### 2. Cuenta de Instagram y Página

Hace falta una cuenta de Instagram **profesional** (Business o Creator) vinculada
a una Página de Facebook que administres. La cuenta se consulta por su ID: con un
token de Página, `/me` es la Página, no la cuenta de Instagram.

### 3. Permisos

`instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`,
`instagram_manage_insights`, `instagram_manage_contents`, `pages_show_list` y
`pages_read_engagement`. `instagram_manage_contents` es el que permite borrar
una pieza publicada; sin él Meta contesta `PERMISSION` y no se borra nada. Las
etiquetas, la pieza mencionada y el comentario mencionado necesitan
`instagram_basic`, `instagram_manage_comments` y `pages_read_engagement`;
comentar una mención que vive en un comentario necesita además `pages_show_list`.
La búsqueda de hashtags es otra cosa: exige la feature **Instagram Public Content
Access** aprobada en App Review sobre `instagram_basic`, y sin ella Meta contesta
`PERMISSION`. Leer
mensajes exigiría además `instagram_manage_messages` (y activar el acceso a
mensajes en los ajustes de la cuenta de Instagram).

El token de Página no caduca por tiempo (`debug_token`: tipo `PAGE`,
`expires_at` 0), pero se invalida si cambia la contraseña de Facebook, se revoca
la app o se pierde el rol en la Página (error 190). El token de **usuario** que
hay detrás sí caduca: el acceso de la app a los datos
(`data_access_expires_at`) se agota en algún momento y entonces hay que repetir
el ciclo completo.

### 4. Sacar el token de Página

Con un token de usuario largo que lleve los permisos de arriba:

```
GET /<page-id>?fields=access_token,instagram_business_account{id,username}
```

Los IDs de Página salen de `granular_scopes` (`pages_show_list`) cuando
`me/accounts` vuelve vacío. Después comprueba cada token de Página con
`debug_token` (tipo `PAGE`, `expires_at` 0).

### 5. Crear el fichero del registro de cuentas

Cada cuenta se define **una vez**, en `<IG_ACCOUNTS_DIR>/<nombre>.env` (modo 600,
nunca en git; el directorio por defecto es `./data/accounts`):

```
IG_FB_PAGE_TOKEN=…
IG_FB_ACCOUNT_ID=…        # el ID de la cuenta de Instagram, no el de la Página
IG_USERNAME=example_studio
```

Claves opcionales: `IG_CAPABILITY_ALT_TEXT`, `IG_CAPABILITY_USER_TAGS`,
`IG_CAPABILITY_COLLABORATORS`, `IG_CAPABILITY_LOCATION` (`0` desactiva esa
función para la cuenta).

### 6. Apuntar un proyecto a la cuenta

Los proyectos no copian ningún token; solo dicen qué cuenta usan en su propio
`.env`:

```
IG_ACCOUNT=example_studio
```

`--account <nombre>` en el CLI manda sobre `IG_ACCOUNT` y no necesita proyecto.
Las claves del registro mandan sobre las del proyecto; un proyecto sin
`IG_ACCOUNT` sigue funcionando con sus propios `IG_FB_PAGE_TOKEN` y
`IG_FB_ACCOUNT_ID`. Si la cuenta no está en el registro, el error es
`AUTHENTICATION` y no se publica nada.

### 7. Servir el media por HTTPS público

Instagram solo descarga la copia preparada desde una URL HTTPS pública, así que
`IG_MEDIA_BASE_URL` tiene que apuntar a una ruta servida por tu servidor web. El
snippet de [`deploy/nginx/ig-media.conf`](deploy/nginx/ig-media.conf) habilita
solo GET/HEAD sobre ese directorio; ajusta el `alias` a tu ruta de instalación:

```nginx
location ^~ /ig-media/ {
    alias /opt/ig-gateway/data/media/;
    limit_except GET HEAD { deny all; }
    autoindex off;
    try_files $uri =404;
}
```

```
IG_MEDIA_BASE_URL=https://your-domain.example/ig-media
```

### 8. Arrancar el servicio

```bash
pnpm install
cp .env.example .env      # rellena IG_GATEWAY_TOKEN, IG_MEDIA_BASE_URL, …
chmod 600 .env
pnpm build
node dist/http/server.js
```

El servidor HTTP escucha solo en loopback. `GET /health` no pide autenticación;
el resto de rutas exigen la cabecera `x-ig-gateway-token`.

### 9. Registrar el servidor MCP

Cualquier cliente MCP stdio puede lanzarlo (el build sale en
`dist/mcp/ig-mcp.mjs`):

```json
{
  "mcpServers": {
    "ig-gateway": {
      "command": "node",
      "args": ["/opt/ig-gateway/dist/mcp/ig-mcp.mjs"],
      "env": {
        "IG_GATEWAY_URL": "http://127.0.0.1:4005",
        "IG_GATEWAY_TOKEN": "<token-del-servicio>",
        "IG_DEFAULT_PROJECT": "/ruta/al/proyecto"
      }
    }
  }
}
```

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto HTTP, solo loopback. Por defecto `4005`. |
| `IG_GRAPH_VERSION` | Versión de la Graph API. Por defecto `v27.0`. |
| `IG_MEDIA_BASE_URL` | URL pública desde la que Instagram descarga. Obligatoria para publicar. |
| `IG_GATEWAY_TOKEN` | Token esperado en `x-ig-gateway-token`. |
| `IG_ACCOUNTS_DIR` | Directorio del registro de cuentas. Por defecto `./data/accounts`. |
| `IG_STAGING_DIR` | Copias de media preparadas. Por defecto `./data/media`. |
| `IG_STAGING_TTL_HOURS` | Antigüedad tras la que `sweep` borra copias huérfanas. Por defecto `24`. |
| `IG_PUBLICATION_LOG` | Registro de publicaciones (JSONL). Por defecto `./data/logs/publications.jsonl`. |
| `IG_CALLS_LOG` | Contador compartido de llamadas; vacío lo deja solo en el proceso. |
| `IG_QUOTA_TTL_MS` | Caché de la cuota. Por defecto `300000` (5 min). |
| `IG_MAX_CALLS_PER_MINUTE` | Freno suave de llamadas a Meta. Por defecto `30`. |
| `IG_DRY_RUN` | `1` recorre el flujo sin llamar a `media_publish`. |
| `IG_GATEWAY_ENV` | Solo CLI: fichero de entorno que cargar en vez de `<install>/.env`. |
| `LOG_FILE` | Fichero de log de la aplicación. Por defecto `/var/log/ig-gateway.log`. |
| `LOG_LEVEL` | Nivel de log. Por defecto `info`. |
| `IG_GATEWAY_URL` | Solo MCP: base del gateway. Por defecto `http://127.0.0.1:4005`. |
| `IG_GATEWAY_TOKEN` | Solo MCP: el mismo token del servicio. |
| `IG_DEFAULT_PROJECT` | Solo MCP: proyecto usado cuando la tool no recibe ninguno. |

El CLI lee `<install>/.env` (dos niveles por encima de `dist/cli/index.js`), así
que funciona desde cualquier directorio.

## Límites reales de la API de Meta

- Foto, reel e historia llevan exactamente una pieza; el carrusel, de 2 a 10.
  Caption de hasta 2200 caracteres y 5 hashtags (20 menciones).
- `alt_text`, `user_tags`, `collaborators` (máximo 3, no en historias),
  `cover_url`, `thumb_offset`, `audio_name` y `share_to_feed` (solo reels) se
  admiten según lo que permita cada tipo; `location_id` no vale en carrusel.
- Los reels admiten una pista de la biblioteca de audio: `audio_id` y, si hace
  falta, `audio_volume` y `video_volume` (enteros 1–100) llegan a Meta como
  `audio_configuration` al crear el contenedor. `audio_name` es otra cosa: la
  etiqueta del audio original del propio vídeo.
- **No hay programación** (`published=false` con `scheduled_publish_time`
  devuelve HTTP 500, código 1) ni borradores: la programación es del cron o la
  cola de cada proyecto. Borrar **sí** se puede con `DELETE /<ig-media-id>` y
  exige `instagram_manage_contents`; un carrusel se borra entero por el id del
  contenedor, no por el de un hijo, y no se puede deshacer. Las historias duran
  24 h y la API no permite añadirlas a destacadas: eso se hace a mano en la app.
- `is_paid_partnership` y `branded_content_sponsor_ids` devuelven 400
  (subcódigo 2207109).
- Menciones y etiquetas: `GET /<ig-user-id>/tags` devuelve las piezas de otras
  cuentas que etiquetan a esta (las privadas no salen nunca) y solo trae el
  cursor `after`, sin `paging.next`. `mentioned_media` y `mentioned_comment`
  expanden el nodo de la cuenta con `fields`, y Meta quita la `@` del caption.
  `POST /<ig-user-id>/mentions` lleva `media_id`, `message` y, si la mención está
  en un comentario, `comment_id`. Las historias no se pueden leer ni responder
  por API, y una pieza en la que solo te han etiquetado se comenta por
  `/mentions`, no por el borde de comentarios.
- Hashtags: `GET /ig_hashtag_search` necesita **Instagram Public Content Access**
  e `instagram_basic`, y Meta lo limita a **30 hashtags únicos cada 7 días** por
  cuenta: cada hashtag ocupa una plaza 7 días desde su primera consulta, y
  volver a consultarlo no gasta otra ni la libera. Pedir `top_media` o
  `recent_media` cuenta como consultarlo, así que uno al que solo llegas por id
  también ocupa su plaza; `recently_searched_hashtags` es la forma de ver qué
  está ocupado. Los ids son estáticos y globales; `recent_media` solo cubre
  24 h, como mucho 50 piezas por página, y el listado no trae autor (el
  `permalink` sí). Las piezas encontradas así no se pueden comentar por API, y
  un hashtag sensible contesta con un error genérico en vez de con un
  resultado.
- Cuota de publicación: 100 piezas cada 24 h por cuenta.

## Consumo de la API y resiliencia

Instagram tiene dos límites distintos: la **cuota de publicación** y el **límite
de peticiones de la app** (código 4, «Application request limit reached»), que es
el que se dispara con ráfagas. El gateway está afinado para gastar lo mínimo:

- **Sondeo adaptativo**: tras crear el contenedor se pregunta con espera
  creciente (2 s → 15 s). Perfiles distintos para imagen (tope 45 s) y vídeo
  (tope 6 min). Una foto normal se publica con una sola comprobación.
- **Fallos del contenedor con motivo**: el contenedor se sondea con
  `status_code,status`. Si acaba en `ERROR` o `EXPIRED`, el mensaje lleva el
  subcódigo de Meta (`… failed with ERROR (subcode 2207026: unsupported video
  format; upload an MOV or MP4)`) y con él el cuerpo HTTP, el `result.json` de
  quien llama, el CLI y el MCP. Un subcódigo desconocido se muestra tal cual;
  sin `status`, el mensaje dice `Meta no dio detalle`. Solo tienen texto los
  subcódigos que Meta documenta: no publica ninguno propio para duración, edit
  list, códec, tamaño o audio, así que el gateway no se inventa esas causas.
  Todo fallo de publicación queda además en `publications.jsonl` como evento
  `publish_failed` con `code`, `subcode`, `retryable` y `message`.
- **Cuota cacheada** 5 minutos por cuenta (`IG_QUOTA_TTL_MS`); se pregunta
  siempre si queda menos del 20 % de margen, y tras publicar sube sola.
- **Reintentos con espera** (0 s, 5 s, 20 s) y solo para fallos anteriores a
  `media_publish`. Después de publicar no se reintenta nunca.
- **Verificación del resultado desconocido**: si `media_publish` falla, se
  comprueba en la cuenta si la pieza salió. Si salió, se devuelve como publicada
  (`recovered: true`); si se confirma que no salió, el error es reintentable; si
  no se puede comprobar, se informa y no se reintenta.
- **Freno suave**: como mucho `IG_MAX_CALLS_PER_MINUTE` llamadas por minuto (30
  por defecto). Si se alcanza, espera; nunca falla por esto.
- **Contador visible**: `check` y `/health` informan de las llamadas hechas en la
  última hora y en el último minuto.

## Logs

El servicio escribe líneas JSON con winston a stderr (lo recoge el journal) y a
`LOG_FILE` (`/var/log/ig-gateway.log` por defecto, con rotación de logrotate).
`LOG_LEVEL` filtra los dos destinos, que reciben exactamente las mismas líneas.

Cada publicación comparte un `correlationId` (`publish-<uuid>`) desde antes del
staging, y todas sus líneas lo llevan: las del caso de uso y las del cliente de
la Graph API. Para reconstruir una publicación:

```bash
journalctl -u ig-gateway | grep 'publish-3f2c…'
grep '"correlationId":"publish-3f2c…"' /var/log/ig-gateway.log
```

| Evento | Nivel | Campos |
| --- | --- | --- |
| `publish start` | info | `correlationId`, `account`, `type`, `pieces`, `dryRun` y, en reels, `audioId`/`audioVolume`/`videoVolume` |
| `media staged` | info | `correlationId`, `pieces`, `durationMs` |
| `media container created` | info | `correlationId`, `mediaId`, `containerId`, `attempt` |
| `container status` | debug | `correlationId`, `containerId`, `statusCode`, `status` (el subcódigo de Meta cuando lo hay), `poll` |
| `container ready` | info | `correlationId`, `containerId`, `polls`, `durationMs` |
| `media_publish sent` | info | `correlationId`, `containerId` |
| `media_publish accepted` | info | `correlationId`, `containerId`, `remoteId` |
| `publish dry run` | info | `correlationId`, `type`, `pieces` |
| `publish retry` | warn | `correlationId`, `attempt`, `maxAttempts`, `nextDelayMs`, `code`, `subcode`, `message` |
| `publish done` | info | `correlationId`, `account`, `publicationId`, `status`, `remoteId`, `recovered`, `durationMs` |
| `publish failed` | error | `correlationId`, `phase` (`resolve`, `validate`, `quota`, `staging`, `publish`, `record`), `code`, `subcode`, `retryable`, `message`, `durationMs` |
| `request` / `request failed` | info / error | `method`, `route` (sin query), `status`, `durationMs`; los fallos añaden `code`, `subcode`, `retryable`, `message` |

Cada petición HTTP deja exactamente una línea al terminar, salvo `/health`, que
se consulta en bucle. Un fallo se escribe una sola vez, en el manejador de
errores, con el motivo. Cada sondeo del contenedor va en `debug` a propósito: un
reel puede preguntarse decenas de veces y el resumen `container ready` ya dice
cuántos sondeos fueron y cuánto tardó; para seguir un contenedor lento, arranca
con `LOG_LEVEL=debug`.

Nunca se registran, por diseño y por una función de redacción central: tokens ni
credenciales, cabeceras, URLs firmadas (se quita la query), el texto del pie, el
cuerpo de las peticiones, rutas de ficheros de la máquina ni el id numérico de
la cuenta (la cuenta se identifica por su nombre de registro).
`publications.jsonl` es el libro de publicaciones y mantiene su formato: un
registro por publicación y los eventos `publish_failed` y `publish_retry`.

## Desarrollo

```bash
pnpm install
pnpm test
pnpm test:coverage
pnpm typecheck
pnpm build
```

Para probar la publicación sin llamar a `media_publish`:

```bash
IG_DRY_RUN=1 pnpm exec ig-gateway publish --project /ruta/proyecto --media imagen.jpg --caption "Prueba" --dry-run --json
```

Leer otra cuenta:

```bash
node dist/cli/index.js discover --account example_studio --username example_brand --limit 8 --json
```

Solo lectura: devuelve el perfil, los contadores y hasta 100 piezas (25 por
página). Las `mediaUrl`/`thumbnailUrl` de Meta caducan, así que quien las use
debe descargar las imágenes; las piezas `VIDEO` traen `thumbnailUrl` y no
`mediaUrl`. Un objetivo personal o inexistente da `NOT_FOUND`. Lo mismo está
disponible por HTTP: `GET /v1/discovery/:username?project=…&limit=…` y las
métricas de una pieza con `GET /v1/media/:id/insights?project=…` (sus valores
por defecto no cambian).

Los insights aceptan una consulta opcional en los dos alcances: `metrics`
(separadas por comas), `period`, `breakdown`, `metric_type` y `timeframe`. El
gateway las valida contra la tabla que documenta Meta para ese alcance y ese
`mediaProductType` antes de llamar: una pieza solo admite `lifetime`, y un
desglose de la cuenta exige `metric_type=total_value`. Una pieza con `metrics`
cuesta una llamada extra para saber su tipo; el camino por defecto no la paga.

```bash
node dist/cli/index.js insights --project /ruta/al/proyecto --media 1789 \
  --metrics reach,saved --period lifetime --json
node dist/cli/index.js insights --project /ruta/al/proyecto \
  --metrics follower_demographics --period lifetime --breakdown age \
  --metric-type total_value --timeframe this_month --json
```

Por HTTP el alcance de la cuenta es `GET /v1/account/insights?project=…` con los
mismos nombres de la query (`metric_type` con guion bajo).

Horas activas de los seguidores (métrica `online_followers` de Meta):

```bash
node dist/cli/index.js active-hours --project /ruta/al/proyecto --timezone Europe/Madrid --json
```

Audio para un reel (solo lectura):

```bash
node dist/cli/index.js audio --project /ruta/al/proyecto --type music --query "example" --limit 10 --json
```

Por HTTP: `GET /v1/audio?project=…&audio_type=music&search_query=…&limit=…`.
`audio_type` es `music` (la colección de Meta, por defecto) u `original_sound`
(audios tomados de reels existentes); sin `search_query` Meta devuelve lo que
está de moda. Cada resultado trae el `audioId`, el título, el artista o la
cuenta, la duración y un enlace de previsualización. Pasa ese `audioId` (con
`audioVolume` y `videoVolume` si la mezcla lo necesita) al publicar un reel. Un
audio concreto por id: `node dist/cli/index.js audio --project … --id
403060247990261` o `GET /v1/audio/:id?project=…`; es solo lectura y no adjunta
nada.

Colaboración, likes y detalle de pieza:

```bash
node dist/cli/index.js collaboration --project /ruta/al/proyecto --invites --json
node dist/cli/index.js collaboration --project /ruta/al/proyecto --accept 1789 --json
node dist/cli/index.js collaboration --project /ruta/al/proyecto --media --json
node dist/cli/index.js collaboration --project /ruta/al/proyecto --collaborators 1789 --json
node dist/cli/index.js like --project /ruta/al/proyecto --media 1789 --json
node dist/cli/index.js like --project /ruta/al/proyecto --comment 1790 --unlike --json
node dist/cli/index.js media --project /ruta/al/proyecto --id 1789 --json
node dist/cli/index.js media --project /ruta/al/proyecto --id 1789 --children --json
node dist/cli/index.js live-media --project /ruta/al/proyecto --json
```

Lo mismo por HTTP: `GET`/`POST /v1/collaboration/invites` (el `POST` lleva
`mediaId` y `accept`), `GET /v1/collaboration/media`, `GET /v1/media/:id`,
`GET /v1/media/:id/children`, `GET /v1/media/:id/collaborators`,
`GET /v1/live-media` y `POST`/`DELETE /v1/likes` (`mediaId` o `commentId`,
nunca los dos). Dar like necesita `instagram_manage_engagement`; sin él Meta
responde `PERMISSION` y el gateway no reintenta. Meta limita los likes a 50
peticiones cada 5 s (bloqueo de una hora) y las respuestas de colaboración a 50
al día. Un carrusel se borra entero por el id del contenedor, nunca por un hijo,
y los hijos no tienen permalink ni insights propios.

Borrar una pieza (irreversible), listar historias y manejar las respuestas de un
comentario:

```bash
node dist/cli/index.js delete-media --project /ruta/al/proyecto --media 1797 --json
node dist/cli/index.js stories --project /ruta/al/proyecto --limit 10 --json
node dist/cli/index.js replies --project /ruta/al/proyecto --comment 1789 --json
node dist/cli/index.js replies --project /ruta/al/proyecto --comment 1789 --text "Gracias" --json
```

Lo mismo por HTTP: `DELETE /v1/media/:id?project=…`,
`GET /v1/stories?project=…&limit=…` y
`GET`/`POST /v1/comments/:id/replies?project=…` (el `POST` lleva `text` en el
cuerpo). Cada borrado queda en `publications.jsonl` como evento `media_deleted`.
En historias de vídeo con audio con derechos, Meta omite `mediaUrl` y solo
devuelve `thumbnailUrl`.

Etiquetas, menciones y hashtags:

```bash
node dist/cli/index.js tags --project /ruta/al/proyecto --limit 10 --json
node dist/cli/index.js mentions --project /ruta/al/proyecto --media 1789 --json
node dist/cli/index.js mentions --project /ruta/al/proyecto --comment 1790 --json
node dist/cli/index.js mentions --project /ruta/al/proyecto --media 1789 --text "Gracias" --json
node dist/cli/index.js hashtag --project /ruta/al/proyecto --search ceramica --json
node dist/cli/index.js hashtag --project /ruta/al/proyecto --id 17843700963052449 --feed recent --limit 20 --json
node dist/cli/index.js hashtag --project /ruta/al/proyecto --recently-searched --json
```

Lo mismo por HTTP: `GET /v1/tags?project=…&limit=…`,
`GET /v1/mentions/media/:id`, `GET /v1/mentions/comment/:id`,
`POST /v1/mentions` (`mediaId`, `text` y un `commentId` opcional en el cuerpo),
`GET /v1/hashtags/search?q=…`, `GET /v1/hashtags/:id`,
`GET /v1/hashtags/:id/media?feed=top|recent&limit=…` y
`GET /v1/hashtags/recently-searched`. La `#` en `q` se acepta y se quita. Leer y
comentar menciones necesita `instagram_manage_comments`; cuando Meta rechaza una
búsqueda de hashtag y la cuenta ya tiene 30 hashtags en la ventana, el gateway
contesta `RATE_LIMIT` con `retryable: false` y dice cuántas plazas hay ocupadas,
porque esperar es lo único que lo arregla.

Por HTTP: `GET /v1/account/active-hours?project=…&timezone=…` (UTC si no se
pasa `timezone`; una zona que no existe da `INVALID_REQUEST`). Devuelve la media
de cada hora de 0 a 23, las tres horas punta y cuántos días entran. Meta da cada
día en horas del Pacífico; el gateway las pasa a la zona pedida a partir del
final real de cada día, así que los cambios de hora no descuadran nada. Solo
hay datos en cuentas con 100 seguidores o más, y los dos últimos días suelen
llegar vacíos porque Meta aún no los ha calculado.

No se deben guardar tokens reales en el repositorio: el resolutor lee el `.env`
del proyecto llamador mediante `--env-file`, `.env` o cualquier `.env.*` que
contenga los nombres soportados.

## Despliegue de ejemplo

Compila, copia `dist/` y las dependencias de producción a su lado, y ejecuta
`dist/http/server.js` como servicio. [`deploy/ig-gateway.service.example`](deploy/ig-gateway.service.example)
es una unidad de systemd con los secretos en un `EnvironmentFile` fuera del
repositorio; [`Makefile`](Makefile) automatiza los mismos pasos: `make deploy`
instala en `DEST` y `make deploy DEST=/ruta` elige otro prefijo, que un
`local.mk` ignorado por git (`DEST := …`) conserva para la siguiente ejecución.

El directorio de media tiene que ser legible por el servidor web que sirve
`IG_MEDIA_BASE_URL`, e `IG_STAGING_DIR` tiene que coincidir con el `alias` de
nginx.

## Licencia

MIT — ver [LICENSE](LICENSE).
