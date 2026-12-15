<template>
    <main class="guest-profile mx-auto max-w-[1100px] pt-3" :aria-busy="loading">
        <Loading v-if="loading" />
        <div v-else-if="!profile" class="ui-empty-state">
            <p role="alert">{{ $t(missing ? "preview.unavailable" : "social.requestError") }}</p>
            <button v-if="!missing" type="button" class="ui-button ui-button-outline-primary" @click="load">
                {{ $t("social.retry") }}
            </button>
            <button v-else type="button" class="ui-button ui-button-primary" @click="login">{{ $t("login") }}</button>
        </div>
        <ProfileLayout v-else guest :record="profile" :library="library" @authenticate="(mode, tab) => $emit('authenticate', mode, tab)" />
    </main>
</template>

<script>
import { canonicalProfile } from "@/profileLinks";
import { getReaderPage, applyReaderMetadata } from "@/readerSeo";
import Loading from "@/components/Loading";
import ProfileLayout from "@/components/profile/ProfileLayout.vue";

export default {
    components: { Loading, ProfileLayout },
    emits: ["authenticate"],
    data() {
        return { profile: null, library: false, loading: true, missing: false };
    },
    mounted() {
        this.load();
    },
    beforeUnmount() {
        this.cancel?.abort();
    },
    methods: {
        login() {
            this.$emit("authenticate", "login");
        },
        async load() {
            const route = this.$route;
            this.loading = true;
            this.cancel = new AbortController();
            try {
                const page = await getReaderPage(route);
                if (this.cancel.signal.aborted) return;
                applyReaderMetadata(page.metadata);
                if (page.status === 404) { this.profile = null; this.missing = true; return; }
                if (!page.bootstrap?.profile) throw new Error('Profile unavailable');
                const data = { data: page.bootstrap.profile };
                const destination = canonicalProfile(this.$route, data.data.attributes, data.data.type === "Library");
                if (destination) return await this.$router.replace(destination);
                this.profile = { ...data.data.attributes, public_activities: page.bootstrap.activities };
                this.library = data.data.type === "Library";
            } catch (error) {
                this.missing = error.response?.status === 404;
            } finally {
                this.loading = false;
            }
        }
    }
};
</script>
