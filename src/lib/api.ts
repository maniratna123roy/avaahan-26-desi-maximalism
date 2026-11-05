/**
 * Get the backend API URL without trailing slash
 * - In development: uses VITE_API_URL or localhost:10000
 * - In production: auto-detects from current hostname
 */
export function getApiUrl(): string {
  let url = '';
  
  // Try environment variable first
  if (import.meta.env.VITE_API_URL) {
    url = import.meta.env.VITE_API_URL;
  }
  // Development: use localhost
  else if (import.meta.env.DEV) {
    url = 'http://localhost:10000';
  }
  // Production: Render backend is at https://avaahan-26-desi-maximalism.onrender.com
  else {
    url = 'https://avaahan-26-desi-maximalism.onrender.com';
  }
  
  // Remove trailing slash if present
  return url.replace(/\/$/, '');
}
