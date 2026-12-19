<template>
    <div id="app" :class="{ 'app-secure': isLoggedIn, 'social-typing': typing }">
        <nav v-if="isLoggedIn" class="app-navbar social-topbar" :aria-label="$t('social.account')">
            <HomeNav :menu-open="menuOpen" @menu="menuOpen = !menuOpen" />
        </nav>
        <nav v-else class="flex min-h-[56px] items-center py-2 fixed inset-x-0 top-0 z-50 app-navbar"
             :class="$route.meta.publicProfile ? 'sm:px-4' : 'px-4'">
            <div class="app-container"><GuestNav @authenticate="openAuth" /></div>
        </nav>
        <a v-if="isLoggedIn" class="social-skip" href="#social-main">{{ $t("social.skip") }} ↓</a>
        <div class="app-content" :class="isLoggedIn ? 'social-app-content' : 'app-container mt-[70px]'">
            <div v-if="isLoggedIn && $route.name !== 'verify-email'" class="social-layout">
                <AppSidebar v-model="menuOpen" />
                <main id="social-main" class="social-main" tabindex="-1">
                    <PageHeading
                        v-if="heading"
                        :title="$t('social.' + heading[0])"
                        :description="$t('social.' + heading[1])"
                    >
                        <router-link
                            v-if="['libraries', 'my-libraries'].includes($route.name)"
                            class="ui-button ui-button-primary"
                            :to="{ name: 'library-create' }"
                            ><i class="fas fa-plus" aria-hidden="true"></i>{{ $t("social.createLibrary") }}</router-link
                        >
                    </PageHeading>
                    <router-view v-if="!$stores.user.activeUser?.requires_email_verification" :key="$route.path" />
                    <BottomBar v-if="$route.name !== 'home'" compact />
                </main>
            </div>
            <PublicProfile v-else-if="!isLoggedIn && $route.meta.publicProfile" :key="$route.path" @authenticate="openAuth" />
            <main v-else-if="!isLoggedIn && $route.meta.requiresAuth" class="ui-card ui-empty-state">
                <h1>{{ $t("authRequired") }}</h1>
                <div class="mt-4 flex flex-wrap justify-center gap-3">
                    <button type="button" class="ui-button ui-button-primary" @click="openAuth('login')">{{ $t('login') }}</button>
                    <button type="button" class="ui-button ui-button-outline-primary" @click="openAuth('register')">{{ $t('sign_up') }}</button>
                </div>
            </main>
            <!-- The visitor homepage already contains a full login form. -->
            <div v-else-if="!authDialog || $route.name !== 'home'"><router-view /></div>
            <UiModal
                v-if="!isLoggedIn"
                :model-value="!!authDialog"
                :title="$t(authDialog === 'register' ? 'sign_up' : 'login')"
                centered hide-footer
                @update:model-value="authDialog = null"
            >
                <Welcome v-if="authDialog === 'login'" embedded :target-tab="targetTab" @switch-form="authDialog = 'register'" />
                <Register v-else-if="authDialog === 'register'" embedded :target-tab="targetTab" @switch-form="authDialog = 'login'" />
            </UiModal>
            <BottomBar v-if="!isLoggedIn" :compact="!!$route.meta.publicProfile" />
        </div>
        <nav v-if="isLoggedIn && $route.name !== 'verify-email'" class="social-bottom-nav" :aria-label="$t('social.navigation')">
            <router-link
                v-for="link in bottomLinks"
                :key="link.name"
                :to="{ name: link.name }"
                :class="{ 'is-current': bottomActive(link.name) }"
                :aria-current="bottomActive(link.name) ? 'page' : undefined"
                ><i :class="link.icon" aria-hidden="true"></i><span>{{ $t("social." + link.label) }}</span></router-link
            >
            <button type="button" :aria-expanded="menuOpen ? 'true' : 'false'" @click="menuOpen = true">
                <i class="fas fa-bars" aria-hidden="true"></i><span>{{ $t("social.more") }}</span>
            </button>
        </nav>
    </div>
</template>
<script>
import { defineAsyncComponent } from "vue";
import Welcome from "@/views/welcome/Welcome.vue";
import GuestNav from "@/views/navbars/GuestNav";
import HomeNav from "@/views/navbars/HomeNav";
import BottomBar from "@/views/navbars/BottomBar";
import AppSidebar from "@/components/social/AppSidebar";
import PageHeading from "@/components/social/PageHeading";
export default {
  name: "App",
  components: {
    PublicProfile: defineAsyncComponent(() => import("@/components/social/PublicProfile.vue")),
    Register: defineAsyncComponent(() => import("@/views/auth/Register.vue")),
    Welcome,
    GuestNav,
    HomeNav,
    BottomBar,
    AppSidebar,
    PageHeading
  },
  data() {
    return {
      authDialog: !this.$stores.auth.isLoggedIn && this.$route.meta.requiresAuth ? "login" : null,
      targetTab: null,
      menuOpen: false,
      typing: false
    };
  },
  computed: {
    isLoggedIn() {
      return this.$stores.auth.isLoggedIn;
    },
    heading() {
      return {
        libraries: ["libraries", "librariesDescription"],
        users: ["readers", "readersDescription"],
        "my-libraries": ["myLibraries", "myLibrariesDescription"],
        "courses.index": ["courses", "coursesDescription"],
        "my-courses": ["myCourses", "myCoursesDescription"],
        "courses.apply": ["applyCourse", "applyDescription"]
      }[this.$route.name];
    },
    bottomLinks() {
      return [{
        name: "home",
        label: "feed",
        icon: "fas fa-home"
      }, {
        name: "libraries",
        label: "libraries",
        icon: "fas fa-book-open"
      }, {
        name: "users",
        label: "readers",
        icon: "fas fa-user-friends"
      }];
    }
  },
  created() {
    if (!this.seoPage(this.$route)) this.$stores.pageTitle.setPageTitle(this.$route.meta.title || "Alor Feri");
  },
  mounted() {
    document.addEventListener("focusin", this.trackFocus);
    document.addEventListener("focusout", this.trackFocus);
    window.addEventListener("resize", this.screenChanged);
  },
  beforeUnmount() {
    document.removeEventListener("focusin", this.trackFocus);
    document.removeEventListener("focusout", this.trackFocus);
    window.removeEventListener("resize", this.screenChanged);
  },
  watch: {
    "$stores.language.activeLanguage": {
      immediate: true,
      handler(language) {
        this.$i18n.locale = language;
        document.documentElement.lang = language;
      }
    },
    $route(to, from) {
      this.authDialog = !this.isLoggedIn && to.meta.requiresAuth ? "login" : null;
      this.targetTab = null;
      this.menuOpen = false;
      this.typing = false;
      if (to.path !== from.path) this.$stores.pageTitle.profileKind = null;
      if (to.path !== from.path && !this.seoPage(to)) this.$stores.pageTitle.setPageTitle(to.meta.title || "Alor Feri");
      if (to.path !== from.path) this.$nextTick(() => window.scrollTo(0, 0));
    },
    isLoggedIn(value) {
      this.authDialog = value ? null : "login";
      this.targetTab = null;
      if (!value) {
        this.menuOpen = false;
        this.typing = false;
      }
    }
  },
  methods: {
    seoPage(route) { return route.name === 'home' || route.name === 'libraries' || route.meta.publicProfile; },
    openAuth(mode, tab = null) {
      this.targetTab = tab;
      this.authDialog = mode;
    },
    bottomActive(name) {
      if (this.$route.name === "unique-name") return name === this.$stores.pageTitle.profileKind;
      if (name === "libraries") return this.$route.path.startsWith("/librar");
      if (name === "users") return this.$route.path.startsWith("/users");
      return this.$route.name === name;
    },
    trackFocus() {
      if (!this.isLoggedIn) return;
      this.$nextTick(() => {
        this.typing = !!(document.activeElement && document.activeElement.matches("input,textarea,select,[contenteditable=true]"));
      });
    },
    screenChanged() {
      if (window.innerWidth >= 1024) this.menuOpen = false;
    }
  }
};
</script>
