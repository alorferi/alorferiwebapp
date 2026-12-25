<template>
    <ProfileLayout :record="user" :owner="isItMe(user)" @followers="showFollowers = true"
        @following="showFollowing = true" @report="report = true" @block="block = true">
        <template #cover><UserCoverPhotoWithUpload :user="user" /></template>
        <template #avatar><UserPhotoWithUpload :user="user" size="128" /></template>
        <template #summary="{ openAbout }"><UserAbout :user="user" compact @expand="openAbout" /></template>
        <template #posts><UserTimeline :user="user" /></template>
        <template v-if="isItMe(user)" #memberships><MyMemberships :user-id="user.id" /></template>
        <template #about><UserAbout :user="user" /></template>
    </ProfileLayout>
    <UserFollowersModal :show="showFollowers" @updateVisibleState="showFollowers = $event" :user="user" />
    <UserFollowingListModal :show="showFollowing" @updateVisibleState="showFollowing = $event" :user="user" />
    <CreateReportModal :show="report" @updateVisibleState="report = $event" :user="user"
        complainable_type="User" :complainable_id="user.id" />
    <CreateBlockModal :show="block" @updateVisibleState="block = $event" :user="user"
        blockable_type="User" :blockable_id="user.id" @didFinish="didFinishBlockingUser" />
</template>
<script>
import MyMemberships from "@/components/profile/MyMemberships.vue";
import ProfileLayout from "@/components/profile/ProfileLayout.vue";
import UserPhotoWithUpload from "./UserPhotoWithUpload";
import UserTimeline from "./UserTimeline";
import UserAbout from "./UserAbout";
import UserFollowersModal from "@/views/follower/UserFollowersModal.vue";
import UserFollowingListModal from "@/views/follower/UserFollowingListModal.vue";
import UserCoverPhotoWithUpload from "./UserCoverPhotoWithUpload.vue";
import CreateReportModal from "@/views/complain/CreateReportModal.vue";
import CreateBlockModal from "@/views/complain/CreateBlockModal.vue";

export default {
    name: "UserPager",
    props: { user: Object },
    components: { MyMemberships, ProfileLayout, UserPhotoWithUpload, UserTimeline, UserAbout, UserFollowersModal, UserFollowingListModal,
        UserCoverPhotoWithUpload, CreateReportModal, CreateBlockModal },
    data: () => ({ showFollowers: false, showFollowing: false, report: false, block: false }),
    mounted() {
        this.$stores.userFollower.fetchUserFollowers({ user_id: this.user.id }).catch(() => {});
        this.$stores.userFollowing.fetchUserFollowings({ user_id: this.user.id }).catch(() => {});
    },
    methods: {
        didFinishBlockingUser() {
            this.$stores.post.removePostsOfUser(this.user);
            this.$router.push({ name: "home" });
        }
    }
};
</script>
