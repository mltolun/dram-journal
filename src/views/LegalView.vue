<template>
  <main class="legal">
    <RouterLink to="/" class="legal-back">{{ t.backToJournalBtn }}</RouterLink>

    <template v-if="page === 'privacy'">
      <h1>{{ t.privacyTitle }}</h1>
      <p class="legal-updated">{{ t.privacyUpdated }}</p>
      <section><h2>{{ t.privacy1H }}</h2><p>{{ t.privacy1B }}</p></section>
      <section><h2>{{ t.privacy2H }}</h2><p>{{ t.privacy2B }}</p></section>
      <section><h2>{{ t.privacy3H }}</h2><p>{{ t.privacy3B }}</p></section>
    </template>

    <template v-else-if="page === 'terms'">
      <h1>{{ t.termsTitle }}</h1>
      <p class="legal-updated">{{ t.termsUpdated }}</p>
      <section><h2>{{ t.terms1H }}</h2><p>{{ t.terms1B }}</p></section>
      <section><h2>{{ t.terms2H }}</h2><p>{{ t.terms2B }}</p></section>
      <section><h2>{{ t.terms3H }}</h2><p>{{ t.terms3B }}</p></section>
    </template>

    <template v-else>
      <h1>{{ t.helpTitle }}</h1>
      <p class="legal-updated">{{ t.helpIntro }}</p>
      <section><h2>{{ t.faq1Q }}</h2><p>{{ t.faq1A }}</p></section>
      <section><h2>{{ t.faq2Q }}</h2><p>{{ t.faq2A }}</p></section>
      <section><h2>{{ t.faq3Q }}</h2><p>{{ t.faq3A }}</p></section>
      <section><h2>{{ t.faq4Q }}</h2><p>{{ t.faq4A }}</p></section>
      <section><h2>{{ t.faq5Q }}</h2><p>{{ t.faq5A }}</p></section>
      <p class="legal-contact" v-html="contactHtml"></p>
    </template>

    <nav class="legal-nav">
      <RouterLink to="/privacy">{{ t.privacyLink }}</RouterLink>
      <RouterLink to="/terms">{{ t.termsLink }}</RouterLink>
      <RouterLink to="/help">{{ t.helpLink }}</RouterLink>
      <RouterLink to="/sample">{{ t.sampleLink }}</RouterLink>
    </nav>
  </main>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from '../composables/useI18n.js'

const route = useRoute()
const { t } = useI18n()
const page = computed(() => route.meta.page || 'help')

// Turn the support address in the help contact line into a real mailto link.
const contactHtml = computed(() => {
  const esc = String(t.value.contactLine || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return esc.replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '<a href="mailto:$1">$1</a>')
})
</script>

<style scoped>
.legal { max-width: 720px; margin: 0 auto; padding: 32px 20px 64px; color: var(--text-primary); }
.legal-back { color: var(--amber-light); text-decoration: none; font-size: 0.85rem; }
.legal h1 { font-size: 1.8rem; letter-spacing: -0.02em; margin: 20px 0 6px; }
.legal-updated { color: var(--text-secondary); font-size: 0.82rem; margin-bottom: 28px; }
.legal section { margin-bottom: 24px; }
.legal h2 { font-size: 1.05rem; margin-bottom: 8px; }
.legal p { line-height: 1.7; color: var(--text-secondary); }
.legal-contact { border: 0.5px solid var(--border-hi); border-radius: var(--radius-md, 12px); padding: 16px; margin-top: 8px; }
.legal-nav { display: flex; gap: 18px; flex-wrap: wrap; margin-top: 40px; padding-top: 20px; border-top: 0.5px solid var(--border); }
.legal-nav a { color: var(--amber-light); text-decoration: none; font-size: 0.85rem; }
.legal-contact :deep(a) { color: var(--amber-light); }
@media (pointer: coarse) {
  .legal-back, .legal-nav a, .legal-contact :deep(a) { display: inline-flex; align-items: center; min-height: 40px; padding: 0 4px; }
  .legal-nav { gap: 8px 14px; }
}
</style>
