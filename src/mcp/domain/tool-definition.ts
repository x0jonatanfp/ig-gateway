import { VALID_ACTIONS } from "./actions.js";
import { PUBLICATION_TYPES } from "./media-rules.js";

// Definición de la tool `instagram` (una sola tool con `action` + `params`).
// La descripción lleva una línea por acción; el detalle de
// cada parámetro vive en las descripciones anidadas de `params.properties`,
// que no se recortan. Los parámetros válidos por acción se fijan en
// actions.ts y un test comprueba que esquema y tabla nombran los mismos.

export const INSTAGRAM_TOOL_NAME = "instagram";

export const INSTAGRAM_TOOL_ANNOTATIONS = {
  // MCP anota por tool y aquí conviven lecturas y escrituras: se publica el
  // peor caso para que el cliente aplique su guardia de escrituras.
  readOnlyHint: false,
} as const;

export const INSTAGRAM_TOOL_DEFINITION = {
  name: INSTAGRAM_TOOL_NAME,
  description:
    "Instagram through the local ig-gateway (never talks to Meta). Answers in Spanish. " +
    "Read: check(project?) resolves the account + Meta calls; quota(project?); media(project?,limit?); " +
    "media_detail(media_id); media_children(media_id); live_media(project?,limit?) only lives on air now; media_collaborators(media_id); " +
    "insights(media_id?,metrics?,period?,breakdown?,metric_type?,timeframe?) a piece (media_id) or the account (no media_id); active_hours(project?,timezone?) average followers online per hour (last ~30 days); comments(media_id); replies(comment_id); stories(project?,limit?) active stories (24 h only); discover(username,project?,limit?) public data of another Business/Creator account; " +
    "collaboration_invites(project?,limit?) pending invites to collaborate; collaborative_media(project?,limit?) pieces where this account is a collaborator; " +
    "tags(project?,limit?) posts by other accounts that tagged this one; mentioned_media(media_id); mentioned_comment(comment_id); " +
    "hashtag_search(query); hashtag(hashtag_id); hashtag_media(hashtag_id,feed?:top|recent,limit?); recently_searched_hashtags(project?,limit?) hashtags occupying the 30 slots of the 7-day window; " +
    "audio(project?,audio_type?,search_query?,limit?) Instagram audio library (music or original sounds) to attach to a reel; audio_asset(audio_id) metadata of one audio asset; " +
    "publication_status(id). " +
    "Write: publish_preview(media,type?,caption?,alt_text?,user_tags?,collaborators?,location_id?,share_to_feed?,cover_url?,audio_id?,audio_volume?,video_volume?) dry run; " +
    "publish(same params + preview_id,confirm:true) requires a preview made in this same process with identical content; " +
    "reply_comment(media_id,text,confirm:true); reply_to_comment(comment_id,text,confirm:true); reply_to_mention(media_id,text,comment_id?,confirm:true) comments on a mention; " +
    "respond_collaboration_invite(media_id,accept,confirm:true) accepts (true) or declines (false) a collaboration invite; like(media_id|comment_id,confirm:true); unlike(media_id|comment_id,confirm:true); " +
    "hide_comment(comment_id,confirm:true); unhide_comment(comment_id,confirm:true); " +
    "delete_comment(comment_id,confirm:true); open_comments(media_id,confirm:true); close_comments(media_id,confirm:true); " +
    "delete_media(media_id,confirm:true) deletes a post, carousel, reel or story forever. " +
    "project is a path whose .env has IG_ACCOUNT; falls back to IG_DEFAULT_PROJECT. Media = absolute paths that exist.",
  parameters: {
    type: "object",
    properties: {
      action: {
        type: "string",
        enum: [...VALID_ACTIONS],
        description: "Operación a ejecutar.",
      },
      params: {
        type: "object",
        description:
          "Argumentos de la acción (ver la lista de acciones y los parámetros).",
        properties: {
          project: {
            type: "string",
            description:
              "Ruta del proyecto cuyo .env lleva IG_ACCOUNT. Si falta, se usa IG_DEFAULT_PROJECT. Acciones: todas menos publication_status.",
          },
          limit: {
            type: "number",
            description:
              "Máximo de resultados (por defecto 20; en stories, audio, tags, live_media, collaboration_invites, collaborative_media, hashtag_media y recently_searched_hashtags 25). Tope: 100 en media, discover, stories, tags, live_media, collaboration_invites y collaborative_media; 50 en audio y hashtag_media; 30 en recently_searched_hashtags. Acciones: media, discover, audio, stories, tags, live_media, collaboration_invites, collaborative_media, hashtag_media, recently_searched_hashtags.",
          },
          accept: {
            type: "boolean",
            description:
              "true acepta la invitación de colaboración y false la rechaza. Obligatorio en respond_collaboration_invite.",
          },
          metrics: {
            type: "string",
            description:
              "Métricas separadas por comas, de la tabla documentada por Meta para ese alcance (account insights o el tipo de pieza). Sin ellas se piden las de siempre. Acción: insights.",
          },
          period: {
            type: "string",
            description:
              "Periodo de agregación de la cuenta (day por defecto, week, days_28, month, lifetime o total_over_range). En una pieza Meta lo fija en lifetime. Acción: insights.",
          },
          breakdown: {
            type: "string",
            description:
              "Desglose documentado para esas métricas: contact_button_type, follow_type, media_product_type, age, city, country o gender en la cuenta; action_type o story_navigation_action_type en una pieza. Exige metric_type=total_value. Acción: insights.",
          },
          metric_type: {
            type: "string",
            enum: ["total_value", "time_series"],
            description:
              "total_value (totales, por defecto en la cuenta) o time_series (serie por día). Acción: insights.",
          },
          timeframe: {
            type: "string",
            enum: ["this_month", "this_week"],
            description:
              "Ventana de las métricas demográficas (this_month o this_week); obligatoria con ellas. Acción: insights.",
          },
          audio_type: {
            type: "string",
            enum: ["music", "original_sound"],
            description:
              "music (colección de Meta, por defecto) u original_sound (audio original de un reel existente). Acción: audio.",
          },
          search_query: {
            type: "string",
            description:
              "Palabras para filtrar el audio (título, artista). Sin ella, Meta devuelve lo que está de moda. Acción: audio.",
          },
          media: {
            type: "array",
            items: { type: "string" },
            description:
              "Rutas absolutas de las piezas, en orden. Carrusel 2-10; foto, reel o story exactamente 1. Acciones: publish_preview, publish.",
          },
          type: {
            type: "string",
            enum: [...PUBLICATION_TYPES],
            description:
              "photo (por defecto), carousel, reel o story. Acciones: publish_preview, publish.",
          },
          caption: {
            type: "string",
            description:
              "Texto del post; máximo 2200 caracteres y 5 hashtags. Sin caption, vacío. Acciones: publish_preview, publish.",
          },
          alt_text: {
            type: "string",
            description:
              "Texto alternativo de la imagen. Acciones: publish_preview, publish.",
          },
          user_tags: {
            type: "array",
            items: {
              type: "object",
              properties: {
                username: { type: "string" },
                x: { type: "number" },
                y: { type: "number" },
              },
              required: ["username"],
            },
            description:
              "Etiquetas de personas con coordenadas 0-1. Acciones: publish_preview, publish.",
          },
          collaborators: {
            type: "array",
            items: { type: "string" },
            description:
              "Máximo 3; no vale en story. Acciones: publish_preview, publish.",
          },
          location_id: {
            type: "string",
            description:
              "Id de ubicación de Facebook; no vale en carrusel ni en story. Acciones: publish_preview, publish.",
          },
          share_to_feed: {
            type: "boolean",
            description:
              "Solo reels: compartir también en el feed. Acciones: publish_preview, publish.",
          },
          cover_url: {
            type: "string",
            description:
              "URL de portada del reel. Acciones: publish_preview, publish.",
          },
          audio_id: {
            type: "string",
            description:
              "Id del audio a adjuntar al reel, tal y como lo devuelve audio. Solo reels. Acciones: audio_asset (lee sus metadatos), publish_preview, publish.",
          },
          audio_volume: {
            type: "number",
            description:
              "Volumen del audio, entero 1-100 (100 por defecto). Exige audio_id. Acciones: publish_preview, publish.",
          },
          video_volume: {
            type: "number",
            description:
              "Volumen del sonido original del vídeo, entero 1-100 (100 por defecto). Exige audio_id. Acciones: publish_preview, publish.",
          },
          preview_id: {
            type: "string",
            description:
              "Id devuelto por publish_preview en ESTE proceso; debe repetirse el mismo contenido. Acción: publish.",
          },
          confirm: {
            type: "boolean",
            description:
              "true confirma la escritura real. Obligatorio en publish, reply_comment, reply_to_comment, reply_to_mention, respond_collaboration_invite, like, unlike, hide_comment, unhide_comment, delete_comment, open_comments, close_comments y delete_media.",
          },
          timezone: {
            type: "string",
            description:
              "Zona horaria IANA en la que se dan las horas (p. ej. Europe/Madrid; por defecto UTC). Acción: active_hours.",
          },
          media_id: {
            type: "string",
            description:
              "Id de la pieza. Acciones: media_detail, media_children, media_collaborators, insights (opcional: sin él, la cuenta), like, unlike, respond_collaboration_invite, comments, mentioned_media (la pieza en la que te mencionan), reply_comment (crea un comentario en la pieza), reply_to_mention (comenta la mención), open_comments, close_comments, delete_media.",
          },
          comment_id: {
            type: "string",
            description:
              "Id del comentario. Acciones: replies, mentioned_comment (el comentario en el que te mencionan), reply_to_comment, reply_to_mention (responde dentro de esa mención), like, unlike, hide_comment, unhide_comment, delete_comment.",
          },
          text: {
            type: "string",
            description:
              "Texto de la respuesta. Acciones: reply_comment (en la pieza), reply_to_comment (en el comentario) y reply_to_mention (en la mención).",
          },
          query: {
            type: "string",
            description:
              "Nombre del hashtag, con o sin #. Cada hashtag nuevo ocupa una de las 30 plazas de 7 días. Acción: hashtag_search.",
          },
          hashtag_id: {
            type: "string",
            description:
              "Id numérico del hashtag que devuelve hashtag_search (es estático). Acciones: hashtag, hashtag_media.",
          },
          feed: {
            type: "string",
            enum: ["top", "recent"],
            description:
              "top (por defecto, lo más popular) o recent (publicado en las últimas 24 h). Consultar las piezas cuenta como consultar el hashtag, así que ocupa una de las 30 plazas 7 días. Acción: hashtag_media.",
          },
          username: {
            type: "string",
            description:
              "Cuenta Business/Creator objetivo, con o sin @. Acción: discover.",
          },
          id: {
            type: "string",
            description:
              "Id de la publicación del gateway (publication-… o dry-run-…). Acción: publication_status.",
          },
        },
      },
    },
    required: ["action"],
  },
} as const;
