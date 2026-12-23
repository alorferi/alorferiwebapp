<template>
    <div>
        <!-- <div class="card"> -->
        <UiModal
            :busy="is_loading"
            ref="modal"
            :title="modalTile"
            v-model="showLocal"
            @opened="showModal"
            @closed="hideModal"
            :ok-title="submitLabel"
            @confirm="handleOk"
            centered
        >
            <div class="flex items-center mb-4">
                <UserPhoto :user="activeUser" size="16"></UserPhoto>

                <div class="ml-2">
                    {{ activeUser.first_name }} {{ activeUser.surname }}
                    {{ activeUser.nickname }}
                </div>
            </div>
            <form ref="form" @submit.stop.prevent="handleSubmit" class="mb-2">
                <textarea
                    aria-label="Discussion"
                    class="ui-field"
                    id="textarea"
                    v-model="body"
                    placeholder="What do you want to discussion about?"
                    rows="4"
                    :aria-invalid="bodyState === false ? 'true' : undefined"
                    :required="!title.trim() && !imgFile && !imgUrl"
                >
                </textarea>

                <Loading v-if="is_loading"></Loading>
                <div class="flex justify-center m-2">
                    <img v-if="imgUrl" :src="imgUrl" style="max-width: 460px; max-height: 320px" />
                </div>

                <UiFileInput
                    v-model="imgFile"
                    accept="image/*"
                    placeholder="Choose an image or drop it here..."
                    @change="onFileChange"
                ></UiFileInput>
                <PostLibraryPicker v-if="show" :model-value="locationLibrary" :preferred-library-id="wallLibraryId" :disabled="is_loading" @update:modelValue="setLocation" />
            </form>
            <p v-if="requestError" role="alert" class="mt-3 text-danger">{{ requestError }}</p>
        </UiModal>
        <!-- </div> -->
    </div>
</template>

<script>
import { requestErrorMessage } from "@/components/ui/requestError";
import PostLibraryPicker from "./PostLibraryPicker.vue";
import UserPhoto from "../user/UserPhoto";
import Loading from "@/components/Loading";
// import ImageUploader from "vue-image-upload-resize";

export default {
  emits: ["updateVisibleState"],
  name: "CreateOrEditPostModal",
  components: {
    UserPhoto,
    PostLibraryPicker,
    // ImageUploader,
    Loading
  },
  beforeUnmount() {
    if (this.imgUrl && this.imgUrl.startsWith("blob:")) URL.revokeObjectURL(this.imgUrl);
  },
  mounted: function () {},
  props: ["show", "post", "postable_type", "postable_id"],
  computed: {
    wallLibraryId() {
      const id = this.post ? (this.post.postable_type === 'App\\Models\\Library' ? (this.post.postable?.id || this.post.postable_id) : null) : this.newWallId;
      return id == null ? null : String(id);
    },
    newWallId() {
      return !this.post && ['library', 'Library', 'App\\Models\\Library'].includes(this.postable_type) ? this.postable_id : null;
    },
    submitLabel() {
      return this.$stores.language.activeLanguage === 'bn' ? (this.post ? 'পরিবর্তন সংরক্ষণ' : 'পোস্ট করুন') : (this.post ? 'Save changes' : 'Post');
    },
    activeUser() {
      return this.$stores.user.activeUser;
    },
    showLocal: {
      get: function () {
        return this.show;
      },
      set: function (value) {
        this.$emit("updateVisibleState", value);
      }
    }
  },
  data() {
    return {
      locationLibrary: null,
      locationChanged: false,
      title: this.post == null || this.post.title == null ? "" : this.post.title,
      body: this.post == null || this.post.body == null ? "" : this.post.body,
      bodyState: null,
      imgUrl: null,
      imgFile: null,
      hasImage: false,
      requestError: "",
      is_loading: false,
      modalTile: this.post == null ? this.$t('write_a_discussion') : this.$t('edit_a_discussion')
    };
  },
  methods: {
    onFileChange(file) {
      if (this.imgUrl && this.imgUrl.startsWith("blob:")) URL.revokeObjectURL(this.imgUrl);
      this.imgFile = file;
      this.imgUrl = file ? URL.createObjectURL(file) : (this.post?.image_url ? this.getApiUrl(this.post.image_url) : null);
    },
    setLocation(library) {
      this.locationLibrary = library;
      this.locationChanged = true;
    },
    async createOrUpdatePostAction() {
      const formData = new FormData();
      if (this.imgFile) formData.append('image', this.imgFile);
      formData.append('title', this.title || '');
      formData.append('body', this.body || '');
      if (this.newWallId) formData.append('library_id', this.newWallId);
      if (this.locationChanged) formData.append('location_library_id', this.locationLibrary?.id || '');
      this.requestError = '';
      this.is_loading = true;
      try {
        const packet = { overhead: { post: this.post }, formData };
        if (this.post) await this.$stores.userPost.updateUserPost(packet);
        else await this.$stores.userPost.storeUserPost(packet);
        this.hidePostModal();
      } catch (error) {
        this.requestError = requestErrorMessage(error, this.$stores.language.activeLanguage);
      } finally {
        this.is_loading = false;
      }
    },
    checkFormValidity() {
      const valid = this.$refs.form.checkValidity();
      this.bodyState = valid;
      return valid;
    },
    showModal() {
      this.clearData();
      if (this.post) this.showData();
    },
    hideModal() {
      this.clearData();
    },
    clearData() {
      this.requestError = "";
      if (this.imgUrl && this.imgUrl.startsWith("blob:")) URL.revokeObjectURL(this.imgUrl);
      this.locationLibrary = null;
      this.locationChanged = false;
      this.title = "";
      this.body = "";
      this.imgUrl = null;
      this.imgFile = null;
      this.bodyState = null;
    },
    showData() {
      this.title = this.post.title || '';
      this.body = this.post.body || '';
      this.imgUrl = this.post.image_url ? this.getApiUrl(this.post.image_url) : null;
      this.locationLibrary = this.post.location_library || null;
      this.imgFile = null;
      this.bodyState = null;
    },
    handleOk() {
      // Prevent modal from closing
      // Trigger submit handler
      this.handleSubmit();
    },
    handleSubmit() {
      if (this.is_loading) return;
      // Exit when the form isn't valid
      if (!this.checkFormValidity()) {
        return;
      }
      // Subit data to backend server
      this.createOrUpdatePostAction();
    },
    hidePostModal() {
      // Hide the modal manually
      this.$nextTick(() => {
        this.showLocal = false;
      });
    }
  }
};
</script>

<style scoped>
#fileInput {
    display: none;
}
h1,
h2 {
    font-weight: normal;
}
ul {
    list-style-type: none;
    padding: 0;
}
li {
    display: inline-block;
    margin: 0 10px;
}
a {
    color: var(--color-primary);
}
.my-8 {
    margin-top: 4rem;
    margin-bottom: 4rem;
}
</style>
