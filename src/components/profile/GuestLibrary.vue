<template>
    <div class="guest-library">
        <aside ref="contactCard" class="guest-contact" :class="{ 'can-stick': canStick }" aria-labelledby="contact-heading">
            <h2 id="contact-heading">{{ $t('publicLibrary.about') }}</h2>
            <div v-if="record.about" class="guest-about">
                <p id="guest-library-about" :class="{ 'profile-excerpt': !expanded && record.about.length > 220 }" dir="auto">{{ record.about }}</p>
                <button v-if="record.about.length > 220" type="button" class="profile-text-action" :aria-expanded="expanded"
                    aria-controls="guest-library-about" @click="expanded = !expanded">
                    {{ $t(expanded ? 'publicLibrary.less' : 'profilePage.details') }}
                </button>
            </div>
            <div v-if="!hasContacts && !record.about" class="guest-intro">
                <p v-if="record.tagline" dir="auto">{{ record.tagline }}</p>
                <strong v-if="record.total_books != null">
                    <i class="fas fa-book-open" aria-hidden="true" />
                    {{ bookCount }}
                </strong>
                <button type="button" class="profile-action profile-primary" @click="$emit('login', 'about')">
                    <i class="fas fa-lock" aria-hidden="true" /> {{ $t('publicLibrary.loginDetails') }}
                </button>
            </div>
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
        <section class="guest-activity" :aria-busy="loading">
            <h2>{{ $t('publicLibrary.recent') }}</h2>
            <Loading v-if="loading" />
            <div v-else-if="failed" class="ui-empty-state">
                <p role="alert">{{ $t('social.requestError') }}</p>
                <button type="button" class="profile-action" @click="load">{{ $t('social.retry') }}</button>
            </div>
            <template v-else>
            <section v-for="group in groups" :key="group.type" class="guest-activity-group" :aria-label="$t(group.heading)">
                <h3>{{ $t(group.heading) }}</h3>
                <p v-if="!group.cards.length" class="ui-empty-state" role="status">{{ $t(group.empty) }}</p>
            <article v-for="(card, index) in group.cards" :key="group.type + index" class="guest-card">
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
                        <img v-if="card.image_url && !broken[group.type + index]" :src="card.image_url" loading="lazy" alt="" @error="broken[group.type + index] = true" />
                        <i v-else class="fas fa-book-open" aria-hidden="true" />
                    </span>
                    <span>
                        <strong>{{ card.title }}</strong>
                        <small v-if="card.authors?.length">{{ card.authors.join(', ') }}</small>
                        <span class="guest-more">{{ $t('profilePage.details') }} <i class="fas fa-arrow-right" aria-hidden="true" /></span>
                    </span>
                </button>
                <template v-else>
                    <h4 v-if="card.title">{{ card.title }}</h4>
                    <p v-if="card.excerpt">{{ card.excerpt }}</p>
                    <button v-if="card.image_url && !broken[group.type + index]" type="button" class="guest-image"
                        :aria-label="$t('profilePage.details')" @click="$emit('login', 'posts')">
                        <img :src="card.image_url" alt="" loading="lazy" @error="broken[group.type + index] = true" />
                    </button>
                    <div class="guest-engage">
                        <button type="button" @click="$emit('login', 'posts')"><i class="far fa-thumbs-up" aria-hidden="true" /> {{ $t('social.like') }}</button>
                        <button type="button" @click="$emit('login', 'posts')"><i class="far fa-comment" aria-hidden="true" /> {{ $t('social.comment') }}</button>
                        <button type="button" @click="$emit('login', 'posts')">{{ $t('profilePage.details') }} <i class="fas fa-arrow-right" aria-hidden="true" /></button>
                    </div>
                </template>
            </article>
            </section>
            </template>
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
        return { activities: [], loading: true, failed: false, canStick: false, broken: {}, expanded: false, copyStatus: "", now: Date.now(), localZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    },
    computed: {
        groups() {
            return [
                { type: "book", heading: "publicLibrary.recentBooks", empty: "publicLibrary.noBooks" },
                { type: "post", heading: "publicLibrary.recentPosts", empty: "publicLibrary.noPosts" }
            ].map(group => ({ ...group, cards: this.activities.filter(card => card.type === group.type).slice(0, 3) }));
        },
        bookCount() {
            const count = Number(this.record.total_books);
            return this.$t("preview.books", { count: this.$n(count) }, count);
        },
        contact() {
            const value = this.record.public_contacts;
            return value && typeof value === "object" && !Array.isArray(value) ? value : {};
        },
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
        if (Array.isArray(this.record.public_activities)) {
            this.activities = this.record.public_activities;
            this.loading = false;
        } else this.load();
        if (window.ResizeObserver) {
            this.cardObserver = new ResizeObserver(this.checkCardHeight);
            this.cardObserver.observe(this.$refs.contactCard);
            window.addEventListener("resize", this.checkCardHeight);
        }
        if (this.hours) this.timer = setInterval(() => { this.now = Date.now(); }, 30000);
    },
    beforeUnmount() {
        this.cardObserver?.disconnect();
        window.removeEventListener("resize", this.checkCardHeight);
        clearInterval(this.timer);
        this.controller?.abort();
    },
    methods: {
        checkCardHeight() {
            const card = this.$refs.contactCard;
            const top = parseFloat(getComputedStyle(card).top);
            this.canStick = top + card.offsetHeight + 16 <= window.innerHeight;
        },
        async load() {
            this.controller = new AbortController();
            this.loading = true;
            this.failed = false;
            try {
                const response = await this.$axios.get(this.$apiServerBaseUrl + "/api/public/libraries/" + encodeURIComponent(this.record.id) + "/activities", {
                    headers: { Authorization: null }, signal: this.controller.signal
                });
                this.activities = response.data.data;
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
