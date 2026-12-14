<template>
    <ProfileCover library :src="coverUrl">
        <button
            type="button"
            :aria-label="$t('social.changeLibraryCover')"
            class="profile-change-cover"
            v-if="this.hasMemberPermission('library_edit')"
            @click="showUploadLibraryCoverModal = !showUploadLibraryCoverModal"
        >
            <i class="fa fa-camera"></i>
        </button>

        <UploadLibraryCoverModal
            :show="showUploadLibraryCoverModal"
            @updateVisibleState="showUploadLibraryCoverModal = $event"
            :library="library"
        />
    </ProfileCover>
</template>

<script>
import ProfileCover from "@/components/profile/ProfileCover.vue";
import UploadLibraryCoverModal from "@/views/library/UploadLibraryCoverModal";
export default {
  name: "LibraryCoverPhotoWithUpload",
  props: ["user", "library"],
  components: {
    ProfileCover,
    UploadLibraryCoverModal
  },
  async mounted() {},
  computed: {
    coverUrl() {
      let coverUrl;
      if (this.$stores.library.libraryCoverUrl == null) {
        coverUrl = "/libraries/" + this.library.id + "/cover-photo";
      } else {
        coverUrl = this.$stores.library.libraryCoverUrl;
      }
      return this.getApiUrl(coverUrl);
    }
  },
  methods: {
    didFinishedUploadCoverPhoto() {}
  },
  data: function () {
    return {
      showUploadLibraryCoverModal: false
    };
  }
};
</script>

<style scoped></style>
