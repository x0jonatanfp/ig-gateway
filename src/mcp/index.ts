import { createPreviewRegistry } from "./application/preview-registry.js";
import { loadIgMcpConfig } from "./infrastructure/config.js";
import { createHttpIgGateway } from "./infrastructure/http-ig-gateway.js";
import { startInstagramMcpServer } from "./infrastructure/mcp-server.js";
import { createMediaFileChecker } from "./infrastructure/media-files.js";

async function main(): Promise<void> {
  const config = loadIgMcpConfig();
  await startInstagramMcpServer({
    gateway: createHttpIgGateway(config),
    previews: createPreviewRegistry(),
    mediaFiles: createMediaFileChecker(),
    defaultProject: config.defaultProject,
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
