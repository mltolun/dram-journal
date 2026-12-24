<template>
  <div class="modal-backdrop open" ref="backdropEl" role="dialog" aria-modal="true" :aria-label="modalAriaLabel" @click.self="requestClose">

      <!-- ── QUICK-LOG OVERLAY ── -->
      <Teleport to="body">
        <Transition name="quicklog">
          <div v-if="quickLogOverlayOpen" ref="quicklogEl" class="quicklog-backdrop" role="dialog" aria-modal="true" :aria-label="t.logNewDram" @click.self="closeQuickLog">
            <div class="quicklog-card">
              <div class="quicklog-header">
                <GlassWaterIcon :size="18" aria-hidden="true" />
                <span class="quicklog-title">{{ t.logNewDram }}</span>
                <button class="quicklog-close" :aria-label="t.close" @click="closeQuickLog"><XIcon :size="16" aria-hidden="true" /></button>
              </div>

              <div class="quicklog-whisky-name">{{ props.editing?.name }}</div>

              <div class="quicklog-form">
                <div class="quicklog-field">
                  <label for="ql-dram-date">{{ t.dramDate }}</label>
                  <input id="ql-dram-date" type="date" v-model="dramForm.tasted_at">
                </div>

                <div class="quicklog-field">
                  <label id="ql-rating-lbl">{{ t.rating }}</label>
                  <div class="star-picker quicklog-stars" role="group" aria-labelledby="ql-rating-lbl">
                    <button
                      v-for="n in 5"
                      :key="n"
                      type="button"
                      class="star-btn"
                      :class="{ filled: n <= dramForm.rating }"
                      @click="dramForm.rating = dramForm.rating === n ? 0 : n"
                      :aria-label="t.rateN(n)"
                      :aria-pressed="dramForm.rating === n"
                      :title="t.rateN(n)"
                    ><StarIcon :size="18" /></button>
                    <button v-if="dramForm.rating" type="button" class="star-clear" :aria-label="t.clearRating" @click="dramForm.rating = 0"><XIcon :size="11" /></button>
                  </div>
                  <span v-if="previousRating" class="quicklog-prev-rating">
                    {{ t.lastDram || 'Last' }}: <StarIcon :size="11" v-for="s in 5" :key="s" :class="{ filled: s <= previousRating }" />
                  </span>
                </div>

                <div class="quicklog-field">
                  <label for="ql-dram-notes">{{ t.dramNotes }}</label>
                  <textarea id="ql-dram-notes" v-model="dramForm.notes" :placeholder="t.dramNotesPlaceholder" rows="3"></textarea>
                </div>
              </div>

              <div class="quicklog-actions">
                <button class="btn-save quicklog-save" :disabled="dramSaving" @click="saveDramFromQuickLog">
                  <CheckIcon v-if="!dramSaving" :size="15" /> {{ dramSaving ? t.saving : t.saveDram }}
                </button>
                <button class="quicklog-fill-full" @click="fillForm">
                  {{ t.fillDetails || 'Fill in details' }}
                </button>
              </div>
            </div>
          </div>
        </Transition>
      </Teleport>

      <div class="modal">
      <div class="modal-header">
        <div class="modal-title" v-if="isViewMode">
          <span>{{ editing?.name }}</span>
        </div>
        <div class="modal-title" v-else-if="!editing">
          {{ list === 'wishlist' ? t.addToWishlist : t.addToJournal }}
        </div>
        <div class="modal-title" v-else>{{ t.edit }} <span>{{ editing.name }}</span></div>
        <button class="modal-close" :aria-label="t.close" @click="requestClose"><XIcon :size="18" /></button>
      </div>

      <!-- ── VIEW MODE ── -->
      <template v-if="isViewMode"><div class="view-mode-body">

        <div :class="isJournal && form.photo_url ? 'view-layout-split' : ''">

          <!-- Left: photo -->
          <div v-if="isJournal && form.photo_url" class="view-photo-col">
            <button type="button" class="view-photo-btn" :aria-label="t.zoomPhoto" @click="lightboxOpen = true">
              <img :src="form.photo_url" class="view-photo" :alt="form.name">
            </button>
          </div>

          <!-- Right (or full-width if no photo): details -->
          <div class="view-details-col">
            <div class="view-grid-2">
              <div class="view-field" v-if="form.distillery">
                <div class="view-label">{{ t.distillery }}</div>
                <div class="view-value">{{ form.distillery }}</div>
              </div>
              <div class="view-field" v-if="form.origin">
                <div class="view-label">{{ t.country }}</div>
                <div class="view-value">{{ form.origin }}</div>
              </div>
              <div class="view-field" v-if="form.region">
                <div class="view-label">{{ t.region }}</div>
                <div class="view-value">{{ form.region }}</div>
              </div>
              <div class="view-field">
                <div class="view-label">{{ t.ageMaturation }}</div>
                <div class="view-value">{{ form.age || 'NAS' }}</div>
              </div>
              <div class="view-field" v-if="form.abv">
                <div class="view-label">{{ t.abv }}</div>
                <div class="view-value">{{ form.abv }}</div>
              </div>
            </div>

            <div class="view-grid-2">
              <div class="view-field" v-if="form.type">
                <div class="view-label">{{ t.style }}</div>
                <div class="view-value">
                  <span class="wcard-type" :class="`type-${form.type}`">{{ t.types[form.type] || form.type }}</span>
                </div>
              </div>
            </div>

            <div class="view-grid-2">
              <div class="view-field" v-if="form.price || cataloguePriceRange">
                <div class="view-label">{{ t.price }}</div>
                <div class="view-value">
                  <!-- Always show as tappable badge — label is price_band if available, else form.price -->
                  <button
                    class="price-range-btn"
                    :title="`${t.searchPrices}: ${form.name}`"
                    :aria-label="`${t.searchPrices}: ${form.name} (${t.opensNewTab})`"
                    @click.stop="openPriceSearch"
                  >
                    <span class="price-range-value">{{ cataloguePriceRange || form.price }}</span>
                    <span class="price-range-icon"><ShoppingCartIcon :size="12" /></span>
                  </button>
                </div>
              </div>
              <div class="view-field" v-if="isJournal && form.date">
                <div class="view-label">{{ t.tastingDate }}</div>
                <div class="view-value">{{ form.date }}</div>
              </div>
            </div>

            <div class="view-grid-2" v-if="isJournal">
              <div class="view-field" v-if="form.nose">
                <div class="view-label">{{ t.nose }}</div>
                <div class="view-value">{{ form.nose }}</div>
              </div>
              <div class="view-field" v-if="form.palate">
                <div class="view-label">{{ t.palate }}</div>
                <div class="view-value">{{ form.palate }}</div>
              </div>
            </div>
          </div>
        </div>

        <template v-if="isJournal">
          <div class="view-section-lbl">{{ t.flavourProfileView }}</div>
          <div v-for="a in ATTRS" :key="a" class="slider-row view-slider-row">
            <div class="slider-header">
              <span class="slider-lbl">{{ t.attrs[a] }}</span>
              <span class="slider-val">{{ form[a] }}</span>
            </div>
            <div class="view-bar-track">
              <div class="view-bar-fill" :style="{ width: (form[a] || 0) * 20 + '%' }"></div>
            </div>
          </div>

          <div class="view-field" v-if="form.rating">
            <div class="view-label">{{ t.rating }}</div>
            <div class="view-stars">
              <span v-for="n in 5" :key="n" class="view-star" :class="{ filled: n <= form.rating }"><StarIcon :size="12" /></span>
            </div>
          </div>
        </template>

        <div class="view-field" v-if="form.notes">
          <div class="view-label">{{ isJournal ? t.personalNotes : t.wishlistNotes }}</div>
          <div class="view-value view-notes">{{ form.notes }}</div>
        </div>

        <div v-if="isJournal" class="view-field view-bottle-row">
          <div class="view-label">{{ t.bottleCount }}</div>
          <div class="view-value view-bottle-val">
            <template v-if="form.bottle_count">
              <PackageIcon :size="13" /> × {{ form.bottle_count }}
              <span v-if="form.last_finished" class="view-bottle-date">· {{ t.lastFinished }}: {{ form.last_finished }}</span>
            </template>
            <template v-else>—</template>
          </div>
        </div>

        <div v-if="isJournal" class="dram-history-section">
          <div class="dram-history-header">
            <button
              type="button"
              class="dram-summary-toggle"
              :aria-expanded="dramSectionExpanded"
              aria-controls="dram-log-history"
              @click="dramSectionExpanded = !dramSectionExpanded"
            >
              <div class="dram-summary">
                <div class="view-label">{{ t.dramsLogged }}</div>
                <div class="view-value">
                  <GlassWaterIcon :size="13" aria-hidden="true" /> × {{ dramLogsLoading ? '…' : (dramLogsFailed ? '—' : (dramLogs.length || 1)) }}
                  <span v-if="dramLogs.length > 0 && dramLogs[0].tasted_at" class="view-bottle-date">· {{ t.lastDramLogged }}: {{ formatDate(dramLogs[0].tasted_at) }}</span>
                </div>
              </div>
              <ChevronDownIcon :size="16" aria-hidden="true" :style="{ transform: dramSectionExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }" />
            </button>
            <button class="btn-log-dram" :disabled="dramSaving" @click.stop="openDramLog">
              <PlusIcon :size="14" /> {{ t.logAnotherDram }}
            </button>
          </div>

          <div v-if="dramLogsFailed" class="dram-history-error" role="alert">
            {{ t.loadFailed }}
            <button type="button" class="btn-retry" @click="loadDramHistory">{{ t.tryAgain }}</button>
          </div>

          <div v-if="dramLogOpen" class="dram-log-form">
            <div class="form-grid-2">
              <div class="form-row">
                <label for="dl-dram-date">{{ t.dramDate }}</label>
                <input id="dl-dram-date" type="date" v-model="dramForm.tasted_at">
              </div>
              <div class="form-row">
                <label id="dl-rating-lbl">{{ t.rating }}</label>
                <div class="star-picker" role="group" aria-labelledby="dl-rating-lbl">
                  <button
                    v-for="n in 5"
                    :key="n"
                    type="button"
                    class="star-btn"
                    :class="{ filled: n <= dramForm.rating }"
                    @click="dramForm.rating = dramForm.rating === n ? 0 : n"
                    :aria-label="t.rateN(n)"
                    :aria-pressed="dramForm.rating === n"
                    :title="t.rateN(n)"
                  ><StarIcon :size="14" /></button>
                  <button v-if="dramForm.rating" type="button" class="star-clear" :aria-label="t.clearRating" @click="dramForm.rating = 0"><XIcon :size="10" /></button>
                </div>
              </div>
            </div>
            <div class="form-row">
              <label for="dl-dram-notes">{{ t.dramNotes }}</label>
              <textarea id="dl-dram-notes" v-model="dramForm.notes" :placeholder="t.dramNotesPlaceholder" rows="2"></textarea>
            </div>
            <div class="modal-actions modal-actions--dram">
              <button class="btn-save" :disabled="dramSaving" @click="saveDram">
                <CheckIcon v-if="!dramSaving" :size="14" /> {{ dramSaving ? t.saving : t.saveDram }}
              </button>
              <button class="btn-cancel" :disabled="dramSaving" @click="dramLogOpen = false">{{ t.cancel }}</button>
            </div>
          </div>

          <div v-if="dramSectionExpanded && dramLogs.length > 0" id="dram-log-history" class="dram-log-table">
            <div class="dram-log-row dram-log-header-row">
              <div class="dram-log-cell">{{ t.dramDate }}</div>
              <div class="dram-log-cell">{{ t.rating }}</div>
              <div class="dram-log-cell">{{ t.dramNotes }}</div>
            </div>
            <div v-for="log in dramLogs" :key="log.id" class="dram-log-row">
              <div class="dram-log-cell">{{ formatDate(log.tasted_at) }}</div>
              <div class="dram-log-cell">
                <span v-if="log.rating">
                  <StarIcon :size="11" v-for="s in 5" :key="s" :class="{ filled: s <= log.rating }" />
                </span>
                <span v-else>—</span>
              </div>
              <div class="dram-log-cell">{{ log.notes || '—' }}</div>
            </div>
          </div>
        </div>

        <BottleKindred v-if="props.editing" :whisky="props.editing" />

        <div class="modal-actions">
          <button class="btn-save" :disabled="editLoading" @click="emit('share', props.editing || form)">
            <Share2Icon :size="14" aria-hidden="true" /> {{ t.share }}
          </button>
          <button class="btn-cancel" :disabled="editLoading" @click="switchToEdit"><PencilIcon :size="14" aria-hidden="true" /> {{ t.editBtn }}</button>
          <button class="btn-cancel" @click="requestClose">{{ t.close }}</button>
        </div>

        <!-- Lightbox -->
        <Teleport to="body">
          <div v-if="lightboxOpen" ref="lightboxEl" class="lightbox" role="dialog" :aria-label="t.zoomPhoto" aria-modal="true" @click="lightboxOpen = false">
            <div class="lightbox-inner" @click.stop>
              <button class="lightbox-close" :aria-label="t.close" @click="lightboxOpen = false"><XIcon :size="16" /></button>
              <img :src="form.photo_url" :alt="form.name" class="lightbox-img">
            </div>
          </div>
        </Teleport>
        </div>
      </template>

      <!-- ── SCAN MATCH STEP — shown when opened via bottle scan ── -->
      <template v-else-if="scanMode && !cataloguePicked">
        <div class="scan-match-header">
          <div class="scan-match-label">{{ t.scanMatchLabel || 'Is this the whisky?' }}</div>
          <div class="scan-match-name">{{ form.name }}</div>
          <div v-if="form.distillery" class="scan-match-sub">{{ form.distillery }}</div>
        </div>

        <div v-if="scanSearching" class="cs-state" role="status">{{ t.searching || 'Searching…' }}</div>

        <template v-else>
          <!-- Catalogue matches found -->
          <div v-if="scanResults.length" class="cs-results scan-results">
            <div class="scan-match-hint">{{ t.scanMatchHint || 'Select the matching bottle from the catalogue:' }}</div>
            <button
              v-for="item in scanResults"
              :key="item.id"
              type="button"
              class="cs-item"
              :class="{ 'cs-item--owned': ownedByCatalogueId[item.id] }"
              @click="ownedByCatalogueId[item.id] ? (scanMode = false, emit('log-existing', ownedByCatalogueId[item.id])) : (onCataloguePick(item), scanMode = false)"
            >
              <div class="cs-thumb">
                <img v-if="item.photo_url" :src="item.photo_url" alt="" class="cs-img" loading="lazy" decoding="async">
                <div v-else class="cs-img-placeholder"><GlassWaterIcon :size="32" /></div>
              </div>
              <div class="cs-info">
                <div class="cs-name">{{ item.name }}</div>
                <div class="cs-meta">
                  <span v-if="item.distillery">{{ item.distillery }}</span>
                  <span v-if="item.country" class="cs-dot">· {{ item.country }}</span>
                  <span v-if="item.type" class="cs-badge" :class="`type-${item.type}`">{{ t.types?.[item.type] }}</span>
                </div>
                <div class="cs-sub" v-if="item.age || item.abv">
                  <span v-if="item.age">{{ item.age }}</span>
                  <span v-if="item.age && item.abv" class="cs-dot">·</span>
                  <span v-if="item.abv">{{ item.abv }}</span>
                </div>
                <div v-if="ownedByCatalogueId[item.id]" class="cs-owned">
                  {{ ownedByCatalogueId[item.id].list === 'wishlist' ? t.csInWishlist : t.csInJournal }}
                </div>
              </div>
              <span class="cs-arrow" aria-hidden="true">›</span>
            </button>
          </div>

          <div v-else class="cs-state cs-empty" role="status">
            {{ t.scanNoMatch || 'No catalogue match found.' }}
          </div>

          <!-- Always offer manual fallback -->
          <div class="cs-manual">
            <span class="cs-manual-label">{{ t.scanNoneOfThese || 'None of these?' }}</span>
            <button type="button" class="cs-manual-btn" @click="dismissScanResults">
              {{ t.scanUseScanned || 'Use scanned data' }}
            </button>
          </div>
        </template>
      </template>

      <!-- ── CATALOGUE SEARCH STEP (new journal entry only) ── -->
      <template v-else-if="!cataloguePicked && !manualMode && !editLoading">
        <CatalogueSearch @pick="onCataloguePick" @manual="onManual" @existing="w => emit('log-existing', w)" />
      </template>

      <!-- Loading catalogue entry for existing record -->
      <template v-else-if="editLoading">
        <div class="cs-state" role="status">{{ t.searching || 'Loading…' }}</div>
      </template>

      <!-- ── ADD / EDIT MODE ── -->
      <template v-else>
        <div v-if="!cataloguePicked" class="form-row">
          <label for="wm-name">{{ t.name }} <span class="required-mark" aria-hidden="true">*</span></label>
          <input id="wm-name" type="text" v-model="form.name" :placeholder="t.namePlaceholder" :aria-invalid="!!nameError" aria-describedby="wm-name-error" @input="nameError = ''">
          <p v-if="nameError" id="wm-name-error" class="field-error" role="alert">{{ nameError }}</p>
        </div>

        <div v-if="!cataloguePicked" class="form-row">
          <label for="wm-distillery">{{ t.distillery }}</label>
          <input id="wm-distillery" type="text" v-model="form.distillery" :placeholder="t.distilleryPlaceholder" autocomplete="organization">
        </div>

        <div v-if="isJournal && !cataloguePicked" class="form-row">
          <label>{{ t.photo }}</label>
          <PhotoUpload
            :preview-src="previewUrl"
            :kb="compressedKb"
            @picked="onPhotoSelected"
            @remove="onPhotoRemove"
          />
        </div>

        <div class="form-grid-2">
          <div class="form-row">
            <label for="wm-origin">
              {{ t.country }}
              <span v-if="cataloguePicked && form.origin !== (cataloguePicked.country || '')" class="override-badge">
                {{ t.yourValue }} · <button type="button" class="reset-btn" :aria-label="t.resetToCatalogue" @click="form.origin = cataloguePicked.country || ''">↺</button>
              </span>
            </label>
            <input id="wm-origin" type="text" v-model="form.origin" :placeholder="t.countryPlaceholder">
          </div>
          <div class="form-row">
            <label for="wm-region">
              {{ t.region }}
              <span v-if="cataloguePicked && form.region !== (cataloguePicked.region || '')" class="override-badge">
                {{ t.yourValue }} · <button type="button" class="reset-btn" :aria-label="t.resetToCatalogue" @click="form.region = cataloguePicked.region || ''">↺</button>
              </span>
            </label>
            <Autocomplete id="wm-region" v-model="form.region" category="region" :placeholder="t.regionPlaceholder" />
          </div>
          <div class="form-row">
            <label for="wm-age">
              {{ t.ageMaturation }}
              <span v-if="cataloguePicked && form.age !== (cataloguePicked.age || '')" class="override-badge">
                {{ t.yourValue }} · <button type="button" class="reset-btn" :aria-label="t.resetToCatalogue" @click="form.age = cataloguePicked.age || ''">↺</button>
              </span>
            </label>
            <input id="wm-age" type="text" v-model="form.age" :placeholder="t.agePlaceholder">
          </div>
        </div>

        <div class="form-grid-2">
          <div v-if="!cataloguePicked" class="form-row">
            <label for="wm-type">{{ t.style }}</label>
            <select id="wm-type" v-model="form.type">
              <option value="scotch">{{ t.scotch }}</option>
              <option value="irish">{{ t.irish }}</option>
              <option value="bourbon">{{ t.bourbon }}</option>
              <option value="japanese">{{ t.japanese }}</option>
              <option value="other">{{ t.other }}</option>
            </select>
          </div>
          <div class="form-row">
            <label for="wm-price">
              {{ t.price }}
              <span v-if="cataloguePicked && form.price !== (cataloguePicked.price_band || '')" class="override-badge">
                {{ t.yourValue }} · <button type="button" class="reset-btn" :aria-label="t.resetToCatalogue" @click="form.price = cataloguePicked.price_band || ''">↺</button>
              </span>
            </label>
            <input id="wm-price" type="text" v-model="form.price" :placeholder="t.pricePlaceholder">
          </div>
          <div v-if="!cataloguePicked" class="form-row">
            <label for="wm-abv">{{ t.abv }}</label>
            <input id="wm-abv" type="text" inputmode="decimal" v-model="form.abv" placeholder="46%">
          </div>
          <div v-if="isJournal" class="form-row">
            <label for="wm-date">{{ t.tastingDate }}</label>
            <input id="wm-date" type="date" v-model="form.date">
          </div>
        </div>

        <!-- Bottle counter — edit mode, journal only -->
        <div v-if="isJournal && editing" class="form-grid-2">
          <div class="form-row">
            <label for="wm-bottles">{{ t.bottleCount }}</label>
            <input id="wm-bottles" type="number" v-model.number="form.bottle_count" min="1" step="1">
          </div>
          <div class="form-row">
            <label for="wm-last-finished">{{ t.lastFinished }}</label>
            <input id="wm-last-finished" type="date" v-model="form.last_finished">
          </div>
        </div>

        <!-- Catalogue locked fields — shown when picked from catalogue -->
        <div v-if="cataloguePicked" class="catalogue-locked-card">
          <div class="catalogue-locked-thumb">
            <img v-if="cataloguePicked.photo_url" :src="cataloguePicked.photo_url" :alt="cataloguePicked.name" class="catalogue-locked-img">
            <div v-else class="catalogue-locked-placeholder"><GlassWaterIcon :size="32" /></div>
          </div>
          <div class="catalogue-locked-info">
            <div class="catalogue-locked-name">{{ cataloguePicked.name }}</div>
            <div class="catalogue-locked-meta">
              <span v-if="cataloguePicked.distillery">{{ cataloguePicked.distillery }}</span>
              <span v-if="cataloguePicked.country"> · {{ cataloguePicked.country }}</span>
              <span v-if="cataloguePicked.region"> · {{ cataloguePicked.region }}</span>
            </div>
            <div class="catalogue-locked-sub">
              <span v-if="cataloguePicked.type" class="cs-badge" :class="`type-${cataloguePicked.type}`">{{ t.types?.[cataloguePicked.type] }}</span>
              <span v-if="cataloguePicked.age"> · {{ cataloguePicked.age }}</span>
              <span v-if="cataloguePicked.abv"> · {{ cataloguePicked.abv }}</span>
            </div>
          </div>
          <button type="button" class="catalogue-locked-change" :aria-label="t.changeWhisky" :title="t.changeWhisky" @click="cataloguePicked = null">↩</button>
        </div>
        <p v-if="cataloguePicked" class="catalogue-locked-hint">{{ t.catalogueLockedHint }}</p>
        <div v-if="cataloguePicked?.flavor_method === 'web-research'" class="flavor-provenance">
          <span>{{ t.profileResearched(formatDate(cataloguePicked.flavor_researched_at), (cataloguePicked.flavor_sources || []).length) }}</span>
          <a v-for="(src, i) in (cataloguePicked.flavor_sources || []).slice(0, 3)" :key="i" :href="src.url" target="_blank" rel="noopener">{{ src.title || src.url }}</a>
          <button type="button" class="profile-wrong-btn" @click="reportProfileWrong">{{ t.profileWrong }}</button>
        </div>

        <!-- Tasting fields only for journal -->
        <template v-if="isJournal">
          <div class="form-section-lbl">{{ t.flavourProfile }}</div>
          <div v-for="a in ATTRS" :key="a" class="slider-row">
            <div class="slider-header">
              <span class="slider-lbl">{{ t.attrs[a] }}</span>
              <span
                v-if="cataloguePicked && form[a] !== cataloguePicked[a]"
                class="override-badge"
                :title="t.yourOverride || 'Your override'"
              >{{ t.yourValue }}</span>
              <span class="slider-val">{{ form[a] }}</span>
            </div>
            <input type="range" min="0" max="5" step="1" v-model.number="form[a]" :aria-label="t.attrs[a]">
          </div>
          <div class="form-row">
            <label for="wm-nose">{{ t.nose }}
              <span v-if="cataloguePicked && form.nose !== cataloguePicked.nose && form.nose" class="override-badge">{{ t.yourValue }}</span>
            </label>
            <input id="wm-nose" type="text" v-model="form.nose" :placeholder="t.nosePlaceholder">
          </div>
          <div class="form-row">
            <label for="wm-palate">{{ t.palate }}
              <span v-if="cataloguePicked && form.palate !== cataloguePicked.palate && form.palate" class="override-badge">{{ t.yourValue }}</span>
            </label>
            <input id="wm-palate" type="text" v-model="form.palate" :placeholder="t.palatePlaceholder">
          </div>
        </template>

        <div v-if="isJournal" class="form-row">
          <label id="wm-rating-lbl">{{ t.rating }}</label>
          <div class="star-picker" role="group" aria-labelledby="wm-rating-lbl">
            <button
              v-for="n in 5" :key="n"
              type="button"
              class="star-btn"
              :class="{ filled: n <= form.rating }"
              @click="form.rating = form.rating === n ? 0 : n"
              :aria-label="t.rateN(n)"
              :aria-pressed="form.rating === n"
              :title="t.rateN(n)"
            ><StarIcon :size="14" /></button>
            <button v-if="form.rating" type="button" class="star-clear" :aria-label="t.clearRating" @click="form.rating = 0"><XIcon :size="10" /></button>
          </div>
        </div>

        <div class="form-row">
          <label for="wm-notes">{{ isJournal ? t.personalNotes : t.wishlistNotes }}</label>
          <textarea id="wm-notes" v-model="form.notes" :placeholder="isJournal ? t.notesPlaceholder : t.wishlistNotesPlaceholder"></textarea>
        </div>

        <div v-if="(cataloguePicked || manualMode || editing) && !scanMode" class="modal-actions">
          <button class="btn-save" :disabled="saving" @click="save">
            <CheckIcon v-if="!saving" :size="14" /> {{ saving ? t.saving : (editing ? t.saveChanges : (isJournal ? t.addToJournalBtn : t.addToWishlistBtn)) }}
          </button>
          <button class="btn-cancel" @click="requestClose">{{ t.cancel }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { storage } from '../lib/storage.js'
import { ref, reactive, computed, onMounted, watch, nextTick } from 'vue'
import { X as XIcon, Pencil as PencilIcon, Check as CheckIcon, GlassWater as GlassWaterIcon, ShoppingCart as ShoppingCartIcon, Star as StarIcon, Package as PackageIcon, Share2 as Share2Icon, Plus as PlusIcon, ChevronDown as ChevronDownIcon } from 'lucide-vue-next'
import { useWhiskies, localDateISO } from '../composables/useWhiskies.js'
import { useFeatureRequests } from '../composables/useFeatureRequests.js'
import { usePhoto } from '../composables/usePhoto.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog, focusFirstIn } from '../composables/useDialog.js'
import { useConfirm } from '../composables/useConfirm.js'
import { track } from '../lib/analytics.js'
import CatalogueSearch from './CatalogueSearch.vue'
import { useCatalogue, cleanSearchQuery } from '../composables/useCatalogue.js'
import { ATTRS, DEFAULTS, TYPE_LABELS } from '../lib/constants.js'
import { compressImage } from '../utils/compressImage.js'
import Autocomplete from './Autocomplete.vue'
import PhotoUpload  from './PhotoUpload.vue'
import BottleKindred from './BottleKindred.vue'

const props = defineProps({
  editing: Object,
  prefill: Object,
  list: { type: String, default: 'journal' },
  viewMode: { type: Boolean, default: false },
  quickLog: { type: Boolean, default: false },
})
const emit  = defineEmits(['saved', 'close', 'share', 'log-existing'])

const { insertWhisky, updateWhisky, logDram, getDramLogs, whiskies } = useWhiskies()
// Catalogue entries the user already owns, so scan matches offer "log another
// dram" instead of failing as a duplicate after the form is filled.
const ownedByCatalogueId = computed(() => {
  const map = {}
  for (const w of whiskies.value) {
    if (w.catalogue_id && w.list !== 'trash') map[w.catalogue_id] = w
  }
  return map
})
const { pendingBlob, previewUrl, compressedKb, clearPhoto, loadExisting, uploadPhoto } = usePhoto()
const { toast } = useToast()
const { t } = useI18n()
const { confirmAction } = useConfirm()

const saving       = ref(false)
const nameError    = ref('')
const dramSaving   = ref(false)
const inViewMode   = ref(props.viewMode)
const lightboxOpen = ref(false)
const editLoading  = ref(false)  // true while fetching catalogue entry on mount
const cataloguePicked = ref(null)
const manualMode      = ref(false)
const scanMode        = ref(false)
const dramLogOpen        = ref(false)
const dramLogs           = ref([])
const dramLogsLoading    = ref(false)
const dramLogsFailed     = ref(false)
const dramSectionExpanded = ref(false)

const backdropEl = ref(null)
const quicklogEl = ref(null)
const lightboxEl = ref(null)

const isViewMode = computed(() => inViewMode.value)
const isJournal = computed(() => (props.editing?.list || props.list) === 'journal')
const quickLogOverlayOpen = computed(() => props.quickLog && dramLogOpen.value && props.editing?.id != null)

const modalAriaLabel = computed(() =>
  inViewMode.value
    ? (props.editing?.name || '')
    : (props.editing ? `${t.value.edit} ${props.editing.name}` : (props.list === 'wishlist' ? t.value.addToWishlist : t.value.addToJournal))
)

// Escape / focus handling — topmost layer wins (lightbox > quick-log > modal)
function topOverlayEl() {
  if (lightboxOpen.value) return lightboxEl.value
  if (quickLogOverlayOpen.value) return quicklogEl.value
  return backdropEl.value
}
function onDialogEscape() {
  if (lightboxOpen.value) { lightboxOpen.value = false; return }
  if (quickLogOverlayOpen.value) { closeQuickLog(); return }
  requestClose()
}
useDialog(topOverlayEl, { onClose: onDialogEscape })

// Snapshot of the form as loaded, so we can warn about unsaved changes
let initialFormJson = null

function isFormDirty() {
  if (inViewMode.value) return false
  if (!initialFormJson) return false
  return JSON.stringify(form) !== initialFormJson
}

async function requestClose() {
  if (isFormDirty() && !(await confirmAction({ message: t.value.discardChanges, confirmLabel: t.value.confirm }))) return
  emit('close')
}

const previousRating = computed(() => {
  if (dramLogs.value.length > 0 && dramLogs.value[0].rating) {
    return dramLogs.value[0].rating
  }
  return null
})

// Price range from catalogue entry — shown in view mode as a tappable badge
const cataloguePriceRange = computed(() => cataloguePicked.value?.price_band || null)

function openPriceSearch() {
  const name       = (cataloguePicked.value?.name       || form.name       || '').trim()
  const distillery = (cataloguePicked.value?.distillery || form.distillery || '').trim()

  // Only append distillery if it isn't already part of the name (avoids "Deanston Virgin Oak Deanston")
  const nameIncludesDistillery = distillery && name.toLowerCase().includes(distillery.toLowerCase())
  const query = nameIncludesDistillery ? name : [name, distillery].filter(Boolean).join(' ')

  if (!query) return

  // udm=28 = Google Products tab (better retailer coverage than tbm=shop / Shopping tab)
  const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=28`
  window.open(url, '_blank', 'noopener,noreferrer')
}

function switchToEdit() {
  inViewMode.value = false
  // The Edit button that had focus is unmounted by the switch — move focus
  // into the form instead of letting it fall back to <body>.
  nextTick(() => focusFirstIn(backdropEl.value))
}

function openDramLog() {
  dramLogOpen.value = true
  if (!dramForm.tasted_at) {
    dramForm.tasted_at = localDateISO()
  }
  nextTick(() => {
    const root = quickLogOverlayOpen.value ? quicklogEl.value : backdropEl.value
    root?.querySelector('#ql-dram-date, #dl-dram-date, input, textarea, select')?.focus()
  })
}

async function loadDramHistory() {
  if (!props.editing?.id) { dramLogs.value = []; return }
  dramLogsLoading.value = true
  dramLogsFailed.value = false
  try {
    dramLogs.value = await getDramLogs(props.editing.id)
  } catch (e) {
    console.error('load dram logs failed:', e)
    dramLogsFailed.value = true
    dramLogs.value = []
  } finally {
    dramLogsLoading.value = false
  }
}

function closeQuickLog() {
  dramLogOpen.value = false
}

function fillForm() {
  inViewMode.value = false
  dramLogOpen.value = false
}

function restoreDraft() {
  if (!props.editing?.id) return
  const raw = storage.get(`dram-draft-${props.editing.id}`)
  if (raw) {
    try {
      const draft = JSON.parse(raw)
      if (draft.tasted_at) dramForm.tasted_at = draft.tasted_at
      if (draft.rating != null) dramForm.rating = draft.rating
      if (draft.notes) dramForm.notes = draft.notes
    } catch { /* ignore corrupt data */ }
  }
}

function formatDate(dateStr) {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

const catalogueSearch = useCatalogue()
const scanResults     = ref([])   // catalogue matches for the scanned whisky
const scanSearching   = ref(false)

const form = reactive({
  name: '', distillery: '', origin: '', region: '', type: 'scotch', age: '', abv: '',
  price: '', date: localDateISO(),
  nose: '', palate: '', notes: '', rating: 0,
  bottle_count: null, last_finished: null,
  ...Object.fromEntries(ATTRS.map(a => [a, DEFAULTS[a]])),
})

const dramForm = reactive({
  tasted_at: localDateISO(),
  rating: 0,
  notes: '',
})

onMounted(async () => {
  if (props.editing) {
    Object.assign(form, props.editing)
    loadExisting(props.editing.photo_url || null)

    if (props.editing.catalogue_id) {
      editLoading.value = true
      try {
        const entry = await catalogueSearch.getById(props.editing.catalogue_id)
        if (entry) cataloguePicked.value = entry
        else manualMode.value = true   // catalogue unreachable → keep the form usable
      } catch {
        manualMode.value = true
      } finally {
        editLoading.value = false
      }
    } else {
      manualMode.value = true
    }
  } else {
    clearPhoto()
    if (props.prefill) {
      const { __scanFile, ...prefillFields } = props.prefill
      Object.assign(form, prefillFields)
      if (__scanFile) onPhotoSelected(__scanFile)

      // Use name only — distillery is usually already in the scanned name
      const raw = props.prefill.name || ''
      const q   = cleanSearchQuery(raw) || raw
      if (q.trim().length >= 2) {
        scanMode.value      = true
        scanSearching.value = true
        try {
          await catalogueSearch.search(q)
          scanResults.value = catalogueSearch.results.value
        } finally {
          scanSearching.value = false
        }
      }
    }
  }
  dramLogOpen.value = !!props.quickLog

  // Quick-log opens straight into a nested overlay: put focus in its first
  // field immediately (not after the dram-history request resolves), otherwise
  // focus sits on a control behind the overlay while the network is slow.
  if (quickLogOverlayOpen.value) {
    await nextTick()
    quicklogEl.value?.querySelector('input, textarea, select')?.focus()
    restoreDraft()
  } else if (props.editing?.id && props.quickLog) {
    restoreDraft()
  }

  initialFormJson = JSON.stringify(form)

  if (props.editing?.id && (props.editing?.list || props.list) === 'journal') {
    await loadDramHistory()
  }
})

watch(() => props.editing, (newVal, oldVal) => {
  if (newVal && newVal.id !== oldVal?.id) {
    Object.assign(form, newVal)
    loadExisting(newVal.photo_url || null)
    if (newVal.id && (newVal.list || props.list) === 'journal') {
      loadDramHistory()
    }
  }
}, { deep: false })

watch(dramForm, (val) => {
  if (props.editing?.id) {
    storage.set(`dram-draft-${props.editing.id}`, JSON.stringify({
      tasted_at: val.tasted_at,
      rating: val.rating,
      notes: val.notes,
    }))
  }
}, { deep: true })

async function saveDram() {
  if (!props.editing?.id) return
  dramSaving.value = true
  try {
    // Today → the actual moment; a back-dated dram → local noon on that day.
    const tastedAt = !dramForm.tasted_at || dramForm.tasted_at === localDateISO()
      ? new Date().toISOString()
      : new Date(`${dramForm.tasted_at}T12:00:00`).toISOString()
    await logDram({
      whisky: props.editing,
      tastedAt,
      rating: dramForm.rating || null,
      notes: dramForm.notes?.trim() || null,
    })

    storage.remove(`dram-draft-${props.editing.id}`)

    toast(t.value.dramLogged(form.name))
    dramLogOpen.value = false
    dramForm.tasted_at = localDateISO()
    dramForm.rating = 0
    dramForm.notes = ''
    await loadDramHistory()
    // Quick-log was opened from a card's "+ Log dram" button: the user asked
    // for a quick log, not to be left inside the full edit/view modal.
    if (props.quickLog) emit('close')
  } catch (e) {
    console.error('saveDram failed:', e)
    toast('⚠ ' + saveErrorMessage(e))
  } finally {
    dramSaving.value = false
  }
}

function saveErrorMessage(e) {
  const msg = String(e?.message || '').toLowerCase()
  if (e?.code === 'timeout' || msg.includes('timed out')) return t.value.requestTimedOut
  if (msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('network request failed')) return t.value.networkError
  return t.value.saveFailed
}

async function saveDramFromQuickLog() {
  await saveDram()
}

async function onPhotoSelected(file) {
  try {
    const { blob, dataUrl, kb } = await compressImage(file, 600, 0.78)
    pendingBlob.value  = blob
    previewUrl.value   = dataUrl
    compressedKb.value = kb
  } catch (e) {
    console.error('compressImage failed:', e)
    toast('⚠ ' + (e?.message || t.value.photoFailed))
  }
}

function onPhotoRemove() {
  clearPhoto()
}

async function reportProfileWrong() {
  if (!cataloguePicked.value) return
  try {
    await useFeatureRequests().submitRequest({
      title: `Flavour profile correction: ${cataloguePicked.value.name}`,
      description: `User flagged the catalogue flavour profile (method=${cataloguePicked.value.flavor_method || 'unknown'}, confidence=${cataloguePicked.value.flavor_confidence ?? 'n/a'}, researched=${cataloguePicked.value.flavor_researched_at || 'n/a'}). Current scores dulzor/ahumado/cuerpo/frutado/especiado: ${[cataloguePicked.value.dulzor, cataloguePicked.value.ahumado, cataloguePicked.value.cuerpo, cataloguePicked.value.frutado, cataloguePicked.value.especiado].join('/')}.`,
      impact: 'Catalogue data quality',
    })
    toast(t.value.profileWrongThanks)
  } catch (e) {
    console.error('profile correction failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

function dismissScanResults() {
  // User confirmed the scanned data is correct — use it as manual entry
  scanMode.value    = false
  scanResults.value = []
  manualMode.value  = true
}

// "Add manually" keeps what the user already typed in the search box.
function onManual(typed) {
  storage.set('dj_add_path', 'manual')
  track('add_path', { path: 'manual', surface: 'catalogue_step' })
  if (typed && !form.name) form.name = typed
  manualMode.value = true
  initialFormJson = JSON.stringify(form)
}

function onCataloguePick(entry) {
  cataloguePicked.value = entry

  // Pre-fill form with catalogue data — user can override tasting fields
  Object.assign(form, {
    name:       entry.name,
    distillery: entry.distillery || '',
    origin:     entry.country    || '',
    region:     entry.region     || '',
    type:       entry.type       || 'other',
    age:        entry.age        || '',
    price:      entry.price_band || '',
    nose:       entry.nose       || '',
    palate:     entry.palate     || '',
    ...Object.fromEntries(ATTRS.map(a => [a, entry[a] ?? DEFAULTS[a]])),
  })

  // Use catalogue photo
  if (entry.photo_url) loadExisting(entry.photo_url)

  // Picking a whisky isn't an edit: only warn about changes made after this.
  initialFormJson = JSON.stringify(form)
  nextTick(() => focusFirstIn(backdropEl.value))
}

async function save() {
  if (!form.name.trim()) {
    nameError.value = t.value.nameRequired
    await nextTick()
    document.getElementById('wm-name')?.focus()
    return
  }
  saving.value = true
  try {
    const recordId = props.editing?.id || Date.now()

    // Only upload a new photo for manual entries — catalogue entries use photo_url from catalogue
    let photo_url = cataloguePicked.value?.photo_url || null
    if (!cataloguePicked.value) {
      try {
        photo_url = await uploadPhoto(recordId)
      } catch (e) {
        toast(e.message)
        saving.value = false
        return
      }
    }

    // eslint-disable-next-line no-unused-vars
    const { catalogue, ...formData } = form
    const fields = {
      ...formData,
      age:          String(formData.age || '').trim(),
      photo_url:    photo_url || null,
      catalogue_id: cataloguePicked.value?.id || null,
      list:         props.editing?.list || props.list,
    }

    const savedRecord = props.editing
      ? await updateWhisky(props.editing.id, fields)
      : await insertWhisky({ id: recordId, ...fields })

    emit('saved', { ...fields, ...savedRecord })
  } catch (e) {
    console.error('save failed:', e)
    if (e?.code === 'already-exists') {
      toast('⚠ ' + t.value.alreadyExists(e.existingName || form.name, e.existingList === 'journal' ? t.value.journal : t.value.wishlist))
    } else {
      toast('⚠ ' + saveErrorMessage(e))
    }
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.view-mode-body { padding: 20px; }

.view-photo-btn {
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  width: 100%;
  display: block;
  cursor: zoom-in;
}

.dram-summary-toggle {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: none;
  border: none;
  padding: 0;
  margin: 0;
  cursor: pointer;
  color: inherit;
  font: inherit;
  text-align: left;
}
.dram-summary-toggle:hover { opacity: 0.85; }

.star-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 0;
}
.star-btn {
  background: none;
  border: none;
  font-size: 1.4rem;
  color: var(--border-hi);
  cursor: pointer;
  padding: 6px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  transition: color 0.12s, transform 0.12s;
}
.star-btn.filled {
  color: var(--amber-light);
}
.star-btn:hover {
  color: var(--amber);
  transform: scale(1.15);
}
@media (pointer: coarse) {
  .star-btn { min-width: 44px; min-height: 44px; justify-content: center; padding: 0; }
  .star-btn svg { width: 22px; height: 22px; }
  .star-clear { min-width: 40px; min-height: 40px; }
}
.star-clear {
  background: none;
  border: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  cursor: pointer;
  margin-left: 4px;
  opacity: 0.8;
  transition: opacity 0.15s;
}
.star-clear:hover {
  opacity: 1;
  color: var(--amber-light);
}

/* ── View mode ── */
.view-layout-split {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 20px;
  align-items: start;
  margin-bottom: 4px;
}
.view-photo-col {
  position: sticky;
  top: 0;
}
.view-photo {
  width: 100%;
  max-height: 300px;
  border-radius: 8px;
  object-fit: contain;
  display: block;
  border: 0.5px solid var(--border);
  background: var(--bg-card);
  cursor: zoom-in;
  transition: opacity 0.15s;
}
.view-photo:hover {
  opacity: 0.88;
}

@media (max-width: 540px) {
  .view-layout-split {
    grid-template-columns: 1fr;
  }
  .view-photo-col {
    position: static;
  }
  .view-photo {
    max-height: 260px;
    object-fit: contain;
  }
}

/* Lightbox */
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.88);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: zoom-out;
  animation: lb-in 0.18s ease;
}
@keyframes lb-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}
.lightbox-inner {
  position: relative;
  max-width: 75vw;
  max-height: 75vh;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: default;
}
.lightbox-img {
  max-width: 75vw;
  max-height: 75vh;
  object-fit: contain;
  border-radius: 10px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
  display: block;
}
.lightbox-close {
  position: absolute;
  top: 8px;
  right: 8px;
  background: rgba(30, 20, 10, 0.85);
  border: 0.5px solid rgba(255, 255, 255, 0.25);
  border-radius: 50%;
  width: 36px;
  height: 36px;
  color: #fff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s;
  z-index: 2002;
  flex-shrink: 0;
}
.lightbox-close:hover {
  background: rgba(255, 255, 255, 0.22);
}
.view-details-col {
  min-width: 0;
}
.view-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}
.view-field {
  margin-bottom: 12px;
}
.view-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-bottom: 3px;
}
.view-value {
  font-size: 0.9rem;
  color: var(--text-primary);
  line-height: 1.4;
}
.view-notes {
  font-style: italic;
  color: var(--peat-light);
  white-space: pre-wrap;
}
.view-section-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  letter-spacing: 0.06em;
  margin: 12px 0 8px;
}
.dram-history-section {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 0.5px solid var(--border);
}
.dram-history-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
}
.dram-history-header:hover {
  opacity: 0.85;
}
.dram-summary {
  flex: 1;
}
.dram-summary .view-value {
  display: flex;
  align-items: center;
  gap: 4px;
}
.btn-log-dram {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border: 0.5px solid var(--amber);
  border-radius: 6px;
  background: transparent;
  color: var(--amber);
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
  white-space: nowrap;
}
.btn-log-dram:hover {
  background: var(--amber);
  color: var(--bg-card);
}
.btn-log-dram:disabled {
  opacity: 0.5;
  cursor: default;
}
.dram-log-form {
  margin-top: 12px;
  padding: 12px 12px 2px;
  border: 0.5px solid var(--border);
  border-radius: 10px;
  background: rgba(200, 130, 42, 0.03);
}
.dram-log-table {
  margin-top: 12px;
  border: 0.5px solid var(--border);
  border-radius: 8px;
  overflow: hidden;
}
.dram-log-row {
  display: grid;
  grid-template-columns: 120px 100px 1fr;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 0.5px solid var(--border);
  align-items: center;
}
.dram-log-header-row {
  background: var(--bg-card);
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.dram-log-row:last-child {
  border-bottom: none;
}
.dram-log-cell {
  font-size: 0.82rem;
  color: var(--text-primary);
}
.dram-log-cell svg {
  color: var(--border-hi);
}
.dram-log-cell svg.filled {
  color: var(--amber-light);
}
.modal-actions--dram {
  margin-top: 6px;
}
.view-slider-row {
  margin-bottom: 8px;
}
.view-bar-track {
  height: 4px;
  background: var(--border);
  border-radius: 2px;
  margin-top: 4px;
  overflow: hidden;
}
.view-bar-fill {
  height: 100%;
  background: var(--amber);
  border-radius: 2px;
  transition: width 0.3s ease;
}
.view-stars {
  display: flex;
  gap: 4px;
  padding: 2px 0;
}
.view-star {
  font-size: 1.2rem;
  color: var(--border-hi);
}
.view-star.filled {
  color: var(--amber-light);
}
.bg-removal-status {
  margin-top: 6px;
  font-size: 0.78rem;
  opacity: 0.6;
  font-style: italic;
  letter-spacing: 0.02em;
}

/* ── Catalogue search result items (used in scan match step) ── */
.cs-results {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 340px;
  overflow-y: auto;
  margin-bottom: 12px;
}
.cs-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;
  background: none;
  border: none;
  width: 100%;
  text-align: left;
  font: inherit;
  color: inherit;
}
.cs-item:hover { background: var(--bg-card); }
.cs-thumb {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
}
.cs-img { width: 100%; height: 100%; object-fit: contain; }
.cs-img-placeholder { font-size: 1.2rem; opacity: 0.4; }
.cs-info { flex: 1; min-width: 0; }
.cs-name {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cs-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 2px;
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.7;
}
.cs-dot { opacity: 0.4; }
.cs-sub {
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.5;
  margin-top: 2px;
}
.cs-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 20px;
}
.cs-arrow {
  color: var(--text-secondary);
  opacity: 0.3;
  font-size: 1.2rem;
  flex-shrink: 0;
}
.cs-state {
  text-align: center;
  padding: 20px;
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.cs-manual {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0 0;
  border-top: 0.5px solid var(--border);
  margin-top: 4px;
}
.cs-manual-label {
  font-size: 0.8rem;
  color: var(--text-secondary);
  opacity: 0.6;
}
.cs-manual-btn {
  background: none;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--amber-light);
  font-size: 0.8rem;
  padding: 6px 14px;
  cursor: pointer;
  transition: all 0.15s;
}
.cs-manual-btn:hover {
  background: var(--bg-card);
  border-color: var(--border-hi);
}

/* ── Scan match step ── */
.scan-match-header {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 0.5px solid var(--border);
}
.scan-match-label {
  font-size:0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--amber-light);
  font-family: 'JetBrains Mono', monospace;
  margin-bottom: 4px;
  opacity: 0.8;
}
.scan-match-name {
  font-size: 1.05rem;
  font-weight: 600;
  color: var(--text-primary);
}
.scan-match-sub {
  font-size: 0.8rem;
  color: var(--text-secondary);
  opacity: 0.6;
  margin-top: 2px;
}
.scan-match-hint {
  font-size: 0.78rem;
  color: var(--text-secondary);
  opacity: 0.6;
  margin-bottom: 8px;
}
.scan-results { margin-bottom: 8px; }

/* ── Catalogue locked card ── */
.catalogue-locked-card {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-card);
  border: 0.5px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  margin-bottom: 4px;
}
.catalogue-locked-thumb {
  width: 48px;
  height: 48px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
}
.catalogue-locked-img { width: 100%; height: 100%; object-fit: contain; }
.catalogue-locked-placeholder { font-size: 1.4rem; opacity: 0.4; }
.catalogue-locked-info { flex: 1; min-width: 0; }
.catalogue-locked-name {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.catalogue-locked-meta {
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.65;
  margin-top: 2px;
}
.catalogue-locked-sub {
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.5;
  margin-top: 3px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.catalogue-locked-change {
  background: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 1rem;
  padding: 8px 12px;
  cursor: pointer;
  opacity: 0.8;
  transition: opacity 0.15s;
  flex-shrink: 0;
}
.catalogue-locked-change:hover { opacity: 1; }
.cs-owned {
  margin-top: 3px;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--amber-light);
}
.catalogue-locked-hint {
  margin: 0 20px 12px;
  font-size: 0.72rem;
  line-height: 1.5;
  color: var(--peat-light);
}
.dram-history-error {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 0.75rem;
  color: var(--danger);
  padding: 4px 0 10px;
}
@media (pointer: coarse) {
  .catalogue-locked-change { min-width: 40px; min-height: 40px; }
  .reset-btn { min-width: 40px; min-height: 40px; }
  .price-range-btn { min-height: 40px; }
  .btn-log-dram { min-height: 40px; }
  .quicklog-close { min-width: 40px; min-height: 40px; }
}
.flavor-provenance { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; margin: 0 0 12px; font-size: 0.78rem; color: var(--text-secondary); }
.flavor-provenance a { color: var(--amber-light); }
.profile-wrong-btn { background: none; border: none; color: var(--amber-light); font: inherit; cursor: pointer; text-decoration: underline; padding: 0; }

/* ── Override badge ── */
.required-mark { color: var(--danger); }
.field-error { margin-top: 6px; font-size: 0.8rem; color: var(--danger); }
.override-badge {
  display: inline-block;
  font-size:0.75rem;
  font-family: 'JetBrains Mono', monospace;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(200, 130, 42, 0.15);
  color: var(--amber-light);
  margin-left: 6px;
  vertical-align: middle;
}
.reset-btn {
  background: none;
  border: none;
  color: var(--amber-light);
  cursor: pointer;
  font-size:0.75rem;
  padding: 0;
  opacity: 0.7;
  transition: opacity 0.15s;
}
.reset-btn:hover { opacity: 1; }

/* ── Price range badge ── */
.price-range-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(200, 130, 42, 0.1);
  border: 0.5px solid rgba(200, 130, 42, 0.35);
  border-radius: 20px;
  padding: 4px 10px 4px 10px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, transform 0.1s;
  font-family: inherit;
  text-decoration: none;
  /* Ensure tappable on mobile */
  -webkit-tap-highlight-color: transparent;
  min-height: 32px;
}
.price-range-btn:hover,
.price-range-btn:focus-visible {
  background: rgba(200, 130, 42, 0.18);
  border-color: var(--amber);
}
.price-range-btn:active {
  transform: scale(0.96);
}
.price-range-value {
  font-size: 0.88rem;
  font-weight: 600;
  color: var(--amber-light);
  letter-spacing: 0.01em;
}
.price-range-icon {
  font-size: 0.85rem;
  line-height: 1;
  opacity: 0.75;
}

/* ── Quick-log overlay ── */
.quicklog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1500;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}
.quicklog-card {
  width: 100%;
  max-width: 420px;
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 16px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  animation: quicklog-in 0.2s ease;
}
@keyframes quicklog-in {
  from { opacity: 0; transform: translateY(16px) scale(0.96); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
.quicklog-enter-active { transition: opacity 0.18s, transform 0.18s; }
.quicklog-leave-active { transition: opacity 0.12s, transform 0.12s; }
.quicklog-enter-from,
.quicklog-leave-to { opacity: 0; transform: translateY(12px) scale(0.97); }

.quicklog-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 20px 12px;
  color: var(--amber-light);
}
.quicklog-title {
  flex: 1;
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--text-primary);
}
.quicklog-close {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 10px;
  margin: -6px;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0.8;
  transition: opacity 0.15s;
}
.quicklog-close:hover { opacity: 1; }

.quicklog-whisky-name {
  padding: 0 20px 14px;
  font-size: 1.05rem;
  font-weight: 500;
  color: var(--text-primary);
  border-bottom: 0.5px solid var(--border);
  margin: 0 20px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quicklog-form {
  padding: 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.quicklog-field label {
  display: block;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-bottom: 6px;
}
.quicklog-field input[type="date"] {
  width: 100%;
  padding: 8px 10px;
  border: 0.5px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 0.9rem;
}
.quicklog-field textarea {
  width: 100%;
  padding: 8px 10px;
  border: 0.5px solid var(--border);
  border-radius: 8px;
  background: var(--bg-input);
  color: var(--text-primary);
  font-size: 0.9rem;
  font-family: inherit;
  resize: vertical;
  min-height: 60px;
}
.quicklog-stars {
  display: flex;
  gap: 6px;
  padding: 4px 0;
}
.quicklog-stars .star-btn {
  font-size: 1.6rem;
}
.quicklog-prev-rating {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.7;
}
.quicklog-prev-rating svg {
  color: var(--border-hi);
}
.quicklog-prev-rating svg.filled {
  color: var(--amber-light);
}

.quicklog-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 20px 16px;
}
.quicklog-save {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 12px 16px;
  border-radius: 10px;
  background: var(--amber);
  color: var(--on-amber);
  border: none;
  font-size: 0.9rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s;
}
.quicklog-save:hover { background: var(--amber-light); }
.quicklog-save:disabled { opacity: 0.5; cursor: default; }

.quicklog-fill-full {
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 8px;
  color: var(--text-secondary);
  font-size: 0.78rem;
  padding: 8px 12px;
  cursor: pointer;
  transition: all 0.15s;
  white-space: nowrap;
}
.quicklog-fill-full:hover {
  border-color: var(--border-hi);
  color: var(--text-primary);
}
</style>
