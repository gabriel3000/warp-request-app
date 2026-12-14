/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public URL of the API, used in generated embed snippets. Defaults to the dashboard's origin. */
  readonly VITE_PUBLIC_API_URL?: string
  /** Cloudflare Turnstile site key (public) used in generated embed snippets. */
  readonly VITE_TURNSTILE_SITE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
