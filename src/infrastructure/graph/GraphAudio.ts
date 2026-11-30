import type { Account } from '../../domain/Account.js';
import type { AudioTrack } from '../../domain/Audio.js';
import type { GraphRequest, GraphResponse } from './GraphTransport.js';

/**
 * Metadatos de un audio por su id (`GET /{ig-audio-id}`, Audio API del
 * 1-jun-2026). `user_id` es la cuenta que consulta. La respuesta de este
 * endpoint llama `cover_artwork_thumbnail_url` a lo que la búsqueda devuelve
 * como `cover_artwork_thumbnail_uri`: se aceptan las dos.
 */
export async function getAudio(request: GraphRequest, account: Account, audioId: string): Promise<AudioTrack> {
  const response = await request<GraphResponse>(account, `/${audioId}`, { user_id: account.id });
  const cover = typeof response.cover_artwork_thumbnail_url === 'string'
    ? response.cover_artwork_thumbnail_url
    : typeof response.cover_artwork_thumbnail_uri === 'string' ? response.cover_artwork_thumbnail_uri : undefined;
  // `on_platform_audio_preview_link` es estable; `download_url` es una descarga temporal de Meta.
  const preview = typeof response.on_platform_audio_preview_link === 'string'
    ? response.on_platform_audio_preview_link
    : typeof response.download_url === 'string' ? response.download_url : undefined;
  return {
    audioId: typeof response.audio_id === 'string' ? response.audio_id : audioId,
    ...(typeof response.title === 'string' ? { title: response.title } : {}),
    ...(typeof response.display_artist === 'string' ? { displayArtist: response.display_artist } : {}),
    ...(typeof response.ig_username === 'string' ? { username: response.ig_username } : {}),
    ...(typeof response.audio_type === 'string' ? { audioType: response.audio_type } : {}),
    ...(typeof response.duration_in_ms === 'number' ? { durationMs: response.duration_in_ms } : {}),
    ...(preview === undefined ? {} : { previewUrl: preview }),
    ...(cover === undefined ? {} : { coverArtworkUri: cover }),
  };
}
