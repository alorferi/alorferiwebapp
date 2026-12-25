<template>
    <section class="reader-shelves" :aria-busy="loading">
        <h2>{{ copy.shelf }}</h2>
        <div class="reader-filters" :aria-label="copy.shelf"><button v-for="item in statuses" :key="item" type="button" class="profile-action" :aria-pressed="status === item" @click="changeStatus(item)">{{ copy[item] }}</button></div>
        <div v-if="owner" class="reader-search"><BookCatalogSelect @select="book => selected = { book }" /></div>
        <p v-if="loading" role="status">…</p>
        <div v-if="error" role="alert">{{ copy.error }} <button type="button" class="profile-action" @click="load(false)">{{ copy.retry }}</button></div>
        <p v-else-if="!loading && !rows.length">{{ copy.empty }}</p>
        <div class="reader-book-grid"><article v-for="entry in rows" :key="entry.id" class="reader-book-card">
            <img v-if="entry.book.cover_url" :src="entry.book.cover_url" alt="" loading="lazy" @error="$event.target.hidden = true" />
            <div><h3>{{ entry.book.title }}</h3><p>{{ entry.book.authors.join(', ') }}</p><p class="reader-book-state">{{ copy[entry.status] }}<span v-if="owner"> · {{ copy[entry.is_public ? 'public' : 'private'] }}</span></p><p v-if="entry.review" class="reader-intro">{{ entry.review }}</p>
            <div v-if="owner" class="reader-actions"><button type="button" class="profile-action" @click="selected = entry">{{ copy.edit }}</button><button type="button" class="profile-action" :disabled="removing === entry.id" @click="remove(entry)">{{ copy.remove }}</button></div></div>
        </article></div>
        <button v-if="page < lastPage" type="button" class="profile-action" :disabled="loading" @click="load(true)">{{ copy.more }}</button>
        <ReaderBookEditor v-if="selected" :key="selected.book.id" :entry="selected" :user-id="userId" @saved="load(false)" @close="selected = null" />
    </section>
</template>
<script>
import ReaderBookEditor from './ReaderBookEditor.vue';
import BookCatalogSelect from './BookCatalogSelect.vue';
import { readingText, profileHeaders } from './readingText';
import '@/styles/reader-profiles.css';
export default {
    components: { ReaderBookEditor, BookCatalogSelect }, props: { userId: [String, Number], owner: Boolean, guest: Boolean },
    data: () => ({ rows: [], loading: false, error: false, page: 0, lastPage: 1, status: 'all', statuses: ['all', 'read', 'reading', 'want_to_read'], selected: null, removing: null, version: 0 }),
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; } },
    mounted() { this.load(false); }, beforeUnmount() { ++this.version; this.cancel?.abort(); },
    methods: {
        changeStatus(status) { if (this.status === status) return; this.status = status; this.load(false); },
        async load(more) {
            this.cancel?.abort(); this.cancel = new AbortController(); const version = ++this.version;
            this.loading = true; this.error = false; if (!more) this.rows = [];
            try {
                const prefix = this.guest ? '/api/public/users/' : '/api/users/';
                const response = await this.$axios.get(this.$apiServerBaseUrl + prefix + encodeURIComponent(this.userId) + '/bookshelf', { signal: this.cancel.signal, headers: this.guest ? {} : profileHeaders(this), params: { page: more ? this.page + 1 : 1, ...(this.status === 'all' ? {} : { status: this.status }) } });
                if (version !== this.version) return;
                this.rows = more ? [...this.rows, ...response.data.data] : response.data.data; this.page = response.data.current_page; this.lastPage = response.data.last_page;
            } catch { if (version === this.version && !this.cancel.signal.aborted) this.error = true; }
            finally { if (version === this.version) this.loading = false; }
        },
        async remove(entry) {
            if (!window.confirm(this.copy.confirm)) return;
            this.removing = entry.id;
            try { await this.$axios.delete(this.$apiServerBaseUrl + '/api/users/' + encodeURIComponent(this.userId) + '/bookshelf/' + encodeURIComponent(entry.book.id), { headers: profileHeaders(this) }); await this.load(false); }
            catch { this.error = true; } finally { this.removing = null; }
        }
    }
};
</script>
