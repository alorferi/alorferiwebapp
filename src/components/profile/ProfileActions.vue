<template>
    <div class="social-identity-actions profile-actions">
        <div v-if="library" class="profile-priorities">
            <button type="button" class="profile-action profile-primary" @click="$emit('books')">
                <i class="fas fa-magnifying-glass" aria-hidden="true" />{{ $t("profilePage.findBooks") }}
            </button>
            <router-link v-if="memberProfilePath && !guest" class="profile-action profile-secondary" :to="memberProfilePath">
                <i class="fas fa-id-card" aria-hidden="true" />{{ $i18n.locale === 'bn' ? 'আমার সদস্য প্রোফাইল' : 'My member profile' }}
            </router-link>
            <router-link v-if="manager" class="profile-action profile-secondary" :to="{ name: 'library-edit', params: { id: record.id } }">
                <i class="fas fa-pen" aria-hidden="true" />{{ $t("social.editLibrary") }}
            </router-link>
            <span v-else-if="member || pending" class="profile-status" role="status">
                <i :class="member ? 'fas fa-check' : 'far fa-clock'" aria-hidden="true" />{{ $t(member ? "profilePage.member" : "profilePage.pending") }}
            </span>
            <button v-else type="button" class="profile-action profile-secondary" @click="guest ? $emit('login') : $emit('join')">
                <i class="fas fa-user-plus" aria-hidden="true" />{{ $t("profilePage.join") }}
            </button>
        </div>
        <div class="profile-utilities">
            <router-link v-if="owner" class="profile-action profile-primary" :to="{ name: 'users.edit-me' }">
                <i class="fas fa-pen" aria-hidden="true" />{{ $t("social.editProfile") }}
            </router-link>
            <button v-else class="profile-action profile-follow" :class="{ 'profile-primary': !library && !following }"
                type="button" :disabled="!guest && (!ready || busy)" :aria-pressed="following"
                :title="following ? $t('social.unfollow') : undefined" @click="guest ? $emit('login') : toggle()">
                <i :class="busy ? 'fas fa-spinner fa-spin' : following ? 'fas fa-check' : 'fas fa-plus'" aria-hidden="true" />
                {{ $t(following ? "social.unfollow" : "social.follow") }}
            </button>
            <ProfileShare v-if="!record.made_private_at && !record.locked_at" :title="title" :url="url" />
            <UiDropdown v-if="!owner" trigger-class="profile-action profile-more" :label="$t('social.actions')">
                <template #trigger><i class="fas fa-ellipsis" aria-hidden="true" /></template>
                <button type="button" class="ui-menu-item" @click="$emit('followers')">{{ $t("social.followers") }}</button>
                <button type="button" class="ui-menu-item" @click="$emit('about')">{{ $t("social.about") }}</button>
                <template v-if="!library && !guest">
                    <div class="ui-menu-separator" />
                    <button type="button" class="ui-menu-item text-danger" @click="$emit('report')">{{ $t("social.report") }}</button>
                    <button type="button" class="ui-menu-item text-danger" @click="$emit('block')">{{ $t("social.block") }}</button>
                </template>
            </UiDropdown>
        </div>
        <div v-if="error" class="text-danger text-sm" role="alert">
            {{ $t("social.followError") }}
            <button type="button" class="social-read-more" @click="check">{{ $t("social.retry") }}</button>
        </div>
    </div>
</template>
<script>
import { profileShareUrl } from "@/profileLinks";
import ProfileShare from "./ProfileShare.vue";
export default {
    components: { ProfileShare },
    props: { library: Boolean, record: Object, owner: Boolean, guest: Boolean, title: String, member: Boolean, pending: Boolean, manager: Boolean, memberProfilePath: { type: String, default: '' } },
    emits: ["login", "books", "join", "followers", "about", "report", "block"],
    data: () => ({ ready: false, busy: false, error: false }),
    computed: {
        url() {
            return profileShareUrl(this.record, this.library);
        },
        following() {
            const store = this.$stores.follower;
            return !this.guest && store.followingSource === (this.library ? "library:" : "user:") + this.record.id && !!store.followingByMe;
        },
        payload() { return this.library ? { library_id: this.record.id } : { user_id: this.record.id }; }
    },
    mounted() { if (!this.guest && !this.owner) this.check(); },
    methods: {
        async check() {
            this.ready = this.error = false;
            try {
                await this.$actions[this.library ? "fetchLibraryFollowingByMe" : "fetchUserFollowingByMe"](this.payload);
                this.ready = true;
            } catch (error) {
                this.ready = error.response?.status === 404;
                this.error = !this.ready;
            }
        },
        async toggle() {
            if (!this.ready || this.busy) return;
            this.busy = true;
            this.error = false;
            const action = (this.following ? "unFollow" : "follow") + (this.library ? "Library" : "User") + "ByMe";
            try { await this.$actions[action](this.payload); }
            catch { this.error = true; }
            finally { this.busy = false; }
        }
    }
};
</script>
