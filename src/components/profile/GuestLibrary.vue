<template>
    <div class="guest-library" :class="{ 'has-contacts': hasContacts }">
        <aside v-if="hasContacts" class="guest-contact" aria-labelledby="contact-heading">
            <h2 id="contact-heading">{{ $t('publicLibrary.contacts') }}</h2>
            <div v-if="hours" class="guest-hours">
                <i class="far fa-clock" aria-hidden="true" />
                <div>
                    <strong v-if="open !== null" :class="{ closed: !open }">{{ $t(open ? 'publicLibrary.open' : 'publicLibrary.closed') }}</strong>
                    <p v-if="start && end">{{ start }} – {{ end }}</p>
                    <p v-else-if="start || end">{{ $t(start ? 'publicLibrary.opens' : 'publicLibrary.closes') }} {{ start || end }}</p>
                    <small v-if="holidays">{{ $t('publicLibrary.off') }} {{ holidays }}</small>
                    <small v-if="hours.timezone && hours.timezone !== localZone">{{ hours.timezone }}</small>
                </div>
            </div>
            <div v-if="contact.address" class="contact-row">
                <i class="fas fa-location-dot" aria-hidden="true" />
                <div>
                    <small>{{ $t('publicLibrary.address') }}</small>
                    <p ref="address">{{ contact.address }}</p>
                    <button type="button" class="copy-address" @click="copyAddress"><i class="far fa-copy" aria-hidden="true" />
                        {{ $t('publicLibrary.copy') }}</button>
                    <small role="status">{{ copyStatus }}</small>
                </div>
            </div>
            <a v-for="entry in links" :key="entry.key" class="contact-row" :href="entry.href"
               :target="entry.external ? '_blank' : undefined" rel="noopener noreferrer">
                <i :class="entry.icon" aria-hidden="true" />
                <div>
                    <small>{{ $t('publicLibrary.' + entry.key) }}</small>
                    <span dir="auto">{{ entry.text }}</span>
                </div>
                <i v-if="entry.external" class="fas fa-arrow-up-right-from-square" aria-hidden="true" />
            </a>
        </aside>
        <section v-if="loading || failed || activities.length" class="guest-activity" :aria-busy="loading">
            <h2>{{ $t('publicLibrary.recent') }}</h2>
            <Loading v-if="loading" />
            <div v-else-if="failed" class="ui-empty-state">
                <p role="alert">{{ $t('social.requestError') }}</p>
                <button type="button" class="profile-action" @click="load">{{ $t('social.retry') }}</button>
            </div>
            <article v-for="(card, index) in activities" :key="index" class="guest-card">
                <header>
                    <img :src="record.image_url" alt="" @error="useBrand" />
                    <div>
                        <strong>{{ record.name }}</strong>
                        <small>{{ $t(card.type === 'book' ? 'publicLibrary.book' : 'publicLibrary.update') }}
                            · <time :datetime="card.at">{{ date(card.at) }}</time></small>
                    </div>
                </header>
                <button v-if="card.type === 'book'" type="button" class="guest-book" @click="$emit('login', 'books')">
                    <span class="guest-book-cover">
                        <img v-if="card.image_url && !broken[index]" :src="card.image_url" loading="lazy" alt="" @error="broken[index] = true" />
                        <i v-else class="fas fa-book-open" aria-hidden="true" />
                    </span>
                    <span>
                        <strong>{{ card.title }}</strong>
                        <small v-if="card.authors?.length">{{ card.authors.join(', ') }}</small>
                        <span class="guest-more">{{ $t('profilePage.details') }} <i class="fas fa-arrow-right" aria-hidden="true" /></span>
                    </span>
                </button>
                <template v-else>
                    <h3 v-if="card.title">{{ card.title }}</h3>
                    <p v-if="card.excerpt">{{ card.excerpt }}</p>
                    <button v-if="card.image_url && !broken[index]" type="button" class="guest-image"
                        :aria-label="$t('profilePage.details')" @click="$emit('login', 'posts')">
                        <img :src="card.image_url" alt="" loading="lazy" @error="broken[index] = true" />
                    </button>
                    <div class="guest-engage">
                        <button type="button" @click="$emit('login', 'posts')"><i class="far fa-thumbs-up" aria-hidden="true" /> {{ $t('social.like') }}</button>
                        <button type="button" @click="$emit('login', 'posts')"><i class="far fa-comment" aria-hidden="true" /> {{ $t('social.comment') }}</button>
                        <button type="button" @click="$emit('login', 'posts')">{{ $t('profilePage.details') }} <i class="fas fa-arrow-right" aria-hidden="true" /></button>
                    </div>
                </template>
            </article>
        </section>
    </div>
</template>

<script>
import Loading from "@/components/Loading";
import brand from "@/assets/images/defaults/alorferi_logo_brand.png";
import { clockTime, emailUrl, phoneUrl, websiteUrl } from "@/views/library/aboutPresentation";
import { isLibraryOpen, weeklyHolidays } from "./guestHours";

export default {
    components: { Loading },
    props: { record: { type: Object, required: true } },
    emits: ["login"],
    data() {
        return { activities: [], loading: true, failed: false, broken: {}, copyStatus: "", now: Date.now(), localZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    },
    computed: {
        contact() { return this.record.public_contacts || {}; },
        hours() { return this.contact.hours; },
        start() { return clockTime(this.hours?.opens, this.$i18n.locale); },
        end() { return clockTime(this.hours?.closes, this.$i18n.locale); },
        holidays() { return weeklyHolidays(this.hours?.off_days, this.$i18n.locale); },
        open() { return isLibraryOpen(this.hours, this.now); },
        hasContacts() { return this.contact.address || this.hours || this.links.length > 0; },
        links() {
            const c = this.contact;
            return [
                ["map", "fas fa-map-location-dot", websiteUrl(c.map), this.$t("publicLibrary.directions")],
                ["mobile", "fas fa-mobile-screen", phoneUrl(c.mobile)],
                ["phone", "fas fa-phone", phoneUrl(c.phone)],
                ["email", "far fa-envelope", emailUrl(c.email)],
                ["website", "fas fa-globe", websiteUrl(c.website)],
                ["facebook", "fab fa-facebook", websiteUrl(c.facebook)]
            ].filter(([, , href]) => href).map(([key, icon, href, label]) => ({
                key, icon, href, text: label || c[key].replace(/^https?:\/\//, ""), external: /^https?:/.test(href)
            }));
        }
    },
    mounted() {
        this.load();
        if (this.hours) this.timer = setInterval(() => { this.now = Date.now(); }, 30000);
    },
    beforeUnmount() {
        clearInterval(this.timer);
        this.controller?.abort();
    },
    methods: {
        async load() {
            this.controller = new AbortController();
            this.loading = true;
            this.failed = false;
            try {
                const response = await this.$axios.get(this.$apiServerBaseUrl + "/api/public/libraries/" + encodeURIComponent(this.record.id) + "/activities", {
                    headers: { Authorization: null }, signal: this.controller.signal
                });
                this.activities = response.data.data.slice(0, 3);
            } catch (error) {
                this.failed = !this.controller.signal.aborted && error.response?.status !== 404;
            } finally {
                this.loading = false;
            }
        },
        date(value) {
            const time = new Date(value);
            return Number.isNaN(time.getTime()) ? "" : time.toLocaleString(this.$i18n.locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
        },
        useBrand(event) {
            if (event.target.src !== brand) event.target.src = brand;
        },
        async copyAddress() {
            try {
                await navigator.clipboard.writeText(this.contact.address);
                this.copyStatus = this.$t("publicLibrary.copied");
            } catch {
                const range = document.createRange();
                range.selectNodeContents(this.$refs.address);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                this.copyStatus = this.$t("publicLibrary.manual");
            }
        }
    }
};
</script>
