import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

// WhiskyModal reads the picked catalogue entry from useCatalogue().getById()
// when editing an existing record. Mock it so the tests never touch the network.
const mockGetById = vi.fn()
vi.mock('../composables/useCatalogue.js', () => ({
  useCatalogue: () => ({
    results: { value: [] },
    searching: { value: false },
    searchError: { value: false },
    debouncedSearch: vi.fn(),
    search: vi.fn(),
    clear: vi.fn(),
    getById: mockGetById,
  }),
  cleanSearchQuery: (s) => s,
}))

const base = {
  id: 'w1',
  name: 'Bruichladdich Classic Laddie',
  distillery: 'Bruichladdich',
  origin: 'Scotland',
  region: 'Islay',
  type: 'scotch',
  age: '',
  price: '€60–€80',
  nose: 'pear, vanilla, sea spray, clove',
  palate: 'malt, apple, honey',
  list: 'journal',
  dulzor: 4, ahumado: 0, cuerpo: 3, frutado: 5, especiado: 3,
}

async function getMod() {
  return (await import('../components/WhiskyModal.vue')).default
}

describe('WhiskyModal', () => {
  beforeEach(() => {
    localStorage.setItem('dj_locale', 'en')
    vi.clearAllMocks()
    mockGetById.mockResolvedValue(null)
  })

  it('renders the form for a manual entry with no catalogue pick', async () => {
    const comp = await getMod()
    const wrapper = mount(comp, {
      props: { editing: { ...base, catalogue_id: null }, list: 'journal' },
    })
    await flushPromises()

    expect(wrapper.find('#wm-name').exists()).toBe(true)
    // Regression: the distillery row used to be rendered twice.
    expect(wrapper.findAll('#wm-distillery')).toHaveLength(1)
  })

  it('falls back to the form when the catalogue lookup returns nothing', async () => {
    // Regression: a null catalogue entry crashed the render with
    // "Cannot read properties of null (reading 'flavor_method')".
    const comp = await getMod()
    const wrapper = mount(comp, {
      props: { editing: { ...base, catalogue_id: 'c1' }, list: 'journal' },
    })
    await flushPromises()

    expect(wrapper.find('#wm-name').exists()).toBe(true)
    expect(wrapper.find('.catalogue-locked-card').exists()).toBe(false)
  })

  it('renders the flavour provenance only when the entry has web-researched sources', async () => {
    mockGetById.mockResolvedValue({
      ...base,
      id: 'c1',
      country: 'Scotland',
      abv: '50%',
      price_band: '€60–€80',
      flavor_method: 'web-research',
      flavor_sources: [{ url: 'https://example.test/a', title: 'A source' }],
      flavor_researched_at: '2026-10-16T07:17:34.842+00:00',
    })
    const comp = await getMod()
    const wrapper = mount(comp, {
      props: { editing: { ...base, catalogue_id: 'c1' }, list: 'journal' },
    })
    await flushPromises()

    expect(wrapper.find('.flavor-provenance').exists()).toBe(true)
  })

  it('renders view mode with the whisky details', async () => {
    const comp = await getMod()
    const wrapper = mount(comp, {
      props: { editing: base, list: 'journal', viewMode: true },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Bruichladdich Classic Laddie')
    expect(wrapper.text()).toContain('Islay')
  })
})
