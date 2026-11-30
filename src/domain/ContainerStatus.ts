/**
 * Solo los subcódigos que publica Meta: duración, códec, tamaño o audio llegan
 * como formato no admitido (2207026), así que no se inventa una causa por cada uno.
 */
const CONTAINER_ERROR_MEANINGS: Readonly<Record<number, string>> = {
  2207001: 'Instagram server error; retry',
  2207003: 'timeout downloading the media; retry the upload',
  2207020: 'the media expired; create a new container and upload again',
  2207026: 'unsupported video format; upload an MOV or MP4',
  2207032: 'Meta could not create the media; create the container again',
  2207050: 'the Instagram account is restricted',
  2207053: 'unknown upload error; create a new container (video only)',
  2207057: 'thumb_offset is outside the video duration',
};

export function containerFailureSubcode(status: unknown): number | undefined {
  if (typeof status === 'number') return Number.isInteger(status) ? status : undefined;
  if (typeof status === 'string' && /^\d+$/.test(status.trim())) return Number(status.trim());
  return undefined;
}

/** «subcode 2207026: …» si Meta lo dio, el valor tal cual si no es número, «Meta no dio detalle» si no hay `status`. */
export function containerFailureDetail(status: unknown): string {
  const subcode = containerFailureSubcode(status);
  if (subcode !== undefined) {
    const meaning = CONTAINER_ERROR_MEANINGS[subcode];
    return `subcode ${subcode}${meaning === undefined ? '' : `: ${meaning}`}`;
  }
  if (typeof status === 'string' && status.trim() !== '') return `subcode ${status.trim()}`;
  return 'Meta no dio detalle';
}
