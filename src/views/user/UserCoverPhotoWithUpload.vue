<template>
    <ProfileCover :src="userCoverUrl">
        <button
            type="button"
            :aria-label="$t('social.changeCover')"
            class="profile-change-cover"
            v-if="this.isItMe(this.user)"
            @click="showUploadMyCoverModal = !showUploadMyCoverModal"
        >
            <i class="fa fa-camera"></i>
        </button>

        <UploadMyCoverModal :show="showUploadMyCoverModal" @updateVisibleState="showUploadMyCoverModal = $event" />
    </ProfileCover>
</template>

<script>
import ProfileCover from "@/components/profile/ProfileCover.vue";
import UploadMyCoverModal from "@/views/user/UploadMyCoverModal";
export default {
  name: "UserCoverPhotoWithUpload",
  props: ["user"],
  components: {
    ProfileCover,
    UploadMyCoverModal
  },
  async mounted() {},
  computed: {
    userCoverUrl() {
      const path = "/users/" + this.user.id + "/cover-photo";
      const uploaded = this.$stores.user.activeUserCoverUrl;
      return this.getApiUrl(this.isItMe(this.user) && uploaded?.split("?")[0] === path ? uploaded : path);
    }
  },
  methods: {},
  data: function () {
    return {
      showUploadMyCoverModal: false
    };
  }
};
</script>

<style scoped></style>
