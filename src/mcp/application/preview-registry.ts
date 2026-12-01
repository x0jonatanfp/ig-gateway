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
