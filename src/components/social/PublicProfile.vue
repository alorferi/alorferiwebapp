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
            const { meta, params } = this.$route;
            const key = params.id ?? params.user_id ?? params.username;
            this.loading = true;
            this.cancel = new AbortController();
            try {
                const { data } = await this.$axios.get(this.$apiServerBaseUrl + "/api/public/" + meta.publicProfile + "/" + encodeURIComponent(key), {
                    signal: this.cancel.signal,
                    headers: { Authorization: null }
                });
                if (this.cancel.signal.aborted) return;
                const destination = canonicalProfile(this.$route, data.data.attributes, data.data.type === "Library");
                if (destination) return await this.$router.replace(destination);
                this.profile = data.data.attributes;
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
