<template>
    <section class="library-about-page" :class="{ 'library-about-embedded': Boolean(library) }" :aria-busy="loading">
        <div v-if="loading" class="library-about-panel library-about-loading" role="status"><Loading /><p>{{ copy.loading }}</p></div>
        <div v-else-if="error" class="library-about-panel" role="alert"><p>{{ copy.error }}</p><button class="library-about-button" type="button" @click="load">{{ copy.retry }}</button></div>
        <template v-else-if="record">
            <header v-if="!library" class="library-about-hero">
                <div class="library-about-identity"><img v-if="record.logo_url && !logoFailed" class="library-about-logo" :src="logoUrl" alt="" @error="logoFailed = true" /><span v-else class="library-about-logo library-about-logo-fallback" aria-hidden="true"><i class="fas fa-landmark" /></span>
                    <div class="library-about-heading"><p class="library-about-eyebrow">{{ copy.eyebrow }}</p><h1>{{ record.name }}</h1><span v-if="record.is_verified" class="library-about-verified"><span aria-hidden="true">✓</span> {{ copy.verifiedLibrary }}</span><p class="library-about-address">{{ address || copy.noAddress }}</p></div>
                    <router-link v-if="canManage" class="library-about-button library-about-button-primary" :to="editRoute"><i class="fas fa-pen" aria-hidden="true" />{{ copy.edit }}</router-link>
                </div>
                <dl class="library-about-stats"><div v-for="item in stats" :key="item.key"><dt><i :class="'fas fa-' + item.icon" aria-hidden="true" /> {{ item.label }}</dt><dd>{{ number(record[item.key]) }}</dd></div></dl>
                <nav class="library-about-tabs" :aria-label="copy.eyebrow"><router-link :to="homePath">{{ copy.home }}</router-link><router-link :to="{ path: homePath, query: { tab: 'about' } }" aria-current="page">{{ copy.about }}</router-link></nav>
            </header>
            <div class="library-about-grid">
                <div class="library-about-main">
                    <section class="library-about-panel" aria-labelledby="library-about-story-title"><h2 id="library-about-story-title"><span><i class="fas fa-book-reader" aria-hidden="true" /></span>{{ copy.story }}</h2>
                        <div v-if="record.about" id="library-about-story" class="library-about-story library-about-story-plain" :class="{ 'is-collapsed': longStory && !expanded }">{{ record.about }}</div>
                        <p v-else class="library-about-empty">{{ copy.noStory }} <router-link v-if="canManage" :to="editRoute">{{ copy.addStory }} →</router-link></p>
                        <button v-if="longStory" type="button" class="library-about-text-button" :aria-expanded="expanded" aria-controls="library-about-story" @click="expanded = !expanded">{{ expanded ? copy.less : copy.more }} <span aria-hidden="true">{{ expanded ? '↑' : '↓' }}</span></button>
                    </section>
                    <section class="library-about-panel" aria-labelledby="library-about-contact-title"><h2 id="library-about-contact-title"><span><i class="fas fa-comments" aria-hidden="true" /></span>{{ copy.contact }}</h2><dl class="library-about-contacts"><div v-for="contact in contacts" :key="contact.key" class="library-about-contact"><span class="library-about-contact-icon"><i :class="'fas fa-' + contact.icon" aria-hidden="true" /></span><div><dt>{{ contact.label }} <span v-if="contact.verified && contact.value" class="library-about-verified"><span aria-hidden="true">✓</span> {{ copy.verified }}</span></dt><dd><a v-if="contact.href" :href="contact.href" :target="contact.key === 'web_site_url' ? '_blank' : undefined" :rel="contact.key === 'web_site_url' ? 'noopener noreferrer' : undefined">{{ contact.value }} <span aria-hidden="true">↗</span></a><template v-else>{{ contact.value || copy.empty }}</template></dd></div></div></dl></section>
                    <section class="library-about-panel" aria-labelledby="library-about-details-title"><h2 id="library-about-details-title"><span><i class="fas fa-info-circle" aria-hidden="true" /></span>{{ copy.details }}</h2><dl class="library-about-facts"><div v-for="field in facts" :key="field.label"><dt>{{ field.label }}</dt><dd>{{ field.value == null || field.value === '' ? copy.empty : field.value }}</dd></div></dl></section>
                </div>
                <aside class="library-about-side" :aria-label="copy.location">
                    <section class="library-about-panel" aria-labelledby="library-about-location-title"><h2 id="library-about-location-title"><span><i class="fas fa-map-marker-alt" aria-hidden="true" /></span>{{ copy.location }}</h2><p class="library-about-location">{{ address || copy.noAddress }}</p><a v-if="map" class="library-about-button" :href="map" target="_blank" rel="noopener noreferrer">{{ copy.map }} <span aria-hidden="true">↗</span></a></section>
                    <section class="library-about-panel" aria-labelledby="library-about-hours-title"><h2 id="library-about-hours-title"><span><i class="fas fa-clock" aria-hidden="true" /></span>{{ copy.schedule }}</h2><dl class="library-about-facts library-about-hours"><div v-for="field in hours" :key="field.label"><dt>{{ field.label }}</dt><dd>{{ field.value || copy.empty }}</dd></div></dl><p class="library-about-note">{{ copy.visitHint }}</p></section>
                    <LibraryQr :key="record.id" :record="record" />
                </aside>
            </div>
        </template>
    </section>
</template>
<script>
import { canonicalProfile, profilePath } from '@/profileLinks';
import LibraryQr from '@/components/profile/LibraryQr.vue';
import Loading from '@/components/Loading';
import { aboutText, addressText, clockTime, emailUrl, libraryFacts, mapUrl, phoneUrl, websiteUrl } from './aboutPresentation';
import '@/styles/library-about.css';
export default {
    name: 'LibraryAbout', components: { Loading, LibraryQr }, props: { library: Object },
    data() { return { loading: !this.library, error: false, expanded: false, logoFailed: false, requestVersion: 0 }; },
    computed: {
        copy() { return aboutText[this.$i18n.locale] || aboutText.en; },
        record() { return this.library || this.$stores.library.library; },
        address() { return addressText(this.record?.address); },
        map() { return mapUrl(this.record?.location); },
        logoUrl() { const url = this.record?.logo_url; return url?.startsWith('/') ? this.$apiServerBaseUrl + url : url; },
        homePath() { return profilePath(this.record, true); },
        editRoute() { return { name: 'library-edit', params: { id: this.record.id } }; },
        canManage() { const member = this.$stores.libraryMember?.myLibraryMembership; const user = this.$stores.user?.activeUser; return Boolean(member && member.library_id === this.record?.id && member.user_id === user?.id && member.roles?.some(role => role.permissions?.some(permission => permission.name === 'library_edit'))); },
        longStory() { return (this.record?.about?.length || 0) > 500; },
        stats() { return [{ key: 'total_books', label: this.copy.books, icon: 'book-open' }, { key: 'total_members', label: this.copy.members, icon: 'users' }, { key: 'total_bookshelves', label: this.copy.shelves, icon: 'layer-group' }]; },
        contacts() { return [{ key: 'mobile', label: this.copy.mobile, value: this.record.mobile, verified: Boolean(this.record.mobile_verified_at), href: phoneUrl(this.record.mobile), icon: 'phone-alt' }, { key: 'email', label: this.copy.email, value: this.record.email, verified: Boolean(this.record.email_verified_at), href: emailUrl(this.record.email), icon: 'envelope' }, ...(this.record.phone ? [{ key: 'phone', label: this.copy.phone, value: this.record.phone, href: phoneUrl(this.record.phone), icon: 'phone' }] : []), { key: 'web_site_url', label: this.copy.website, value: this.record.web_site_url, href: websiteUrl(this.record.web_site_url), icon: 'globe' }]; },
        facts() { return libraryFacts(this.record, this.$i18n.locale, Boolean(this.library)); },
        hours() { return [{ label: this.copy.opening, value: clockTime(this.record.opening_time_at, this.$i18n.locale) }, { label: this.copy.closing, value: clockTime(this.record.closing_time_at, this.$i18n.locale) }, { label: this.copy.offDays, value: this.record.off_days ? this.copy.days.filter((day, index) => this.record.off_days & (1 << index)).join(', ') : null }, { label: this.copy.timezone, value: this.record.TIMEZONE }]; }
    },
    watch: { '$route.params.id'() { if (!this.library) this.load(); }, 'library.id'() { this.expanded = false; this.logoFailed = false; } },
    mounted() { if (!this.library) this.load(); },
    beforeUnmount() { this.requestVersion++; },
    methods: {
        number(value) { return value == null || value === '' ? '—' : new Intl.NumberFormat(this.$i18n.locale === 'bn' ? 'bn-BD' : 'en').format(Number(value)); },
        async load() {
            const version = ++this.requestVersion;
            this.loading = true; this.error = false; this.expanded = false; this.logoFailed = false;
            try {
                await this.$stores.library.fetchLibrary(this.$route.params.id);
                if (version !== this.requestVersion) return;
                const destination = canonicalProfile(this.$route, this.record, true);
                if (destination) return await this.$router.replace(destination);
                if (this.$stores.libraryMember?.fetchMyLibraryMembership) {
                    try { await this.$stores.libraryMember.fetchMyLibraryMembership(this.record.id); } catch { /* Readable without edit permission. */ }
                }
            } catch { if (version === this.requestVersion) this.error = true; }
            finally { if (version === this.requestVersion) this.loading = false; }
        }
    }
};
</script>
