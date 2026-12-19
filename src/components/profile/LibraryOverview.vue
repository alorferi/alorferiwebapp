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
                <button v-if="!signedIn" type="button" class="profile-action profile-primary" @click="$emit('select', 'about')">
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
                    <small>{{ $t('publicLibrary.' + entry.key) }}
                        <span v-if="entry.verified" class="library-about-verified">✓ {{ copy.verified }}</span>
                    </small>
                    <span dir="auto">{{ entry.text }}</span>
                </div>
                <i v-if="entry.external" class="fas fa-arrow-up-right-from-square" aria-hidden="true" />
            </a>
            <LibraryQr :key="record.id" :record="record" />
            <slot />
        </aside>
        <section class="guest-activity" :aria-busy="loading">
            <Loading v-if="loading" />
            <div v-else-if="failed" class="ui-empty-state">
                <p role="alert">{{ $t('social.requestError') }}</p>
                <button type="button" class="profile-action" @click="load">{{ $t('social.retry') }}</button>
            </div>
            <template v-else>
                <section v-for="group in groups" :key="group.type" class="guest-activity-group" :aria-label="group.type === 'book' ? record.name : $t(group.heading)">
                    <header class="library-section-heading">
                        <h2>{{ group.type === 'book' ? record.name : $t(group.heading) }}</h2>
                        <button type="button" class="library-more" :aria-label="(group.type === 'book' ? record.name : $t(group.heading)) + ' · ' + $t('social.more')"
                            @click="$emit('select', group.tab)">
                            {{ $t('social.more') }} <i class="fas fa-arrow-right" aria-hidden="true" />
                        </button>
                    </header>
                    <p v-if="!group.cards.length" class="ui-empty-state" role="status">{{ $t(group.empty) }}</p>
                    <article v-for="(card, index) in group.cards" :key="group.type + index" class="guest-card">
                        <header>
                            <img :src="logo" alt="" @error="useBrand" />
                            <div>
                                <strong>{{ record.name }}</strong>
                                <small>{{ $t(card.type === 'book' ? 'publicLibrary.book' : 'publicLibrary.update') }}
                                    · <time :datetime="card.at">{{ date(card.at) }}</time></small>
                            </div>
                        </header>
                        <button v-if="card.type === 'book'" type="button" class="guest-book" @click="$emit('select', 'books')">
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
                                :aria-label="$t('profilePage.details')" @click="$emit('select', 'posts')">
                                <img :src="card.image_url" alt="" loading="lazy" @error="broken[group.type + index] = true" />
                            </button>
                            <div class="guest-engage">
                                <button v-if="!signedIn" type="button" @click="$emit('select', 'posts')"><i class="far fa-thumbs-up" aria-hidden="true" /> {{ $t('social.like') }}</button>
                                <button v-if="!signedIn" type="button" @click="$emit('select', 'posts')"><i class="far fa-comment" aria-hidden="true" /> {{ $t('social.comment') }}</button>
                                <button type="button" @click="$emit('select', 'posts')">{{ $t('profilePage.details') }} <i class="fas fa-arrow-right" aria-hidden="true" /></button>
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
import LibraryQr from "./LibraryQr.vue";
import { getReaderPage } from "@/readerSeo";
import { aboutText, addressText, mapUrl, clockTime, emailUrl, phoneUrl, websiteUrl } from "@/views/library/aboutPresentation";
import { isLibraryOpen, weeklyHolidays } from "./guestHours";

export default {
    components: { Loading, LibraryQr },
    props: { record: { type: Object, required: true }, signedIn: Boolean },
    emits: ["select"],
    data() {
        return { activities: [], loading: true, failed: false, canStick: false, broken: {}, expanded: false, copyStatus: "", now: Date.now(), localZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    },
    computed: {
        copy() { return aboutText[this.$i18n.locale] || aboutText.en; },
        logo() {
            if (!this.signedIn) return this.record.image_url || brand;
            const url = this.record.logo_url;
            return url?.startsWith("/") ? this.$apiServerBaseUrl + url : url || brand;
        },
        groups() {
            return [
                { type: "book", tab: "books", heading: "publicLibrary.recentBooks", empty: "publicLibrary.noBooks" },
                { type: "post", tab: "posts", heading: "publicLibrary.recentPosts", empty: "publicLibrary.noPosts" }
            ].map(group => ({ ...group, cards: this.activities.filter(card => card.type === group.type).slice(0, 3) }));
        },
        bookCount() {
            const count = Number(this.record.total_books);
            return this.$t("preview.books", { count: this.$n(count) }, count);
        },
        contact() {
            if (this.signedIn) {
                const r = this.record;
                return {
                    address: addressText(r.address) || r.address?.address_line_1, map: mapUrl(r.location),
                    mobile: r.mobile, phone: r.phone, email: r.email, website: r.web_site_url, facebook: r.fb_page_url,
                    hours: r.opening_time_at || r.closing_time_at || r.off_days ? {
                        opens: r.opening_time_at, closes: r.closing_time_at, off_days: r.off_days, timezone: r.TIMEZONE
                    } : null
                };
            }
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
                verified: this.signedIn && ["mobile", "email"].includes(key) && !!this.record[key + "_verified_at"],
                key, icon, href, text: label || String(c[key]).replace(/^https?:\/\//, ""), external: /^https?:/.test(href)
            }));
        }
    },
    mounted() {
        if (this.record.made_private_at || this.record.locked_at) {
            this.loading = false;
        } else if (Array.isArray(this.record.public_activities)) {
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
                // The SEO loader already requested the anonymous preview for this route.
                if (this.signedIn) {
                    const { bootstrap } = await getReaderPage(this.$route);
                    if (this.controller.signal.aborted) return;
                    if (bootstrap?.profile?.attributes?.id === this.record.id && Array.isArray(bootstrap.activities)) {
                        this.activities = bootstrap.activities;
                        return;
                    }
                }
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
            if (event.target.getAttribute("src") !== brand) event.target.src = brand;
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
