<template>
    <section class="library-recent-books mt-6" :aria-busy="loading" data-recent-books>
        <h2 class="mb-4 text-lg font-semibold">{{ $t('publicLibrary.recentBooks') }}</h2>
        <p v-if="loading" role="status">{{ $t('libraryHome.loadingBooks') }}</p>
        <div v-else-if="failed" class="ui-empty-state">
            <p role="alert">{{ $t('social.requestError') }}</p>
            <button type="button" class="ui-button ui-button-link" @click="load">{{ $t('social.retry') }}</button>
        </div>
        <template v-else>
            <p v-if="!books.length" class="ui-empty-state">{{ $t('publicLibrary.noBooks') }}</p>
            <router-link v-for="(book, index) in books" :key="index" :to="booksRoute" class="ui-card mb-3 flex-row items-center gap-4 p-4 no-underline">
                <img v-if="book.image_url && !broken[index]" :src="book.image_url" alt="" loading="lazy"
                    class="h-24 w-16 shrink-0 object-contain" @error="broken[index] = true" />
                <i v-else class="fas fa-book-open flex h-24 w-16 shrink-0 items-center justify-center text-3xl text-muted" aria-hidden="true" />
                <div class="min-w-0">
                    <h3 class="font-semibold">{{ book.title }}</h3>
                    <p v-if="book.authors?.length" class="text-sm text-muted">{{ book.authors.join(', ') }}</p>
                    <time v-if="book.at" :datetime="book.at" class="text-sm text-muted">{{ date(book.at) }}</time>
                </div>
            </router-link>
        </template>
        <router-link :to="booksRoute" class="ui-button ui-button-link">{{ $t('libraryHome.viewBooks') }}</router-link>
    </section>
</template>
<script>
import api from '@/api';
export default {
    props: { library: { type: Object, required: true } },
    data: () => ({ books: [], loading: false, failed: false, broken: {} }),
    computed: {
        source() { return [this.library.id, this.library.made_private_at, this.library.locked_at].join(':'); },
        booksRoute() { return { path: this.$route.path, query: { ...this.$route.query, tab: 'books' }, hash: this.$route.hash }; }
    },
    watch: { source: { immediate: true, handler() { this.load(); } } },
    beforeUnmount() { this.controller?.abort(); },
    methods: {
        async load() {
            this.controller?.abort();
            const controller = new AbortController();
            this.controller = controller;
            this.books = []; this.broken = {}; this.failed = false;
            if (this.library.made_private_at || this.library.locked_at) { this.loading = false; return; }
            this.loading = true;
            try {
                const response = await api.get(this.getApiUrl('/api/public/libraries/' + encodeURIComponent(this.library.id) + '/activities'), { headers: { Authorization: null }, signal: controller.signal });
                if (!controller.signal.aborted) this.books = response.data.data.filter(card => card.type === 'book').slice(0, 3);
            } catch (error) {
                if (!controller.signal.aborted) this.failed = error.response?.status !== 404;
            } finally {
                if (!controller.signal.aborted) this.loading = false;
            }
        },
        date(value) {
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(this.$i18n.locale, { day: 'numeric', month: 'short', year: 'numeric' });
        }
    }
};
</script>
