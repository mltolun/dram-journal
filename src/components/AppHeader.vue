<template>
  <header>
    <div class="header-top">

      <!-- Brand -->
      <div class="header-brand">
        <div class="brand-title">The <span>Dram</span> Journal</div>
        <div class="brand-sub">{{ t.brandSub }}</div>
      </div>

      <!-- Search bar moved to AppToolbar -->

      <!-- Right: Avatar -->
      <div class="header-right">

        <!-- Avatar + dropdown -->
        <div class="avatar-wrap" ref="avatarWrap">
          <button
            type="button"
            class="user-avatar"
            ref="avatarBtn"
            :title="`${currentUser?.email} — ${syncLabel}`"
            @click="toggleMenu"
            :class="{ active: menuOpen }"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            :aria-label="t.userMenu"
          >
            <span class="avatar-letter" aria-hidden="true">{{ avatarLetter }}</span>
            <span class="avatar-sync-dot" :class="`sync-${syncStatus}`" aria-hidden="true"></span>
            <span v-if="totalInboxCount" class="avatar-unread" aria-hidden="true">{{ totalInboxCount > 9 ? '9+' : totalInboxCount }}</span>
            <span class="sr-only">{{ syncLabel }}<template v-if="totalInboxCount"> · {{ t.unreadCount(totalInboxCount) }}</template></span>
          </button>

          <transition name="menu">
            <div class="avatar-menu" v-if="menuOpen" ref="menuEl" role="menu" :aria-label="t.userMenu" @keydown="onMenuKeydown">
              <div class="avatar-menu-email">{{ currentUser?.email }}</div>

              <!-- Inbox — always in avatar menu -->
              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item" @click="menuOpen = false; inboxOpen = true" role="menuitem">
                <InboxIcon :size="14" aria-hidden="true" /> {{ t.inbox }}
                <span v-if="totalInboxCount" class="menu-badge" :aria-label="t.unreadCount(totalInboxCount)">{{ totalInboxCount }}</span>
              </button>

              <!-- Theme picker -->
              <div class="avatar-menu-divider"></div>
              <div class="theme-row" role="group" aria-labelledby="theme-row-label">
                <span class="theme-row-label" id="theme-row-label">{{ t.themeLabel }}</span>
                <div class="theme-options">
                  <button
                    v-for="th in THEMES"
                    :key="th"
                    class="theme-option"
                    :class="{ active: theme === th }"
                    @click="setTheme(th)"
                    :title="th"
                    role="menuitemradio"
                    :aria-checked="theme === th"
                  >
                    <span class="theme-option-icon"><SunIcon v-if="th === 'light'" :size="14" /><MoonIcon v-else :size="14" /></span>
                    <span class="theme-option-label">{{ th }}</span>
                  </button>
                </div>
              </div>

              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item" @click="doExport" role="menuitem">
                <DownloadIcon :size="14" aria-hidden="true" /> {{ t.exportCsv }}
              </button>
              <template v-if="isAdmin">
                <div class="avatar-menu-divider"></div>
                <button class="avatar-menu-item avatar-menu-item--admin" @click="openAdminPanel" role="menuitem">
                  <SettingsIcon :size="14" aria-hidden="true" /> {{ t.adminRequests }}
                  <span v-if="openRequestCount" class="menu-badge">{{ openRequestCount }}</span>
                </button>
              </template>
              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item" @click="menuOpen = false; featureOpen = true" role="menuitem">
                <LightbulbIcon :size="14" aria-hidden="true" /> {{ t.featureRequests }}
              </button>
              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item" @click="menuOpen = false; emailPrefsOpen = true" role="menuitem">
                <MailIcon :size="14" aria-hidden="true" /> {{ t.emailPrefsTitle }}
              </button>
              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item" @click="doToggleLocale" role="menuitem">
                <GlobeIcon :size="14" aria-hidden="true" /> {{ locale === 'en' ? 'Español' : 'English' }}
              </button>
              <div class="avatar-menu-divider"></div>
              <button class="avatar-menu-item avatar-menu-item--danger" @click="doSignOut" role="menuitem">
                <LogOutIcon :size="14" aria-hidden="true" /> {{ t.signOut }}
              </button>
            </div>
          </transition>
        </div>

      </div>
    </div><!-- /header-top -->
  </header>

  <InboxPanel v-if="inboxOpen" @close="inboxOpen = false" />
  <AdminFeaturePanel v-if="adminOpen" @close="adminOpen = false" />
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount, nextTick, defineAsyncComponent } from 'vue'
import { useAuth, currentUser } from '../composables/useAuth.js'
import { whiskies, syncStatus } from '../composables/useWhiskies.js'
import { useTheme } from '../composables/useTheme.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { exportCSV } from '../utils/csv.js'
import { sb } from '../lib/supabase.js'
import { useSubscriptions } from '../composables/useSubscriptions.js'
import { useMessages } from '../composables/useMessages.js'
import { unreadCount } from '../composables/useMessages.js'
import { pendingRequests } from '../composables/useSubscriptions.js'
const InboxPanel        = defineAsyncComponent(() => import('./InboxPanel.vue'))
const AdminFeaturePanel = defineAsyncComponent(() => import('./AdminFeaturePanel.vue'))
import { useFeatureRequests, featureRequests } from '../composables/useFeatureRequests.js'
import { featureOpen, inboxOpen, emailPrefsOpen } from '../composables/usePanels.js'
import {
  Inbox as InboxIcon,
  Download as DownloadIcon,
  Settings as SettingsIcon,
  Globe as GlobeIcon,
  LogOut as LogOutIcon,
  Sun as SunIcon,
  Moon as MoonIcon,
  Lightbulb as LightbulbIcon,
  Mail as MailIcon,
} from 'lucide-vue-next'

const { signOut } = useAuth()
const { theme, THEMES } = useTheme()
const { toast } = useToast()
const { locale, t, toggleLocale } = useI18n()
const { loadSubscriptions } = useSubscriptions()
const { loadInbox } = useMessages()

const menuOpen   = ref(false)
const avatarWrap = ref(null)
const avatarBtn  = ref(null)
const menuEl     = ref(null)
const adminOpen  = ref(false)

const { isAdmin: isAdminFn, loadAdminStatus } = useFeatureRequests()

const isAdmin = computed(() => isAdminFn())

const openRequestCount = computed(() =>
  featureRequests.value.filter(r => r.status === 'open').length
)

const totalInboxCount = computed(() =>
  unreadCount.value + pendingRequests.value.length
)

let pollInterval = null
const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') loadInbox()
}

onMounted(() => {
  document.addEventListener('click', onClickOutside, true)
  document.addEventListener('visibilitychange', onVisibilityChange)
  loadSubscriptions()
  loadInbox()
  loadAdminStatus().catch(() => {})
  pollInterval = setInterval(loadInbox, 2 * 60 * 1000)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside, true)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  clearInterval(pollInterval)
})

// Safe-area top padding is handled by CSS env(safe-area-inset-top) on .sticky-top

const avatarLetter = computed(() =>
  (currentUser.value?.email?.[0] ?? '?').toUpperCase()
)

const syncLabel = computed(() => t.value.syncStates?.[syncStatus.value] || t.value.syncStates?.ok || '')

// Menu keyboard support: Escape closes, arrows cycle items, open moves focus in
function menuItems() {
  return [...(menuEl.value?.querySelectorAll('.avatar-menu-item, .theme-option') || [])]
}

async function toggleMenu() {
  menuOpen.value = !menuOpen.value
  if (menuOpen.value) {
    await nextTick()
    menuItems()[0]?.focus()
  }
}

function onMenuKeydown(e) {
  const items = menuItems()
  const idx = items.indexOf(document.activeElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    menuOpen.value = false
    avatarBtn.value?.focus()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    items[(idx + 1) % items.length]?.focus()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    items[(idx - 1 + items.length) % items.length]?.focus()
  } else if (e.key === 'Home') {
    e.preventDefault()
    items[0]?.focus()
  } else if (e.key === 'End') {
    e.preventDefault()
    items[items.length - 1]?.focus()
  }
}

function onClickOutside(e) {
  if (avatarWrap.value && !avatarWrap.value.contains(e.target)) {
    menuOpen.value = false
  }
}

function setTheme(t) {
  theme.value = t
}

function openAdminPanel() {
  menuOpen.value = false
  adminOpen.value = true
}

function doExport() {
  menuOpen.value = false
  if (whiskies.value.length === 0) { toast(t.value.nothingToExport); return }
  exportCSV(whiskies.value)
  toast(t.value.csvExported)
}

async function doToggleLocale() {
  toggleLocale()
  try {
    const { error } = await sb.auth.updateUser({ data: { locale: locale.value } })
    if (error) console.error('Could not persist locale preference:', error)
  } catch (e) {
    console.error('Could not persist locale preference:', e)
  }
}

const signingOut = ref(false)
async function doSignOut() {
  menuOpen.value = false
  if (signingOut.value) return
  signingOut.value = true
  try {
    await signOut()
  } catch (e) {
    console.error('Sign out failed:', e)
    toast('⚠ ' + (t.value.signOutFailed || 'Sign out failed'))
  } finally {
    signingOut.value = false
  }
}
</script>

<style scoped>
/* ── Avatar ── */
.avatar-wrap { position: relative; flex-shrink: 0; }
.user-avatar {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: rgba(200, 130, 42, 0.15);
  border: 0.5px solid var(--border-hi);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: background 0.2s, border-color 0.2s;
}
.user-avatar:hover, .user-avatar.active {
  background: rgba(200, 130, 42, 0.28);
  border-color: var(--amber);
}
.avatar-letter {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--amber-light);
  line-height: 1;
  user-select: none;
}
.avatar-sync-dot {
  position: absolute;
  bottom: 1px; right: 1px;
  width: 9px; height: 9px;
  border-radius: 50%;
  border: 1.5px solid var(--bg);
  transition: background 0.3s;
  background: var(--success);
}
.avatar-unread {
  position: absolute;
  top: -5px; right: -6px;
  min-width: 17px; height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--amber);
  color: var(--on-amber);
  border: 1.5px solid var(--bg);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.6rem;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
}
@media (pointer: coarse) {
  .user-avatar { width: 40px; height: 40px; }
}
.avatar-sync-dot.sync-loading { background: var(--peat-light); }
.avatar-sync-dot.sync-saving  { background: var(--amber-light); }
.avatar-sync-dot.sync-error   { background: var(--danger); }

/* ── Dropdown menu ── */
.avatar-menu {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  min-width: 220px;
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
  overflow: hidden;
  z-index: 500;
  transform-origin: top right;
}
.avatar-menu-email {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.58rem;
  color: var(--peat-light);
  padding: 10px 14px 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.avatar-menu-divider { height: 0.5px; background: var(--border); margin: 0; }

/* Theme picker */
.theme-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 14px;
  gap: 10px;
}
.theme-row-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.6rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
  flex-shrink: 0;
}
.theme-options { display: flex; gap: 5px; }
.theme-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 5px 8px;
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.theme-option:hover { border-color: var(--amber); background: rgba(200,130,42,0.08); }
.theme-option.active { border-color: var(--amber); background: rgba(200,130,42,0.15); }
.theme-option-icon { font-size: 0.9rem; }
.theme-option-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.46rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--peat-light);
}
.theme-option.active .theme-option-label { color: var(--amber-light); }

/* Menu items */
.avatar-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 14px;
  background: none;
  border: none;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.62rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
  text-align: left;
}
.avatar-menu-item:hover { background: rgba(200,130,42,0.08); color: var(--text-primary); }
.avatar-menu-item--danger:hover { background: var(--danger-soft); color: var(--danger); }
.avatar-menu-item--admin:hover { background: rgba(200,130,42,0.1); color: var(--amber-light); }
.avatar-menu-item svg { opacity: 0.7; flex-shrink: 0; }
.menu-badge {
  margin-left: auto;
  background: var(--amber);
  color: var(--on-amber);
  font-size: 0.55rem;
  font-weight: 600;
  border-radius: 999px;
  padding: 1px 6px;
  line-height: 1.5;
}

/* Transition */
.menu-enter-active { transition: opacity 0.15s ease, transform 0.15s ease; }
.menu-leave-active { transition: opacity 0.1s ease, transform 0.1s ease; }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: scale(0.95) translateY(-4px); }

/* ── Responsive ── */
@media (max-width: 768px) {
  /* Keep avatar in normal header flow — no fixed positioning */
  .avatar-wrap {
    position: relative;
    flex-shrink: 0;
  }
  /* Ensure avatar menu doesn't overflow off screen */
  .avatar-menu {
    right: 0;
    left: auto;
    max-width: calc(100vw - 16px);
  }
}

</style>