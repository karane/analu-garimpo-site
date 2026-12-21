// Ambiente MÍNIMO do runtime: lista branca. Nada do ambiente do site (TURSO_*, AUTH_SECRET, ADMIN_*, chaves) é repassado.
const ALLOWED_FILE_KEYS = ["AGENT_SERVICE_ID", "AGENT_SECRET", "PANEL_URL"];
export function buildRuntimeEnv(procEnv, envFileText, nodeDir) {
  const env = { SystemRoot: procEnv.SystemRoot, PATH: nodeDir };
  for (const l of String(envFileText || "").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && ALLOWED_FILE_KEYS.includes(m[1])) env[m[1]] = m[2].trim(); }
  return env;
}
