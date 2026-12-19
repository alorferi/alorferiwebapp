<template>
    <section v-if="!record.made_private_at && !record.locked_at" class="library-sharing library-about-panel"
        aria-labelledby="library-about-share-title">
        <h2 id="library-about-share-title"><span><i class="fas fa-qrcode" aria-hidden="true" /></span>{{ copy.share }}</h2>
        <p class="library-about-note">{{ copy.scan }}</p>
        <button v-if="qr && !failed" type="button" class="library-qr-toggle" :aria-label="copy.qr"
            :aria-pressed="enlarged" @click="enlarged = !enlarged">
            <img class="library-about-qr" :src="qr" :width="size" :height="size" :alt="copy.qr" @error="failed = true" />
        </button>
        <p v-else class="library-about-empty">{{ copy.qrError }}</p>
        <label for="library-share-link" class="library-about-link-label">{{ copy.link }}</label>
        <input id="library-share-link" ref="link" class="library-about-share-input" :value="url" readonly @focus="$event.target.select()" />
        <button class="library-about-button" type="button" @click="copyLink">
            <i class="far fa-copy" aria-hidden="true" /> {{ copy.copy }}
        </button>
        <p class="library-about-status" role="status">{{ status ? copy[status] : '' }}</p>
    </section>
</template>

<script>
import { profileShareUrl } from "@/profileLinks";
import { aboutText } from "@/views/library/aboutPresentation";
import { profileQr } from "./profileQr";
import "@/styles/library-about.css";

export default {
    props: { record: { type: Object, required: true } },
    data: () => ({ enlarged: false, failed: false, status: "" }),
    computed: {
        copy() { return aboutText[this.$i18n.locale] || aboutText.en; },
        url() { return profileShareUrl(this.record, true); },
        size() { return this.enlarged ? 294 : 144; },
        qr() {
            try { return profileQr(this.url); }
            catch { return ""; }
        }
    },
    methods: {
        async copyLink() {
            try {
                await navigator.clipboard.writeText(this.url);
                this.status = "copied";
            } catch {
                this.$refs.link?.select();
                this.status = "copyFallback";
            }
        }
    }
};
</script>
