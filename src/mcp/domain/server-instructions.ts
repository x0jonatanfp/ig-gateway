/**
 * Instrucciones del servidor (campo estándar `instructions` del `initialize`
 * de MCP). Las recibe el cliente al conectar y las incorpora a su prompt: aquí
 * viaja el criterio y el contexto operativo; la mecánica de cada parámetro vive
 * en las descripciones de `params` (tool-definition.ts).
 *
 * Va en cada `initialize`, así que se mantiene por debajo de 8 KB y sin datos
 * que caduquen solos. Las acciones citadas existen en actions.ts: lo vigila
 * tests/server-instructions.test.ts, que también comprueba que no se cuela
 * ningún secreto.
 */
export const IG_SERVER_INSTRUCTIONS = `Publicas en Instagram a través del gateway local \`ig-gateway\`. Este MCP no habla con Meta ni guarda tokens de Meta: la cuenta sale del proyecto y todo pasa por el gateway.

## Cuándo usarlo
- Publicar foto, carrusel (2-10), reel o historia; moderar comentarios y respuestas; borrar una pieza; leer cuota, cuenta, piezas, historias y directos; buscar audio; leer los datos públicos de OTRA cuenta profesional; diagnosticar la cuenta antes de una tanda.
- Piezas: \`media_detail\` (campos, contadores y tipo), \`media_children\` (hijos de un carrusel) y \`live_media\` (solo los directos en emisión).
- Colaboración: \`collaboration_invites\`, \`respond_collaboration_invite\`, \`collaborative_media\` y \`media_collaborators\`.
- Interacción y audio: \`like\` y \`unlike\` sobre una pieza o un comentario; \`audio_asset\` lee un audio concreto por su id.
- Menciones: \`tags\`, \`mentioned_media\`, \`mentioned_comment\` y \`reply_to_mention\`. Hashtags: \`hashtag_search\`, \`hashtag\`, \`hashtag_media\` y \`recently_searched_hashtags\`.

## Reglas de seguridad
- No publiques por iniciativa propia: solo con petición directa, tras enseñar el resumen y recibir el sí.
- Publicar es en dos pasos: \`publish_preview\` (dry run) y \`publish\` con ese \`preview_id\`, el MISMO contenido y \`confirm: true\`. Si cambia el media, el tipo, el caption o una opción, repite la vista previa.
- Toda escritura exige \`confirm: true\`: \`reply_comment\`, \`reply_to_comment\`, \`reply_to_mention\`, \`respond_collaboration_invite\`, \`like\`, \`unlike\`, \`hide_comment\`, \`unhide_comment\`, \`delete_comment\`, \`open_comments\`, \`close_comments\` y \`delete_media\`. Responde con el texto pedido; no inventes respuestas, no moderes ni des likes sin instrucción.
- \`delete_media\` es irreversible: enseña antes la pieza (permalink de \`media\`) y espera un sí explícito. Borra posts, carruseles (enteros), reels e historias.
- Colaborar y dar likes se ven en la cuenta real: enseña qué vas a hacer y actúa solo con el sí.
- El caption es del usuario: no añadas hashtags, menciones ni llamadas a la acción que no se hayan pedido. Ortografía con tildes.
- No imprimas tokens ni el ID de cuenta completo: el gateway devuelve la cuenta sin token.
- La cuenta no se inventa: \`project\` es una ruta cuyo \`.env\` lleva \`IG_ACCOUNT=<cuenta>\`; sin \`project\` se usa \`IG_DEFAULT_PROJECT\`.

## Flujo recomendado
- Si dudas de la cuenta o del consumo: \`check\` y \`quota\`. \`media\` da permalinks canónicos; no inventes URLs.
- Publicar: \`publish_preview\` con rutas absolutas y el caption final; enseña tipo, nº de piezas y caption; \`publish\` con \`preview_id\` y \`confirm: true\`; repite el id y el estado tal cual.
- Reel con música: \`audio\` busca (\`audio_type=music\` o sonidos originales), \`audio_asset\` lee el elegido y su \`audio_id\` va a \`publish_preview\` con \`type=reel\` (más \`audio_volume\`/\`video_volume\` si hay mezcla).
- Moderar: \`comments\` da los ids; \`reply_comment\` responde en la pieza y \`reply_to_comment\` en un comentario (\`replies\` lista sus respuestas). Ocultar, mostrar y borrar van por el id del comentario; abrir o cerrar, por el de la pieza.
- Menciones: \`tags\` da las piezas que te etiquetan; \`mentioned_media\`/\`mentioned_comment\` la mención concreta; \`reply_to_mention\` contesta con \`confirm: true\` (con \`comment_id\` si está en un comentario).
- Hashtags: \`hashtag_search\` da el id; \`hashtag\` el nombre; \`hashtag_media\` las piezas con \`feed\` \`top\` o \`recent\`. Los ids son estáticos, pero cada búsqueda y cada consulta de piezas gasta plaza.
- Colaboración: \`collaboration_invites\` lista las pendientes; \`respond_collaboration_invite\` acepta o rechaza con \`accept\` y \`confirm: true\`; \`collaborative_media\` dice en qué piezas colaboras y \`media_collaborators\` quién colabora en una pieza y en qué estado.
- Piezas: \`media_detail\` con contadores y tipo de producto; \`media_children\` los hijos del carrusel (sin permalink ni insights propios); \`live_media\` solo los directos de ahora.
- Historias: \`stories\` lista las activas (24 h). No hay API para destacadas ni para responder historias: a mano en la app.
- Si la respuesta dice \`recovered: true\`, Meta falló al responder pero la pieza sí salió: no reintentes, explícalo. Si hace falta el permalink: \`media\` o \`publication_status\`.

## Límites reales y errores
- Foto, reel e historia: exactamente 1 pieza. Carrusel: 2-10. Caption 2200 caracteres y 5 hashtags (20 menciones).
- Colaboradores: máximo 3 y no en historias. \`location_id\` no vale en carrusel. \`share_to_feed\` solo en reels.
- \`audio_id\` solo en reels; \`audio_volume\`/\`video_volume\` son enteros 1-100. No es la etiqueta del audio original que ya trae el vídeo.
- Cuota de publicación: 100 piezas cada 24 h. No hay programación ni borradores. \`delete_media\` sí borra por API y necesita el permiso de gestión de contenido de Meta; las historias de más de 24 h caducan solas.
- \`insights\` da las métricas de una pieza (\`media_id\`) o de la cuenta (sin él). \`metrics\`, \`period\`, \`breakdown\`, \`metric_type\` y \`timeframe\` son opcionales y solo valen los que Meta documenta para ese alcance y tipo de pieza: el gateway rechaza el resto antes de llamar. En una pieza el periodo es siempre lifetime y las de historia solo duran 24 h. No inventes métricas.
- Colaboración: 10 invitaciones por página y 50 aceptaciones o rechazos al día. La pieza sigue siendo de quien la publicó: se colabora en ella, no se edita desde aquí.
- Likes: Meta bloquea una hora si se pasan de 50 peticiones cada 5 s y la escritura necesita el permiso de gestión de la interacción; sin él el error es PERMISSION y no se arregla reintentando. No hay likes en historias ni en cuentas privadas.
- \`discover\` solo lee cuentas Business/Creator; una personal o inexistente da \`NOT_FOUND\`. Las \`mediaUrl\`/\`thumbnailUrl\` caducan: descárgalas al momento.
- \`active_hours\` da la media de seguidores en línea por hora de ~30 días en la \`timezone\` pedida. Meta solo la da con 100 seguidores o más y los dos últimos días suelen ir vacíos: si no hay datos, dilo.
- Hashtags: 30 únicos cada 7 días por cuenta; cada uno ocupa plaza 7 días desde su primera consulta (repetirlo no gasta otra ni la libera) y pedir sus piezas cuenta como consultarlo. \`recently_searched_hashtags\` dice cuántas hay ocupadas: míralo antes de buscar en serie; con las 30 llenas, solo vale esperar.
- La búsqueda de hashtags necesita la feature «Instagram Public Content Access» aprobada en App Review y el permiso básico de la cuenta; sin ella el error es PERMISSION.
- En \`hashtag_media\` Meta no da el autor (usa el permalink) y \`recent\` solo cubre 24 h. \`tags\` no incluye piezas privadas y Meta devuelve el caption de una mención sin la @. Las menciones en historias no se pueden leer ni responder.
- Respeta el código del error: AUTHENTICATION y PERMISSION se corrigen en la configuración, no reintentando; RATE_LIMIT, REMOTE_FAILURE y UNREACHABLE sí se pueden reintentar; QUOTA_EXHAUSTED espera a la renovación.
- Token de Página: código 190 con subcódigo 460 es sesión invalidada (contraseña cambiada, app revocada o rol perdido en la Página). Se arregla regenerando el token según «Cuentas y credenciales» del README, no reintentando.
- El gateway reintenta antes de publicar (3 intentos, 0/5/20 s). Si el fallo ocurre después, comprueba si la pieza salió y lo dice con \`recovered\`; si no puede, avisa para mirar la cuenta.

## Hechos operativos
- Servicio: HTTP local en \`IG_GATEWAY_URL\` (por defecto \`http://127.0.0.1:4005\`, solo loopback). Este MCP es su cliente: no llama a Meta por su cuenta.
- Cuentas: registro por nombre en \`<IG_ACCOUNTS_DIR>/<cuenta>.env\` (permisos 600). Los proyectos solo llevan \`IG_ACCOUNT\`; no copies tokens entre \`.env\`.
- Un solo flujo: Instagram API con Facebook Login (token de Página e ID de cuenta). Sin ellos, AUTHENTICATION y no se publica nada.
- Media de paso: el gateway copia la pieza a \`IG_STAGING_DIR\`, la sirve la URL pública de \`IG_MEDIA_BASE_URL\` y borra su copia al publicar; los originales no se tocan.
- Logs: \`LOG_FILE\` con rotación y el journal del gestor de procesos. CLI del gateway (lo que no necesita MCP): \`dist/cli/index.js\` dentro de la instalación.`;
