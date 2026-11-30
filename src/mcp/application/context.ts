import type {
  IgGatewayPort,
  MediaFileChecker,
} from "../domain/ig-gateway-port.js";
import { str } from "./fields.js";
import { fail } from "./outcome.js";
import type { ToolOutcome } from "./outcome.js";
import type { PreviewRegistry } from "./preview-registry.js";

export interface UseCaseDeps {
  gateway: IgGatewayPort;
  previews: PreviewRegistry;
  mediaFiles: MediaFileChecker;
  defaultProject: string | undefined;
}

export type ProjectResolution =
  | { ok: true; project: string }
  | { ok: false; outcome: ToolOutcome };

/** La cuenta sale del proyecto (`IG_ACCOUNT` en su `.env`): el MCP no elige cuenta ni acepta tokens. */
export function resolveProject(
  params: Record<string, unknown>,
  defaultProject: string | undefined,
): ProjectResolution {
  const project = str(params, "project") || defaultProject?.trim() || "";
  if (!project) {
    return {
      ok: false,
      outcome: fail(
        "Falta project: pasa una ruta cuyo .env tenga IG_ACCOUNT o define IG_DEFAULT_PROJECT. No se ha llamado al gateway.",
      ),
    };
  }
  return { ok: true, project };
}
