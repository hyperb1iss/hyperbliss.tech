// app/types/global.d.ts
import type { HyperblissApi } from '@/components/terminal/devtools'

declare global {
  interface Window {
    /** The site's own devtools API, installed once the page is idle. */
    hyperbliss?: HyperblissApi
  }
}
