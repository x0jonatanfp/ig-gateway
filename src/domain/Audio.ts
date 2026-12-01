import { invalidRequestError } from './PublicationError.js';

export type AudioType = 'music' | 'original_sound';

export const DEFAULT_AUDIO_LIMIT = 25;
export const MAX_AUDIO_LIMIT = 50;

export const MIN_AUDIO_VOLUME = 1;
export const MAX_AUDIO_VOLUME = 100;

export interface AudioTrack {
  audioId: string;
  title?: string;
  displayArtist?: string;
  username?: string;
  audioType?: string;
  durationMs?: number;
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
