import { onUnmounted } from 'vue'

/**
 * Adds <meta name="robots" content="noindex, nofollow"> while the component is
 * mounted. GitHub Pages cannot send an X-Robots-Tag header, so crawlers that
 * execute JS are the ones this reaches.
 */
export function useNoindex() {
  if (typeof document === 'undefined') return
  const meta = document.createElement('meta')
  meta.name = 'robots'
  meta.content = 'noindex, nofollow'
  document.head.appendChild(meta)
  onUnmounted(() => meta.remove())
}
