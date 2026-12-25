<template>
    <div class="profile-page" :class="{ 'profile-public': guest, 'profile-library': library }">
        <article class="profile-header">
            <slot name="cover">
                <ProfileCover :src="record.cover_url" :library="library" guest @authenticate="login()" />
            </slot>
            <div class="profile-identity social-identity">
                <div class="profile-avatar-frame">
                    <slot name="avatar">
                        <button type="button" class="profile-avatar" @click="login()">
                            <img :src="failed ? brand : record.image_url" :alt="title" @error="failed = true" />
                        </button>
                    </slot>
                </div>
                <div class="profile-name">
                    <h1>{{ title }} <i v-if="library && !guest && record.is_verified" class="fas fa-circle-check" role="img" :aria-label="$t('profilePage.verified')" :title="$t('profilePage.verified')" /></h1>
                    <p v-if="library && record.tagline">{{ record.tagline }}</p>
                    <p v-if="address" class="profile-location"><i class="fas fa-location-dot" aria-hidden="true" />{{ address }}</p>
                    <p v-if="handle" class="profile-handle">@{{ handle }}</p>
                </div>
                <div v-if="library || !guest" class="profile-stats">
                    <button v-for="stat in statistics" :key="stat.key" type="button" @click="stat.open">
                        <strong>{{ number(stat.value) }}</strong>{{ $t("social." + stat.key) }}
                    </button>
                </div>
                <ProfileActions :record="record" :library="library" :owner="owner" :title="title" :guest="guest"
                    :member="member" :pending="pending" :manager="manager" :member-profile-path="memberProfilePath"
                    @books="select('books', true)" @about="select('about')" @login="login()"
                    @join="$emit('join')" @followers="followers" @report="$emit('report')" @block="$emit('block')" />
            </div>
        </article>
        <nav ref="tabs" class="profile-tabs ui-tabs" :aria-label="$t('profilePage.sections')">
            <button v-for="tab in tabs" :key="tab" type="button" class="ui-nav-link" :data-tab="tab"
                :aria-current="active === tab ? 'page' : undefined" @click="select(tab)">
                <i :class="'fas fa-' + icons[tab]" aria-hidden="true" />
                {{ tabLabel(tab) }}
            </button>
        </nav>
        <div v-if="!guest || active === 'about' || (!library && ['books', 'posts'].includes(active)) || (library && active === 'home')" ref="content" class="profile-content">
            <ReaderBookshelf v-if="!library && active === 'books'" :key="record.id" :user-id="record.id" :owner="owner" :guest="guest" />
            <LibraryOverview v-else-if="library && (active === 'about' || guest && active === 'home')" :record="record" :signed-in="!guest"
                @select="guest ? login($event) : select($event)">
                <slot v-if="!guest" name="library-details" />
            </LibraryOverview>
            <section v-else-if="guest && !library && active === 'about'" class="profile-summary">
                <h2>{{ $t('libraryHome.about') }}</h2>
                <p class="reader-intro">{{ record.intro || $t('profilePage.noIntro') }}</p>
            </section>
            <template v-else-if="active === 'posts' || library && active === 'home'">
                <div class="profile-timeline" :class="{ 'reader-profile-timeline': !library }">
                    <aside>
                        <slot name="summary" :open-about="() => select('about')">
                            <section v-if="!library" class="profile-summary">
                                <h2>{{ $t('libraryHome.about') }}</h2>
                                <p class="reader-intro profile-excerpt">{{ record.intro || $t('profilePage.noIntro') }}</p>
                                <button type="button" class="profile-text-action" @click="select('about')">{{ $t('profilePage.details') }}</button>
                            </section>
                        </slot>
                    </aside>
                    <div class="profile-posts">
                        <slot v-if="library && active === 'home'" name="composer" />
                        <ProfileInvite v-if="guest" :library="library"
                            @authenticate="mode => $emit('authenticate', mode, 'posts')" />
                        <slot v-else :name="active" />
                    </div>
                </div>
            </template>
            <slot v-else :name="active" />
        </div>
        <ProfileInvite v-if="guest && (library || active !== 'posts')" :library="library"
            @authenticate="mode => mode === 'login' ? login() : $emit('authenticate', mode)" />
    </div>
</template>
<script>
import ReaderBookshelf from './ReaderBookshelf.vue';
import ProfileInvite from './ProfileInvite.vue';
import { readingText } from './readingText';
import LibraryOverview from "./LibraryOverview.vue";
import ProfileCover from "./ProfileCover.vue";
import ProfileActions from "./ProfileActions.vue";
import { addressText } from "@/views/library/aboutPresentation";
import brand from "@/assets/images/defaults/alorferi_logo_brand.png";
import "@/styles/profile.css";

export default {
    components: { ProfileCover, ProfileActions, LibraryOverview, ReaderBookshelf, ProfileInvite },
    props: { record: { type: Object, required: true }, library: Boolean, guest: Boolean, owner: Boolean, manager: Boolean, member: Boolean, pending: Boolean, memberProfilePath: { type: String, default: '' } },
    emits: ["authenticate", "join", "followers", "following", "report", "block"],
    data: () => ({ brand, failed: false, icons: { home: "house", tagged: "location-dot", posts: "newspaper", books: "book", members: "users", about: "circle-info", memberships: "id-card" } }),
    computed: {
        title() {
            return this.library || this.guest ? this.record.name : [this.record.first_name, this.record.surname].filter(Boolean).join(" ");
        },
        handle() {
            const name = this.record.public_username;
            return /^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]{0,254}$/u.test(name || "") && /\p{L}/u.test(name) ? name : "";
        },
        address() {
            if (!this.library || this.guest || !this.record.address) return "";
            const { village, police_station, district } = this.record.address;
            return addressText({ village: village || police_station?.name, district });
        },
        tabs() { return this.library ? ["home", "posts", "tagged", "books", "members", "about"] : ["posts", "about", "books", ...(this.owner ? ["memberships"] : [])]; },
        active() {
            return this.tabs.includes(this.$route.query.tab) ? this.$route.query.tab : this.tabs[0];
        },
        statistics() {
            const stats = [];
            if (this.library) {
                stats.push({ key: "books", value: this.record.total_books, open: () => this.select("books") });
                if (!this.guest) stats.push({ key: "members", value: this.record.total_members, open: () => this.select("members") });
            }
            if (!this.guest) {
                stats.push({ key: "followers", value: this.$stores.follower.followersResponse.meta?.total, open: this.followers });
                if (!this.library) stats.push({ key: "following", value: this.$stores.userFollowing.userFollowingsResponse.meta?.total, open: () => this.$emit("following") });
            }
            return stats;
        }
    },
    watch: { active() { this.revealTab(); } },
    mounted() {
        this.revealTab();
        this.$stores.pageTitle.profileKind = this.library ? "libraries" : "users";
        this.$stores.pageTitle.setPageTitle(this.title);
        if (!this.guest && this.active !== this.tabs[0]) this.reveal(this.active === "books");
    },
    methods: {
        tabLabel(tab) {
            if (!this.library && ['books', 'memberships'].includes(tab)) return (readingText[this.$i18n.locale] || readingText.en)[tab === 'books' ? 'shelf' : 'memberships'];
            if (!this.library && tab === 'about') return this.$t('libraryHome.about');
            if (this.library && ['home', 'posts', 'tagged', 'about'].includes(tab)) return this.$t('libraryHome.' + tab);
            return this.$t(tab === 'posts' ? 'preview.posts' : 'social.' + tab);
        },
        async revealTab() {
            await this.$nextTick();
            const tabs = this.$refs.tabs;
            const active = tabs?.querySelector('[aria-current=page]');
            if (active && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
        },
        number(value) { return value == null ? "—" : new Intl.NumberFormat(this.$i18n.locale).format(value); },
        followers() { if (this.guest) this.login(); else this.$emit("followers"); },
        login(tab) { this.$emit("authenticate", "login", tab); },
        async reveal(focus) {
            await this.$nextTick();
            const panel = this.$refs.content;
            if (!panel) return;
            if (focus) panel.querySelector("input[type=search], input[role=combobox]")?.focus({ preventScroll: true });
            if (panel.getBoundingClientRect().top > window.innerHeight * 0.52 || panel.getBoundingClientRect().top < 104) {
                panel.scrollIntoView({ block: "start" });
            }
        },
        async select(tab, focus = false) {
            if (this.guest && !(tab === 'about' || !this.library && tab === 'books' || this.library && tab === 'home')) return this.login(tab);
            if (this.active !== tab || (this.guest && this.$route.query.tab)) {
                const query = { ...this.$route.query, tab: tab === this.tabs[0] ? undefined : tab };
                await this.$router.replace({ path: this.$route.path, query, hash: this.$route.hash });
            }
            this.reveal(focus);
        }
    }
};
</script>
