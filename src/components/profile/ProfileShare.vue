<template>
    <button class="profile-action profile-share" type="button" @click="open = true">
        <i class="fas fa-arrow-up-from-bracket" aria-hidden="true" />{{ $t("profilePage.share") }}
    </button>
    <UiModal v-model="open" :title="$t('profilePage.share')" centered hide-footer @opened="status = ''">
        <div class="profile-sharing">
            <strong>{{ title }}</strong>
            <img v-if="qr" :src="qr" width="216" height="216" :alt="$t('profilePage.scan')" />
            <p v-else>{{ $t('profilePage.qrUnavailable') }}</p>
            <label for="profile-public-link">{{ $t("profilePage.link") }}</label>
            <input id="profile-public-link" ref="link" class="ui-field" readonly :value="url" @focus="$event.target.select()" />
            <div class="flex flex-wrap gap-2 justify-center mt-3">
                <button type="button" class="ui-button ui-button-primary" @click="copy">
                    <i class="far fa-copy" aria-hidden="true" />{{ $t("profilePage.copy") }}
                </button>
                <button v-if="nativeShare" class="ui-button ui-button-light" type="button" @click="share">
                    <i class="fas fa-share-nodes" aria-hidden="true" />{{ $t("profilePage.share") }}
                </button>
            </div>
            <p role="status" class="text-primary mt-2 mb-0">{{ status ? $t(status) : '' }}</p>
        </div>
    </UiModal>
</template>
<script>
import { profileQr } from "./profileQr";
export default {
    props: { title: String, url: String },
    data: () => ({ open: false, status: "", nativeShare: typeof navigator.share === "function" }),
    computed: {
        qr() {
            return this.open ? profileQr(this.url) : "";
        }
    },
    methods: {
        async copy() {
            try {
                await navigator.clipboard.writeText(this.url);
                this.status = "profilePage.copied";
            } catch {
                this.$refs.link?.select();
                this.status = "profilePage.copyManual";
            }
        },
        async share() {
            try { await navigator.share({ title: this.title, url: this.url }); }
            catch (error) { if (error.name !== "AbortError") await this.copy(); }
        }
    }
};
</script>
