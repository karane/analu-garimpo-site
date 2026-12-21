// Hook de resolução: "@/x" → src/x(.js). Permite testar código do servidor direto no Node.
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";
const SRC = path.resolve(import.meta.dirname, "../../src");
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) {
    let p = path.join(SRC, spec.slice(2));
    if (!fs.existsSync(p) && fs.existsSync(p + ".js")) p += ".js";
    return next(pathToFileURL(p).href, ctx);
  }
  return next(spec, ctx);
}
