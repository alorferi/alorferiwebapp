<template>
    <div>
        <UiModal
            :busy="is_loading"
            :title="$t('social.memberRequest')"
            @opened="initModal"
            :ok-title="$t('profilePage.send')"
            v-model="showMemberRequestModalLocal"
            @confirm="handleOk"
            @cancel="$emit('onClickCancel')"
            centered
            persistent
        >
            <div class="flex items-center gap-3 mb-4">
                <LibraryLogo :library="library" size="48" />
                <strong class="min-w-0 break-words">{{ library.name }}</strong>
            </div>
            <label class="flex items-start gap-3 cursor-pointer" for="iAgreeCheckbox">
                <input id="iAgreeCheckbox" v-model="iAgree" type="checkbox" class="mt-1 size-5 shrink-0" />
                {{ $t("profilePage.consent") }}
            </label>
            <p v-if="error_message" role="alert" class="mt-3 text-danger">{{ error_message }}</p>
        </UiModal>
    </div>
</template>

<script>
import LibraryLogo from "../library/LibraryLogo.vue";
export default {
    name: "CreateLibraryMemberRequestModal",
    components: { LibraryLogo },
    props: { showMemberRequestModal: Boolean, library: Object },
    emits: ["onClickCancel", "onClickOk", "onUpdateVisibleState"],
    data: () => ({ is_loading: false, iAgree: false, error_message: null }),
    computed: {
        showMemberRequestModalLocal: {
            get() { return this.showMemberRequestModal; },
            set(value) { this.$emit("onUpdateVisibleState", value); }
        }
    },
    methods: {
        initModal() {
            this.iAgree = false;
            this.error_message = null;
        },
        async handleOk() {
            if (this.is_loading) return;
            if (!this.iAgree) {
                this.error_message = this.$t("profilePage.consentError");
                return;
            }
            this.is_loading = true;
            this.error_message = null;
            try {
                const store = this.$stores.libraryMemberRequest;
                await store.createLibraryMemberRequest({ library_id: this.library.id });
                this.$emit("onClickOk", store.myLibraryMemberRequest);
                this.showMemberRequestModalLocal = false;
            } catch (error) {
                this.error_message = error.response?.data?.message || this.$t("social.requestError");
            } finally {
                this.is_loading = false;
            }
        }
    }
};
</script>
