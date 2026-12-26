import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

vi.mock('../lib/supabase.js', () => {
  const chain = new Proxy({}, { get: (_, k) => k === 'then' ? (r) => r({ data: [], error: null }) : () => chain })
  return { sb: { from: () => chain, rpc: () => Promise.resolve({ data: [], error: null }), auth: {
    getSession: () => Promise.resolve({ data: { session: null } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  } } }
})

import FirstRunChecklist from '../components/FirstRunChecklist.vue'
import NextBestAction from '../components/NextBestAction.vue'
import AppSidebar from '../components/AppSidebar.vue'
import FollowSuggestions from '../components/FollowSuggestions.vue'
import { whiskies } from '../composables/useWhiskies.js'

describe('engagement components', () => {
  it('checklist shows its text and ticks steps from real data', async () => {
    whiskies.value = []
    const w = mount(FirstRunChecklist)
    expect(w.text()).toContain('Log your first dram')
    whiskies.value = [{ id: 1, name: 'A', list: 'journal' }]
    await flushPromises()
    expect(w.findAll('.checklist-step--done')).toHaveLength(1)
  })
  it('next best action has copy and a button label', () => {
    whiskies.value = [{ id: 1, name: 'A', list: 'journal' }]
    const w = mount(NextBestAction)
    expect(w.text()).toContain('Rate it')
  })
  it('sidebar and suggestions render without errors', async () => {
    const errors = vi.spyOn(console, 'error')
    mount(AppSidebar, { props: { activeList: 'journal' } })
    mount(FollowSuggestions)
    await flushPromises()
    expect(errors).not.toHaveBeenCalled()
  })
})
