import { invalidRequestError } from './PublicationError.js';

export type AudioType = 'music' | 'original_sound';

/** Meta devuelve hasta 25 por página; el tope propio evita pedir de más. */
export const DEFAULT_AUDIO_LIMIT = 25;
export const MAX_AUDIO_LIMIT = 50;

/** `audio_volume` y `video_volume`: enteros de 1 a 100 (100 es el volumen completo). */
export const MIN_AUDIO_VOLUME = 1;
export const MAX_AUDIO_VOLUME = 100;

export interface AudioTrack {
  audioId: string;
  title?: string;
  displayArtist?: string;
  /** Solo en `original_sound`. */
  username?: string;
  audioType?: string;
  durationMs?: number;
  /** Enlace de previsualización: si es la descarga temporal de Meta, caduca. */
  previewUrl?: string;
  coverArtworkUri?: string;
}

export function isAudioType(value: string): value is AudioType {
  return value === 'music' || value === 'original_sound';
}

export function validateAudioVolume(name: string, value: number): number {
  if (!Number.isInteger(value) || value < MIN_AUDIO_VOLUME || value > MAX_AUDIO_VOLUME) {
    throw invalidRequestError(`${name} must be an integer between ${MIN_AUDIO_VOLUME} and ${MAX_AUDIO_VOLUME}`);
  }
  return value;
}
