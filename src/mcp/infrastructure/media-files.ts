import { stat } from "node:fs/promises";
import type { MediaFileChecker } from "../domain/ig-gateway-port.js";

export function createMediaFileChecker(): MediaFileChecker {
  return {
    async kind(path) {
      try {
        const info = await stat(path);
        return info.isFile() ? "file" : "missing";
      } catch {
        return "missing";
      }
    },
  };
}
