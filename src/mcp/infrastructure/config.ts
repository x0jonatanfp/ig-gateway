export interface IgMcpConfig {
  gatewayUrl: string;
  token: string | undefined;
  defaultProject: string | undefined;
}

const DEFAULT_GATEWAY_URL = "http://127.0.0.1:4005";

/** Solo por entorno: una URL mal formada se detecta al arrancar; sin token el servidor sigue y cada tool lo explica. */
export function loadIgMcpConfig(
  env: Record<string, string | undefined> = process.env,
): IgMcpConfig {
  const rawUrl = env.IG_GATEWAY_URL?.trim() || DEFAULT_GATEWAY_URL;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`ig-mcp: IG_GATEWAY_URL no es una URL válida (${rawUrl}).`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("ig-mcp: IG_GATEWAY_URL debe ser http o https.");
  }
  return {
    gatewayUrl: rawUrl.replace(/\/+$/, ""),
    token: env.IG_GATEWAY_TOKEN?.trim() || undefined,
    defaultProject: env.IG_DEFAULT_PROJECT?.trim() || undefined,
  };
}
