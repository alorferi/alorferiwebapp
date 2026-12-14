<template>
    <div class="profile-cover" :class="{ 'profile-illustration': !src || failed }">
        <img v-if="src && !failed" :src="src" alt="" @error="failed = true" />
        <span class="profile-kind"><i :class="library ? 'fas fa-landmark' : 'fas fa-book-reader'" aria-hidden="true" />{{ $t(library ? "profilePage.library" : "profilePage.reader") }}</span>
        <button v-if="guest" type="button" class="profile-cover-view" :aria-label="$t('preview.cover')" @click="$emit('authenticate')" />
        <slot />
    </div>
</template>
<script>
export default {
    props: { src: String, library: Boolean, guest: Boolean },
    emits: ["authenticate"],
    data: () => ({ failed: false }),
    watch: { src() { this.failed = false; } }
};
</script>
