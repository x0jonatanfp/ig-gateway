// Registro en memoria de ESTE proceso: un `preview_id` de otra sesión o inventado no vale.

export interface PreviewRecord {
  id: string;
  hash: string;
  createdAt: number;
  summary: string;
}

export interface PreviewRegistry {
  remember(record: PreviewRecord): void;
  get(id: string): PreviewRecord | undefined;
}

export function createPreviewRegistry(): PreviewRegistry {
  const records = new Map<string, PreviewRecord>();
  return {
    remember(record) {
      records.set(record.id, record);
    },
    get(id) {
      return records.get(id);
    },
  };
}
