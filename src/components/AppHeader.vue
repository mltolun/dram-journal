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

        <span v-if="syncLabel" class="sync-label">{{ syncLabel }}</span>
        <button type="button" class="header-icon-btn" @click="inboxOpen = true" :aria-label="`${t.inbox}${totalInboxCount ? ` (${totalInboxCount})` : ''}`">
          <InboxIcon :size="17" aria-hidden="true" />
          <span v-if="totalInboxCount" class="header-icon-badge">{{ totalInboxCount }}</span>
        </button>

        <!-- Unified notification centre -->
        <button type="button" class="header-icon-btn" @click="openNotifications" :aria-label="`${t.notificationsCenterTitle}${unreadNotifCount ? ` (${unreadNotifCount})` : ''}`">
          <BellIcon :size="17" aria-hidden="true" />
          <span v-if="unreadNotifCount" class="header-icon-badge">{{ unreadNotifCount > 9 ? '9+' : unreadNotifCount }}</span>
        </button>

        <!-- Avatar + dropdown -->
        <div class="avatar-wrap" ref="avatarWrap" @focusout="onWrapFocusOut">
          <button
            type="button"
            class="user-avatar"
            ref="avatarBtn"
            :title="`${currentUser?.email} — ${syncLabel}`"
            @click="toggleMenu"
            :class="{ active: menuOpen }"
            :aria-expanded="menuOpen"
            aria-haspopup="menu"
            :aria-label="`${t.userMenu}${syncLabel ? `, ${syncLabel}` : ''}${totalInboxCount ? `, ${t.unreadCount(totalInboxCount)}` : ''}`"
          >
            <span class="avatar-letter" aria-hidden="true">{{ avatarLetter }}</span>
            <span class="avatar-sync-dot" :class="`sync-${syncStatus}`" aria-hidden="true"></span>
            <span v-if="totalInboxCount" class="avatar-unread" aria-hidden="true">{{ totalInboxCount > 9 ? '9+' : totalInboxCount }}</span>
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
              <button class="avatar-menu-item" @click="menuOpen = false; importInput?.click()" role="menuitem">
                <UploadIcon :size="14" aria-hidden="true" /> {{ t.importCsv }}
              </button>
              <input ref="importInput" type="file" accept=".csv,text/csv" style="display:none" @change="onImportFile" />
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
                <MailIcon :size="14" aria-hidden="true" /> {{ t.emailPrefsTitle }}              </button>
              <RouterLink class="avatar-menu-item" to="/help" role="menuitem" @click="menuOpen = false">
                <LifeBuoyIcon :size="14" aria-hidden="true" /> {{ t.helpSupport }}
              </RouterLink>
              <button class="avatar-menu-item avatar-menu-item--danger" @click="doDeleteMyData" role="menuitem">
                <Trash2Icon :size="14" aria-hidden="true" /> {{ t.deleteMyData }}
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
  <NotificationsCenter v-if="notificationsOpen" @close="notificationsOpen = false" />
  <AdminFeaturePanel v-if="adminOpen" @close="adminOpen = false" />
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick, defineAsyncComponent } from 'vue'
import { useAuth, currentUser } from '../composables/useAuth.js'
import { whiskies, syncStatus, useWhiskies } from '../composables/useWhiskies.js'
import { useTheme } from '../composables/useTheme.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { useConfirm } from '../composables/useConfirm.js'
import { usePhoto } from '../composables/usePhoto.js'
import { track } from '../lib/analytics.js'
import { exportCSV, parseWhiskyCSV } from '../utils/csv.js'
import { sb } from '../lib/supabase.js'
import { useSubscriptions } from '../composables/useSubscriptions.js'
import { useMessages } from '../composables/useMessages.js'
import { unreadCount } from '../composables/useMessages.js'
import { useNotifications, unreadNotifCount } from '../composables/useNotifications.js'
import { pendingRequests } from '../composables/useSubscriptions.js'
const InboxPanel        = defineAsyncComponent(() => import('./InboxPanel.vue'))
const NotificationsCenter = defineAsyncComponent(() => import('./NotificationsCenter.vue'))
const AdminFeaturePanel = defineAsyncComponent(() => import('./AdminFeaturePanel.vue'))
import { useFeatureRequests, featureRequests } from '../composables/useFeatureRequests.js'
import { featureOpen, inboxOpen, notificationsOpen, emailPrefsOpen } from '../composables/usePanels.js'
import {
  Inbox as InboxIcon,
  Download as DownloadIcon,
  Upload as UploadIcon,
  Settings as SettingsIcon,
  Globe as GlobeIcon,
  Bell as BellIcon,
  LogOut as LogOutIcon,
  Sun as SunIcon,
  Moon as MoonIcon,
  Lightbulb as LightbulbIcon,
  LifeBuoy as LifeBuoyIcon,
  Trash2 as Trash2Icon,  Mail as MailIcon,} from 'lucide-vue-next'

const { signOut } = useAuth()
const { insertWhisky, deleteWhisky } = useWhiskies()
const { deletePhoto } = usePhoto()
const { confirmAction } = useConfirm()
const { theme, THEMES } = useTheme()
const { toast } = useToast()
const { locale, t, toggleLocale } = useI18n()
const { loadSubscriptions } = useSubscriptions()
const { loadInbox } = useMessages()
const { loadNotifications } = useNotifications()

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

// Unread cue in the tab title, for people who keep the app in a background tab.
const BASE_TITLE = 'The Dram Journal – Whisky Tasting Journal & Collection Tracker'
watch(() => totalInboxCount.value + unreadNotifCount.value, (n) => {
  document.title = n ? `(${n}) ${BASE_TITLE}` : BASE_TITLE
}, { immediate: true })

let pollInterval = null
const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') { loadInbox(); loadNotifications() }
}

const importInput = ref(null)
async function onImportFile(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  try {
    const rows = parseWhiskyCSV(await file.text())
    if (rows.length === 0) { toast(t.value.csvNoRows); return }
    let ok = 0, skipped = 0
    const failures = []
    for (const [i, fields] of rows.entries()) {
      try { await insertWhisky({ id: Date.now() + i, ...fields }); ok++ }
      catch (err) {
        console.error('csv import row failed:', err)
        skipped++
        if (failures.length < 3) failures.push(`${fields.name}: ${err?.code === 'already-exists' ? t.value.alreadyInCollection : (err?.message || t.value.actionFailed)}`)
      }
    }
    track('csv_imported', { ok, skipped })
    toast(t.value.csvImported(ok, skipped) + (failures.length ? ` — ${failures[0].slice(0, 90)}` : ''))
  } catch (err) {
    console.error('csv import failed:', err)
    toast('⚠ ' + t.value.csvImportFailed)
  }
}
function onImportShortcut() { importInput.value?.click() }

onMounted(() => {
  document.addEventListener('click', onClickOutside, true)
  window.addEventListener('dj:import-csv', onImportShortcut)
  document.addEventListener('visibilitychange', onVisibilityChange)
  loadSubscriptions()
  loadInbox()
  loadNotifications()
  loadAdminStatus().catch(() => {})
  pollInterval = setInterval(() => { loadInbox(); loadNotifications() }, 2 * 60 * 1000)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onClickOutside, true)
  window.removeEventListener('dj:import-csv', onImportShortcut)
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

// Tabbing away from the open menu (to anywhere outside the wrap) closes it,
// matching the outside-click behaviour.
function onWrapFocusOut(e) {
  if (menuOpen.value && avatarWrap.value && e.relatedTarget && !avatarWrap.value.contains(e.relatedTarget)) {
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

// Unified notification centre.
function openNotifications() {
  notificationsOpen.value = true
}

let deletingData = false
async function doDeleteMyData() {
  menuOpen.value = false
  if (!currentUser.value || deletingData) return
  if (!(await confirmAction({ message: t.value.deleteDataConfirm, confirmLabel: t.value.deleteMyData, danger: true }))) return
  deletingData = true
  const uid = currentUser.value.id
  let failures = 0
  try {
    for (const w of [...whiskies.value]) {
      try { await deleteWhisky(w.id); if (w.photo_url) deletePhoto(w.id, null, w.photo_url) }
      catch (e) { failures++; console.error('delete my data: whisky failed:', e) }
    }
    // Supabase returns {error} instead of throwing — check every result and
    // never claim success (or sign out) while rows remain behind.
    const tableDeletes = [
      sb.from('dram_logs').delete().eq('user_id', uid),
      sb.from('direct_messages').delete().or(`sender_id.eq.${uid},recipient_id.eq.${uid}`),
      sb.from('subscriptions').delete().or(`follower_id.eq.${uid},following_id.eq.${uid}`),
      sb.from('activity_feed').delete().eq('user_id', uid),
    ]
    for (const p of tableDeletes) {
      const { error } = await p
      if (error) { failures++; console.error('delete my data: table delete failed:', error.message) }
    }
    if (failures > 0) {
      toast(t.value.dataDeletePartial(failures))
      return
    }
    track('data_deleted', {})
    toast(t.value.dataDeleted)
    await signOut()
  } catch (e) {
    console.error('delete my data failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    deletingData = false
  }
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
/* ── Header icon button + sync label ── */
.header-icon-btn { position: relative; width: 38px; height: 38px; border-radius: 50%; background: none; border: 0.5px solid var(--border-hi); color: var(--text-secondary); display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
.header-icon-btn:hover { color: var(--amber-light); border-color: var(--amber); }
.header-icon-badge { position: absolute; top: -4px; right: -4px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 999px; background: var(--amber); color: var(--on-amber); font-size:0.75rem; font-weight: 700; display: flex; align-items: center; justify-content: center; }
.sync-label { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; color: var(--peat-light); text-transform: uppercase; letter-spacing: 0.06em; flex-shrink: 0; }
@media (max-width: 900px) { .sync-label { display: none; } }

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
  .header-icon-btn { width: 40px; height: 40px; }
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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