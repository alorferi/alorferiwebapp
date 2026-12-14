<template>
    <section :aria-busy="loading ? 'true' : 'false'">
        <Loading v-if="loading" />
        <div v-else-if="error" class="ui-empty-state ui-card">
            <p role="alert" class="text-danger">{{ $t("social.requestError") }}</p>
            <button type="button" class="ui-button ui-button-outline-primary" @click="load">
                {{ $t("social.retry") }}
            </button>
        </div>
        <UserPager v-else-if="reader" :user="reader" />
        <LibraryPager v-else />
    </section>
</template>
<script>
import { canonicalProfile } from "@/profileLinks";
import { defineAsyncComponent } from "vue";
import Loading from "@/components/Loading";
import LibraryPager from "@/views/library/LibraryPager";
export default {
  name: "LibraryPage",
  components: {
    Loading,
    UserPager: defineAsyncComponent(() => import("@/views/user/UserPager.vue")),
    LibraryPager
  },
  props: {
    username: Boolean
  },
  data() {
    return {
      reader: null,
      loading: true,
      error: false
    };
  },
  mounted() {
    this.load();
  },
  methods: {
    async load() {
      this.loading = true;
      this.error = false;
      try {
        const response = await this.$actions[this.username ? "fetchSearchLibrary" : "fetchLibrary"](this.username ? this.$route.params.username : this.$route.params.id);
        if (this.componentLeaving) return;
        const destination = canonicalProfile(this.$route, response.data.data.attributes, response.data.data.type !== "User");
        if (destination) return await this.$router.replace(destination);
        if (this.username && response.data.data.type === "User") {
          this.reader = response.data.data.attributes;
          return;
        }
        const id = this.$stores.library.library.id;
        const missing = error => { if (error.response?.status !== 404) throw error; };
        await this.$stores.libraryMember.fetchMyLibraryMembership(id).catch(missing);
        if (!this.componentLeaving && !this.getMyLibraryMembership(id)) {
          await this.$stores.libraryMemberRequest.fetchMyLibraryMemberRequest(id).catch(missing);
        }
      } catch (error) {
        this.error = true;
      } finally {
        this.loading = false;
      }
    }
  }
};
</script>
