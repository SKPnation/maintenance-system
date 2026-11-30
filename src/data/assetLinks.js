// QR labels link to /a/<TAG>. The link works for any staff role and survives sign-in.
const PENDING_KEY = 'pendingAssetTag';
const STAFF = ['admin', 'manager', 'technician'];

// Set VITE_PUBLIC_APP_URL (e.g. https://maintenance-system-7ab2f.web.app) so labels
// printed from a local dev server still point to the live app.
const BASE_URL = (import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, '');

export const assetScanUrl = (tag) => `${BASE_URL}/a/${encodeURIComponent(tag)}`;

export function assetPagePath(role, tag) {
  return STAFF.includes(role) ? `/${role}/assets?asset=${encodeURIComponent(tag)}` : null;
}

export function rememberPendingAsset(tag) {
  try { sessionStorage.setItem(PENDING_KEY, tag); } catch { /* storage unavailable */ }
}

// Returns and clears a tag scanned before signing in.
export function takePendingAsset() {
  try {
    const tag = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    return tag;
  } catch { return null; }
}
