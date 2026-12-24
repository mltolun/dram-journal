import { createRouter, createWebHistory } from 'vue-router'
import { currentUser } from './composables/useAuth.js'
import { migrateLegacyHash } from './lib/legacy-hash.js'

// Views are lazy-loaded so the landing page ships without the app bundle.
const LandingView       = () => import('./views/LandingView.vue')
const AppView           = () => import('./views/AppView.vue')
const ShareView         = () => import('./views/ShareView.vue')
const ResetView         = () => import('./views/ResetView.vue')
const WishlistShareView = () => import('./views/WishlistShareView.vue')
const NotFoundView      = () => import('./views/NotFoundView.vue')
const LegalView         = () => import('./views/LegalView.vue')
const SampleView        = () => import('./views/SampleView.vue')
const ProfileView       = () => import('./views/ProfileView.vue')

const BASE_TITLE = 'The Dram Journal'

const routes = [
  { path: '/',                component: LandingView,       meta: { title: `The Dram Journal – Whisky Tasting Journal` } },
  { path: '/app',             component: AppView,           meta: { title: `My Journal – ${BASE_TITLE}` } },
  { path: '/share/:id',       component: ShareView,         meta: { title: `Shared dram – ${BASE_TITLE}` } },
  { path: '/wishlist/:id',    component: WishlistShareView, meta: { title: `Shared wishlist – ${BASE_TITLE}` } },
  { path: '/reset',           component: ResetView,         meta: { title: `Reset password – ${BASE_TITLE}` } },
  { path: '/privacy',         component: LegalView,         meta: { title: `Privacy – ${BASE_TITLE}`, page: 'privacy' } },
  { path: '/terms',           component: LegalView,         meta: { title: `Terms – ${BASE_TITLE}`, page: 'terms' } },
  { path: '/help',            component: LegalView,         meta: { title: `Help – ${BASE_TITLE}`, page: 'help' } },
  { path: '/sample',          component: SampleView,        meta: { title: `Sample journal – ${BASE_TITLE}` } },
  { path: '/u/:userId',       component: ProfileView,       meta: { title: `Public profile – ${BASE_TITLE}` } },
  { path: '/:pathMatch(.*)*', component: NotFoundView,      meta: { title: `Page not found – ${BASE_TITLE}` } },
]

// Links shared before the move to path routing used "#/share/<id>".
migrateLegacyHash()

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: (_to, _from, saved) => saved || { top: 0 },
})

// Logged-in users landing on the marketing page are sent straight into the app.
router.beforeEach((to) => {
  if (to.path === '/' && currentUser.value) {
    // Preserve deep-link query (e.g. ?list=wishlist from a share import)
    // instead of dropping the user on the default tab.
    const { auth, ...rest } = to.query
    return { path: '/app', query: rest }
  }
  return true
})

router.afterEach((to) => {
  if (typeof document !== 'undefined' && to.meta?.title) document.title = to.meta.title
  // Move keyboard/screen-reader focus to the new page's heading instead of
  // leaving it on the (now unmounted) source link.
  if (typeof document !== 'undefined') {
    requestAnimationFrame(() => {
      const heading = document.querySelector('h1')
      if (heading && !document.activeElement?.closest?.('dialog, [role="dialog"]')) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
      }
    })
  }
})

// A stale deployment can leave the tab holding chunk URLs that no longer
// exist; reload once so lazy views recover instead of failing silently.
router.onError((err) => {
  const msg = String(err?.message || '')
  if (/dynamically imported module|Loading chunk|Failed to fetch/i.test(msg)) {
    try {
      if (!sessionStorage.getItem('dj_chunk_reload')) {
        sessionStorage.setItem('dj_chunk_reload', String(Date.now()))
        window.location.reload()
      }
    } catch { window.location.reload() }
  }
})
