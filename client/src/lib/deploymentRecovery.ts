export const DEPLOYMENT_RECOVERY_KEY = "flowdocs_deployment_recovery";
export const DEPLOYMENT_RECOVERY_WINDOW_MS = 30_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /unable to preload css/i,
];

export function isDeploymentChunkError(error: unknown) {
  const message = error instanceof Error
    ? `${error.name} ${error.message} ${error.stack ?? ""}`
    : String(error ?? "");
  return CHUNK_ERROR_PATTERNS.some(pattern => pattern.test(message));
}

export function canAutomaticallyRecover(previousAttempt: string | null, now = Date.now()) {
  if (!previousAttempt) return true;
  const attemptedAt = Number(previousAttempt);
  return !Number.isFinite(attemptedAt) || now - attemptedAt > DEPLOYMENT_RECOVERY_WINDOW_MS;
}

export function recoverFromDeploymentUpdate(storage: Storage = sessionStorage, location: Location = window.location) {
  let previousAttempt: string | null = null;
  try { previousAttempt = storage.getItem(DEPLOYMENT_RECOVERY_KEY); } catch { /* private browsing can disable storage */ }
  if (!canAutomaticallyRecover(previousAttempt)) return false;
  try { storage.setItem(DEPLOYMENT_RECOVERY_KEY, String(Date.now())); } catch { /* reload still works without storage */ }
  location.reload();
  return true;
}

export function clearDeploymentRecovery(storage: Storage = sessionStorage) {
  try { storage.removeItem(DEPLOYMENT_RECOVERY_KEY); } catch { /* storage is optional */ }
}
