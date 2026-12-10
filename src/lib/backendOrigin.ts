const LOCAL_BACKEND_ORIGIN = "http://localhost:5000";
const LIVE_BACKEND_ORIGIN =
  "https://inventory-management-backend-cw66.onrender.com";

function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Server-only backend origin resolver.
 * Keeps real backend URLs off client bundles and switches automatically between
 * localhost (`next dev`) and live production (Vercel / `NODE_ENV=production`).
 */
export function resolveBackendOrigin(): string {
  if (process.env.BACKEND_URL?.trim()) {
    return normalizeOrigin(process.env.BACKEND_URL);
  }

  const isLiveEnvironment =
    process.env.VERCEL === "1" || process.env.NODE_ENV === "production";

  if (isLiveEnvironment) {
    return normalizeOrigin(
      process.env.BACKEND_LIVE_URL?.trim() || LIVE_BACKEND_ORIGIN
    );
  }

  return normalizeOrigin(
    process.env.BACKEND_LOCAL_URL?.trim() || LOCAL_BACKEND_ORIGIN
  );
}
