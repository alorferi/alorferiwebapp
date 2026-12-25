<template>
    <div ref="root" class="reader-book-select" @focusout="focusOut">
        <label :for="inputId">{{ copy.add }}</label>
        <div class="reader-book-select-anchor">
            <div class="reader-book-select-field" :class="{ 'is-open': open }" @click="focusInput">
                <i class="fas fa-magnifying-glass" aria-hidden="true" />
                <input :id="inputId" ref="input" :value="term" type="text" role="combobox" autocomplete="off"
                    maxlength="120" :placeholder="copy.search" :aria-expanded="open" aria-autocomplete="list"
                    aria-haspopup="listbox" :aria-controls="listId" :aria-describedby="hintId"
                    :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
                    @input="input" @focus="focus" @keydown="keydown" @compositionstart="compositionStart" @compositionend="compositionEnd" />
                <button v-if="term" type="button" class="reader-book-select-clear" :aria-label="copy.clearSearch"
                    @mousedown.prevent @click.stop="clear">×</button>
                <i class="fas fa-chevron-down reader-book-select-arrow" aria-hidden="true" />
            </div>
            <div v-if="open" class="reader-book-select-menu">
                <ul :id="listId" ref="list" role="listbox" :aria-label="copy.search" :aria-busy="searching">
                    <li v-for="(book, index) in results" :id="optionId(index)" :key="book.id" role="option"
                        :aria-selected="active === index" class="reader-book-option" :class="{ 'is-active': active === index }"
                        @mousedown.prevent @click="choose(book)">
                        <span class="reader-book-option-cover">
                            <img v-if="book.cover_url && !failedCovers[book.id]" :src="book.cover_url" alt="" loading="lazy" @error="failedCovers[book.id] = true" />
                            <i v-else class="fas fa-book" aria-hidden="true" />
                        </span>
                        <span class="reader-book-option-text"><strong :title="book.title">{{ book.title }}</strong><small v-if="book.authors?.length">{{ book.authors.join(', ') }}</small></span>
                        <i class="fas fa-plus" aria-hidden="true" />
                    </li>
                </ul>
                <p v-if="searching || waiting" class="reader-book-select-message" role="status">{{ copy.searchingBooks }}</p>
                <div v-else-if="error" class="reader-book-select-message" role="alert">
                    {{ copy.catalogError }} <button type="button" class="profile-text-action" @click="search(retryMore)">{{ copy.retry }}</button>
                </div>
                <p v-else-if="!term.trim()" class="reader-book-select-message" role="status">{{ copy.searchHint }}</p>
                <p v-else-if="searched && !results.length" class="reader-book-select-message" role="status">{{ copy.searchEmpty }}</p>
                <button v-if="page < lastPage && !error" type="button" class="reader-book-select-more"
                    :disabled="searching || waiting" @click="search(true)">{{ copy.more }}</button>
            </div>
        </div>
        <p :id="hintId" class="reader-book-select-hint">{{ copy.privacy }}</p>
    </div>
</template>
<script>
import { createUiId } from '@/components/ui/id';
import { readingText, profileHeaders } from './readingText';
export default {
    emits: ['select'],
    data() {
        const inputId = createUiId('reader-book-search');
        return { inputId, listId: inputId + '-options', hintId: inputId + '-hint', term: '', open: false,
            results: [], active: -1, searching: false, waiting: false, searched: false, error: false,
            page: 0, lastPage: 0, query: '', retryMore: false, revision: 0, composing: false, failedCovers: {}, skipFocus: false };
    },
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; } },
    mounted() { document.addEventListener('pointerdown', this.outside); },
    beforeUnmount() { this.close(); document.removeEventListener('pointerdown', this.outside); },
    methods: {
        optionId(index) { return this.listId + '-' + index; },
        focus() { if (this.skipFocus) this.skipFocus = false; else this.show(); },
        focusInput() { this.show(); this.$refs.input.focus(); },
        show() {
            this.open = true;
            if (this.term.trim() && !this.searched && !this.searching && !this.waiting && !this.composing) this.search();
        },
        close() {
            this.open = false; this.active = -1; ++this.revision;
            clearTimeout(this.timer); this.cancel?.abort(); this.waiting = false; this.searching = false;
        },
        outside(event) { if (!this.$refs.root?.contains(event.target)) this.close(); },
        focusOut(event) { if (event.relatedTarget && !this.$refs.root.contains(event.relatedTarget)) this.close(); },
        reset() {
            ++this.revision; clearTimeout(this.timer); this.cancel?.abort();
            this.results = []; this.active = -1; this.page = 0; this.lastPage = 0; this.query = '';
            this.searching = false; this.waiting = false; this.searched = false; this.error = false;
        },
        input(event) {
            this.term = event.target.value.slice(0, 120); this.reset(); this.open = true;
            if (!this.term.trim() || this.composing || event.isComposing) return;
            this.waiting = true;
            this.timer = setTimeout(() => { this.waiting = false; this.search(); }, 300);
        },
        clear() { this.term = ''; this.reset(); this.open = true; this.$refs.input.focus(); },
        compositionStart() { this.composing = true; this.reset(); },
        compositionEnd(event) { this.composing = false; this.input(event); },
        async search(more = false) {
            const term = this.term.trim().slice(0, 120);
            if (!term || this.composing || more && (this.searching || this.waiting || this.query !== term)) return;
            clearTimeout(this.timer); this.waiting = false;
            this.cancel?.abort(); const cancel = new AbortController(); this.cancel = cancel;
            const revision = ++this.revision;
            this.searching = true; this.error = false;
            if (!more) { this.results = []; this.active = -1; this.page = 0; this.lastPage = 0; }
            try {
                const response = await this.$axios.get(this.$apiServerBaseUrl + '/api/reader-books/catalog', {
                    signal: cancel.signal, headers: profileHeaders(this), params: { term, page: more ? this.page + 1 : 1 }
                });
                if (cancel.signal.aborted || revision !== this.revision) return;
                if (!Array.isArray(response.data.data)) throw new Error('Invalid catalog results');
                const ids = new Set(more ? this.results.map(book => String(book.id)) : []);
                const fresh = response.data.data.filter(book => { const id = String(book.id); if (ids.has(id)) return false; ids.add(id); return true; });
                this.results = more ? [...this.results, ...fresh] : fresh;
                this.page = response.data.current_page; this.lastPage = response.data.last_page;
                this.query = term; this.searched = true;
            } catch {
                if (!cancel.signal.aborted && revision === this.revision) { this.error = true; this.retryMore = more; }
            } finally { if (revision === this.revision) this.searching = false; }
        },
        async keydown(event) {
            if (this.composing || event.isComposing) return;
            if (event.key === 'Tab') { this.close(); return; }
            if (event.key === 'Escape' && this.open) { event.preventDefault(); event.stopPropagation(); this.close(); return; }
            if (event.key === 'Enter') {
                event.preventDefault();
                if (this.open && this.active >= 0 && this.results[this.active]) this.choose(this.results[this.active]);
                else { this.open = true; this.search(); }
                return;
            }
            if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
            event.preventDefault(); this.show();
            if (!this.results.length) return;
            this.active = this.active < 0 ? (event.key === 'ArrowDown' ? 0 : this.results.length - 1)
                : (this.active + (event.key === 'ArrowDown' ? 1 : -1) + this.results.length) % this.results.length;
            await this.$nextTick();
            this.$refs.list?.querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest' });
        },
        choose(book) {
            this.term = book.title; this.reset(); this.close(); this.skipFocus = true;
            this.$emit('select', book);
        }
    }
};
</script>
