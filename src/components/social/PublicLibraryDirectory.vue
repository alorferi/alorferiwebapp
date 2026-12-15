<template>
    <section :aria-busy="loading" class="py-4">
        <header v-if="!$stores.auth.isLoggedIn"><h1>{{ $t('social.libraries') }}</h1><p>{{ $t('social.librariesDescription') }}</p></header>
        <form class="social-search" role="search" action="/libraries" method="get" @submit.prevent="search">
            <label for="public-library-search" class="sr-only">{{ $t('social.search') }}</label>
            <div class="flex gap-2"><input id="public-library-search" v-model="term" name="term" type="search" class="ui-field" maxlength="100" :placeholder="$t('social.search')"><button class="ui-button ui-button-light" type="submit">{{ $t('social.search') }}</button></div>
        </form>
        <Loading v-if="loading && !response" />
        <div v-if="failed" class="ui-empty-state" role="alert"><p>{{ $t('social.requestError') }}</p><button class="ui-button ui-button-primary" @click="load">{{ $t('social.retry') }}</button></div>
        <template v-else-if="response">
            <p v-if="!response.data.length" class="ui-empty-state">{{ $t('social.noResults') }}</p>
            <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <article v-for="{ attributes: library } in response.data" :key="library.id" class="ui-card social-discovery-card">
                    <img :src="library.image_url" width="56" height="56" alt="" loading="lazy">
                    <h2><router-link :to="profilePath(library, true)">{{ library.name }}</router-link></h2>
                    <p v-if="library.tagline">{{ library.tagline }}</p>
                    <p v-if="library.public_contacts?.address">{{ library.public_contacts.address }}</p>
                    <p>{{ $n(library.total_books) }} {{ $t('social.books') }}</p>
                </article>
            </div>
            <nav v-if="response.meta.last_page > 1" class="social-pagination" :aria-label="$t('social.pages')">
                <a v-for="page in pages" :key="page" class="ui-page-link" :href="pageUrl(page)" :aria-current="page === response.meta.current_page ? 'page' : undefined" @click.prevent="$router.push(pageUrl(page))">{{ $n(page) }}</a>
            </nav>
        </template>
    </section>
</template>
<script>
import { getReaderPage, applyReaderMetadata } from '@/readerSeo';
import { profilePath } from '@/profileLinks';
import Loading from '@/components/Loading';

export default {
    components: { Loading },
    data: () => ({ response: null, term: '', loading: true, failed: false, request: 0 }),
    computed: {
        pages() {
            const { current_page: page, last_page: last } = this.response.meta;
            return [...new Set([1, page - 1, page, page + 1, last])].filter(n => n >= 1 && n <= last).sort((a, b) => a - b);
        }
    },
    watch: { '$route.fullPath': 'load' },
    mounted() { this.load(); },
    beforeUnmount() { this.request++; },
    methods: {
        profilePath,
        pageUrl(page) {
            const params = new URLSearchParams();
            if (this.response.term) params.set('term', this.response.term);
            if (page > 1) params.set('page', page);
            return '/libraries' + (params.size ? '?' + params : '');
        },
        search() {
            const query = this.term.trim() ? { term: this.term.trim() } : {};
            this.$router.push({ path: '/libraries', query });
        },
        async load() {
            const request = ++this.request;
            this.loading = true;
            this.failed = false;
            try {
                const page = await getReaderPage(this.$route);
                if (request !== this.request) return;
                if (page.status !== 200 || !page.bootstrap.directory) throw new Error('Directory unavailable');
                applyReaderMetadata(page.metadata);
                this.response = page.bootstrap.directory;
                this.term = this.response.term;
            } catch {
                if (request === this.request) this.failed = true;
            } finally {
                if (request === this.request) this.loading = false;
            }
        }
    }
};
</script>
