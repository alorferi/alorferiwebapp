<template>
    <section class="libraries-hub" :aria-busy="pane.loading || !ready">
        <header v-if="!$stores.auth.isLoggedIn"><h1>{{ $t('social.libraries') }}</h1><p>{{ $t('social.librariesDescription') }}</p></header>
        <nav ref="tabs" class="libraries-tabs" role="tablist" :aria-label="$t('social.libraries')" @keydown="tabKey">
            <button v-for="scope in ['my', 'all']" :id="'libraries-tab-' + scope" :key="scope" type="button" role="tab"
                :aria-selected="active === scope" :tabindex="active === scope ? 0 : -1" :aria-controls="'libraries-panel-' + scope"
                :data-library-tab="scope" @click="select(scope)">{{ copy[scope] }}</button>
        </nav>
        <div :id="'libraries-panel-' + active" role="tabpanel" :aria-labelledby="'libraries-tab-' + active">
            <div v-if="active === 'my' && !$stores.auth.isLoggedIn" class="ui-card ui-empty-state">
                <p>{{ copy.login }}</p><button type="button" class="ui-button ui-button-primary" @click="$emit('authenticate', 'login', 'my')">{{ $t('login') }}</button>
                <button type="button" class="ui-button ui-button-link" @click="select('all')">{{ copy.browse }}</button>
            </div>
            <template v-else>
                <form class="social-search" role="search" action="/libraries" method="get" @submit.prevent="searchNow">
                    <input type="hidden" name="tab" :value="active" />
                    <label for="library-hub-search" class="sr-only">{{ searchLabel }}</label>
                    <div class="flex gap-2"><input id="library-hub-search" :value="pane.term" name="term" type="search" class="ui-field" maxlength="100"
                        :placeholder="searchLabel" @input="input" @compositionstart="composing = true; cancelSearch()" @compositionend="composing = false; input($event)" />
                        <button type="submit" class="ui-button ui-button-light">{{ $t('social.search') }}</button></div>
                </form>
                <Loading v-if="(pane.loading && !pane.response) || !ready" />
                <div v-if="pane.error" class="ui-empty-state" role="alert"><p>{{ $t('social.requestError') }}</p><button type="button" class="ui-button ui-button-primary" @click="reload">{{ $t('social.retry') }}</button></div>
                <template v-if="pane.response && ready">
                    <div v-if="!pane.response.data.length && !pane.loading && !pane.error" class="ui-card ui-empty-state">
                        <p>{{ active === 'my' && !pane.term.trim() ? copy.emptyMy : copy.empty }}</p>
                        <button v-if="pane.term" type="button" class="ui-button ui-button-link" @click="clearSearch">{{ copy.clear }}</button>
                        <template v-else-if="active === 'my'"><button type="button" class="ui-button ui-button-primary" @click="select('all')">{{ copy.browse }}</button>
                            <router-link class="ui-button ui-button-link" :to="{ name: 'library-create' }">{{ $t('social.createLibrary') }}</router-link></template>
                    </div>
                    <div class="libraries-grid">
                        <article v-for="{ attributes: library } in pane.response.data" :key="library.id" class="ui-card social-discovery-card">
                            <LibraryLogo :library="{ ...library, logo_url: library.image_url || library.logo_url }" size="56" />
                            <h2><router-link :to="profilePath(library, true)" @click="saveScroll">{{ library.name }}</router-link></h2>
                            <p v-if="address(library)">{{ address(library) }}</p>
                            <p>{{ $n(Number(library.total_books) || 0) }} {{ $t('social.books') }}</p>
                        </article>
                    </div>
                    <nav v-if="pages.length > 1" class="social-pagination" :aria-label="$t('social.pages')">
                        <a v-for="page in pages" :key="page" class="ui-page-link" :href="pageUrl(page)" :aria-current="page === pane.response.meta.current_page ? 'page' : undefined"
                            @click.prevent="changePage(page)">{{ $n(page) }}</a>
                    </nav>
                </template>
            </template>
        </div>
    </section>
</template>
<script>
import Loading from '@/components/Loading.vue';
import LibraryLogo from '@/views/library/LibraryLogo.vue';
import { profilePath } from '@/profileLinks';
import { librariesText } from './librariesText';
export default {
    components: { Loading, LibraryLogo }, emits: ['authenticate'],
    data: () => ({ composing: false, shownTab: 'all', syncVersion: 0 }),
    computed: {
        directory() { return this.$stores.libraryDirectory; },
        copy() { return librariesText[this.$i18n.locale] || librariesText.en; },
        active() {
            const tab = this.$route.query.tab;
            if (['my', 'all'].includes(tab)) return tab;
            if (this.$route.query.term != null || this.$route.query.page != null) return 'all';
            return this.$stores.auth.isLoggedIn ? 'my' : 'all';
        },
        pane() { return this.directory.panes[this.active]; },
        ready() { return this.active !== 'my' || !this.$stores.auth.isLoggedIn || !!this.$stores.user.activeUser?.id; },
        navigation() { return this.$route.fullPath + '|' + this.directory.identity; },
        searchLabel() { return this.active === 'my' ? this.copy.searchMy : this.copy.searchAll; },
        pages() {
            const meta = this.pane.response?.meta;
            if (!meta || meta.last_page <= 1) return [];
            return [...new Set([1, meta.current_page - 1, meta.current_page, meta.current_page + 1, meta.last_page])].filter(page => page >= 1 && page <= meta.last_page).sort((a, b) => a - b);
        }
    },
    watch: { navigation() { this.sync(); } },
    mounted() { window.addEventListener('scroll', this.saveScroll, { passive: true }); this.sync(); },
    beforeUnmount() { this.saveScroll(); this.cancelSearch(); this.syncVersion++; window.removeEventListener('scroll', this.saveScroll); },
    methods: {
        profilePath,
        address(library) { return library.public_contacts?.address || [library.address?.village, library.address?.district?.name].filter(Boolean).join(', '); },
        saveScroll() { this.directory.panes[this.shownTab].scroll = window.scrollY; },
        cancelSearch() { clearTimeout(this.timer); },
        async sync() {
            if (this.$route.name !== 'libraries') return;
            const version = ++this.syncVersion;
            this.cancelSearch(); this.shownTab = this.active;
            if (this.active === 'my' && this.$stores.auth.isLoggedIn && this.$route.query.tab !== 'my') {
                await this.$router.replace({ path: '/libraries', query: { ...this.$route.query, tab: 'my' }, hash: this.$route.hash }); return;
            }
            const term = typeof this.$route.query.term === 'string' ? this.$route.query.term.slice(0, 100) : '';
            this.pane.term = term;
            const page = Number(this.$route.query.page);
            this.pane.page = Number.isInteger(page) && page > 0 && page <= 1000000 ? page : 1;
            if (!this.ready || this.active === 'my' && !this.$stores.auth.isLoggedIn) return;
            await this.directory.load(this.active, this.$route);
            if (version !== this.syncVersion) return;
            await this.$nextTick();
            const scroll = this.pane.scroll;
            requestAnimationFrame(() => { if (version === this.syncVersion) window.scrollTo(0, scroll); });
        },
        async select(scope) {
            this.saveScroll(); this.cancelSearch();
            const target = this.directory.panes[scope];
            await this.$router.replace({ path: '/libraries', query: { tab: scope, ...(target.term.trim() ? { term: target.term.trim() } : {}), ...(target.page > 1 ? { page: target.page } : {}) }, hash: this.$route.hash });
            if (scope === 'my' && !this.$stores.auth.isLoggedIn) this.$emit('authenticate', 'login', 'my');
        },
        input(event) {
            this.pane.term = event.target.value.slice(0, 100); this.pane.page = 1; this.pane.scroll = 0;
            this.directory.invalidate(this.active); this.cancelSearch();
            if (!this.composing && !event.isComposing) this.timer = setTimeout(this.searchNow, 300);
        },
        async searchNow() {
            if (this.composing) return;
            this.cancelSearch(); this.pane.page = 1; this.pane.scroll = 0;
            const target = { path: '/libraries', query: { tab: this.active, ...(this.pane.term.trim() ? { term: this.pane.term.trim() } : {}) }, hash: this.$route.hash };
            if (this.$router.resolve(target).fullPath === this.$route.fullPath) await this.sync();
            else await this.$router.replace(target);
        },
        clearSearch() { this.pane.term = ''; this.searchNow(); },
        pageUrl(page) { const query = new URLSearchParams({ tab: this.active }); if (this.pane.term.trim()) query.set('term', this.pane.term.trim()); if (page > 1) query.set('page', String(page)); return '/libraries?' + query; },
        changePage(page) { this.pane.scroll = 0; this.$router.push(this.pageUrl(page)); },
        reload() { this.directory.load(this.active, this.$route, true); },
        async tabKey(event) {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault(); const scope = event.key === 'Home' ? 'my' : event.key === 'End' ? 'all' : this.active === 'my' ? 'all' : 'my';
            await this.select(scope); this.$refs.tabs.querySelector('[data-library-tab=' + scope + ']')?.focus();
        }
    }
};
</script>
<style>
.libraries-tabs { display:flex; gap:8px; border-bottom:1px solid #dce5dc; margin-bottom:20px; }
.libraries-tabs [role=tab] { flex:1; max-width:240px; min-height:48px; padding:12px; border-bottom:3px solid transparent; color:#53695c; font-weight:650; }
.libraries-tabs [aria-selected=true] { color:#174b3a; border-bottom-color:#174b3a; background:#edf4ec; }
.libraries-tabs button:focus-visible { outline:2px solid #174b3a; outline-offset:-3px; }
.libraries-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr)); gap:16px; }
.libraries-hub .ui-empty-state .ui-button + .ui-button { margin-inline-start:8px; }
</style>
