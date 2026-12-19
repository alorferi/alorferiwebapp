<template>
    <span class="social-user-photo" :style="{ width: size + 'px', height: size + 'px' }">
        <img
            v-if="library.logo_url && !failed"
            :src="logoUrl"
            :alt="library.name"
            :width="size"
            :height="size"
            class="rounded-full object-cover"
            loading="lazy"
            decoding="async"
            @error="failed = true"
        />
        <img v-else :src="brand" :alt="library.name" :width="size" :height="size"
             class="rounded-full object-contain" />
    </span>
</template>
<script>
import brand from "@/assets/images/defaults/alorferi_logo_brand.png";
export default {
  name: "LibraryLogo",
  data() { return { brand, failed: false }; },
  props: {
    library: Object,
    size: {
      type: [String, Number],
      default: 48
    }
  },
  computed: {
    logoUrl() {
      return /^https?:\/\//i.test(this.library.logo_url) ? this.library.logo_url : this.getApiUrl(this.library.logo_url);
    }
  },
  watch: {
    "library.logo_url"() {
      this.failed = false;
    }
  }
};
</script>
