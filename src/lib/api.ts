/**
 * Get the backend API URL
 * - In development: uses VITE_API_URL or localhost:10000
 * - In production: auto-detects from current hostname
 */
export function getApiUrl(): string {
  // Try environment variable first
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }

  // Development: use localhost
  if (import.meta.env.DEV) {
    return 'http://localhost:10000';
  }

  // Production: Render backend is at https://avaahan-26-desi-maximalism.onrender.com
  // This is hardcoded since Vercel doesn't support env vars in built code
  return 'https://avaahan-26-desi-maximalism.onrender.com';
}
