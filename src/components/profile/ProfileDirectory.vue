<template>
    <section class="profile-directory">
        <h2>{{ $t(books ? "social.books" : "social.members") }}</h2>
        <form role="search" @submit.prevent="load(1)">
            <i class="fas fa-search" aria-hidden="true" />
            <input v-model="term" type="search" :placeholder="hint" :aria-label="hint" @input="schedule" />
        </form>
        <div :aria-busy="loading">
            <div v-if="loading" role="status">
                <span class="sr-only">{{ $t("profilePage.loading") }}</span>
                <div v-for="i in 3" :key="i" class="directory-placeholder" />
            </div>
            <div v-else-if="error" class="ui-empty-state">
                <p role="alert">{{ $t(error === 403 ? "profilePage.restricted" : "social.requestError") }}</p>
                <button v-if="error !== 403" type="button" class="profile-action" @click="load(page)">{{ $t("social.retry") }}</button>
            </div>
            <template v-else>
                <WrapperListView :empty-list-message="$t(term.trim() ? 'profilePage.noResults' : books ? 'social.emptyBooks' : 'social.emptyMembers')"
                    :data-wrapper-list="results.data" :list-item-component="itemComponent" />
                <Paginator :meta="results.meta" @update:page="paginate" />
            </template>
        </div>
    </section>
</template>
<script>
import Paginator from "@/components/Paginator.vue";
import WrapperListView from "@/components/WrapperListView.vue";
export default {
    components: { Paginator, WrapperListView },
    props: { library: Object, itemComponent: Object, books: Boolean },
    data: () => ({ loading: true, term: "", page: 1, results: null, error: null }),
    computed: {
        hint() { return this.$t(this.books ? "profilePage.bookHint" : "profilePage.memberHint"); }
    },
    mounted() { this.load(1); },
    beforeUnmount() { this.cancel(); },
    methods: {
        cancel() {
            clearTimeout(this.timer);
            this.request?.abort();
        },
        schedule() {
            this.cancel();
            this.loading = true;
            this.timer = setTimeout(() => this.load(1), 300);
        },
        async paginate(page) {
            this.$el.scrollIntoView({ block: "start" });
            await this.load(page);
        },
        async load(page) {
            this.cancel();
            this.loading = true;
            this.page = page;
            this.error = null;
            const controller = new AbortController();
            this.request = controller;
            try {
                const result = await this.$actions[this.books ? "fetchLibraryBooks" : "fetchLibraryMembers"]({
                    library_id: this.library.id, page, term: this.term.trim() || null, signal: controller.signal
                });
                if (!controller.signal.aborted) this.results = result.data;
            } catch (err) {
                if (!controller.signal.aborted) this.error = err.response?.status || true;
            } finally {
                if (!controller.signal.aborted) this.loading = false;
            }
        }
    }
};
</script>
