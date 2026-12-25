<template>
    <ProfileLayout library :record="library" :member="!!membership" :pending="!!pending" :manager="hasMemberPermission('library_edit')" :member-profile-path="ownMemberPath"
        @join="showRequest = true" @followers="showFollowers = true">
        <template #cover><LibraryCoverPhotoWithUpload :library="library" /></template>
        <template #avatar><LibraryLogoWithUpload :library="library" size="128" /></template>
        <template #composer><CreateLibraryPost v-if="library.can_post_to_wall" :library="library" /></template>
        <template #summary="{ openAbout }">
            <section class="profile-summary">
                <h2>{{ copy.story }}</h2>
                <p v-if="library.about" class="profile-excerpt">{{ library.about }}</p>
                <p v-if="hours"><i class="far fa-clock" aria-hidden="true" />{{ hours }}</p>
                <p v-if="address" class="profile-contact"><i class="fas fa-location-dot" aria-hidden="true" />{{ address }}</p>
                <p v-if="phone" class="profile-contact"><i class="fas fa-phone" aria-hidden="true" /><a :href="phone">{{ library.phone || library.mobile }}</a></p>
                <p v-else-if="email" class="profile-contact"><i class="far fa-envelope" aria-hidden="true" /><a :href="email">{{ library.email }}</a></p>
                <p v-if="!library.about && !address && !phone && !email && !hours">{{ copy.noStory }}</p>
                <button type="button" class="profile-text-action" @click="openAbout">{{ $t("profilePage.details") }} <i class="fas fa-arrow-right" aria-hidden="true" /></button>
            </section>
        </template>
        <template #home><LibraryTimeline :library="library" activity /></template>
        <template #posts><LibraryTimeline :library="library" /></template>
        <template #tagged><PostFeed :source="'/api/libraries/' + library.id + '/tagged-posts'" :empty-message="$i18n.locale === 'bn' ? 'এখনও কোনো ট্যাগ করা পোস্ট নেই।' : 'No tagged posts yet.'" /></template>
        <template #books><ShowLibraryBooks :library="library" /></template>
        <template #members><ShowLibraryMembers :library="library" /></template>
        <template #library-details>
            <details class="library-facts">
                <summary>{{ copy.details }}</summary>
                <dl class="library-about-facts">
                    <div v-for="field in facts" :key="field.label">
                        <dt>{{ field.label }}</dt>
                        <dd>{{ field.value == null || field.value === '' ? copy.empty : field.value }}</dd>
                    </div>
                </dl>
            </details>
            <router-link v-if="membership" class="profile-action my-3" :to="{ path: ownMemberPath, query: { section: 'fees' } }">{{ $i18n.locale === 'bn' ? 'আমার সদস্য ফি ও রসিদ' : 'My fees and receipts' }}</router-link>
        </template>
    </ProfileLayout>
    <LibraryFollowersModal :show="showFollowers" :library="library" @updateVisibleState="showFollowers = $event" />
    <CreateLibraryMemberRequestModal :showMemberRequestModal="showRequest" :library="library"
        @onUpdateVisibleState="showRequest = $event" @onClickOk="requested = true" />
</template>
<script>
import { memberProfilePath } from "@/profileLinks";
import PostFeed from "@/views/post/PostFeed.vue";
import ProfileLayout from "@/components/profile/ProfileLayout.vue";
import LibraryLogoWithUpload from "./LibraryLogoWithUpload";
import LibraryCoverPhotoWithUpload from "./LibraryCoverPhotoWithUpload";
import LibraryTimeline from "./LibraryTimeline";
import CreateLibraryPost from "./CreateLibraryPost.vue";
import LibraryBookIssuedHistory from "./LibraryBookIssuedHistory";
import ShowLibraryBooks from "@/views/librarybook/ShowLibraryBooks";
import ShowLibraryMembers from "@/views/librarymember/ShowLibraryMembers";
import CreateLibraryMemberRequestModal from "@/views/librarymember/CreateLibraryMemberRequestModal";
import LibraryFollowersModal from "@/views/follower/LibraryFollowersModal.vue";
import { aboutText, addressText, clockTime, emailUrl, libraryFacts, phoneUrl } from "./aboutPresentation";

export default {
    name: "LibraryPager",
    components: { PostFeed, ProfileLayout, LibraryLogoWithUpload, LibraryCoverPhotoWithUpload, LibraryTimeline, CreateLibraryPost,
        ShowLibraryMembers, ShowLibraryBooks, LibraryFollowersModal, CreateLibraryMemberRequestModal,
        // Keep the existing dynamic issue-history registration without adding a public tab.
        // eslint-disable-next-line vue/no-unused-components
        LibraryBookIssuedHistory
    },
    data: () => ({ showFollowers: false, showRequest: false, requested: false }),
    computed: {
        ownMemberPath() { return this.membership?.id ? memberProfilePath({ id: this.membership.id, library_id: this.library.id }) : ''; },
        library() { return this.$stores.library.library; },
        membership() { return this.getMyLibraryMembership(this.library.id); },
        pending() { return this.requested || this.getMyLibraryMemberRequest(this.library.id); },
        copy() { return aboutText[this.$i18n.locale] || aboutText.en; },
        facts() { return libraryFacts(this.library, this.$i18n.locale); },
        address() { return addressText(this.library.address); },
        phone() { return phoneUrl(this.library.phone || this.library.mobile); },
        email() { return emailUrl(this.library.email); },
        hours() {
            const opens = clockTime(this.library.opening_time_at, this.$i18n.locale);
            const closes = clockTime(this.library.closing_time_at, this.$i18n.locale);
            return opens && closes ? opens + " – " + closes : "";
        }
    },
    mounted() {
        this.$stores.libraryFollower.fetchLibraryFollowers({ library_id: this.library.id }).catch(() => {});
    }
};
</script>
