<template>
    <button type="button" class="ui-menu-item flex w-full items-center gap-2 whitespace-normal rounded border border-gray-200 bg-white p-3 text-left"
        :disabled="disabled" :aria-pressed="selected" @click="$emit('select', library)">
        <img v-if="source && !failed" :src="source" alt="" class="h-10 w-10 shrink-0 rounded object-contain" @error="failed = true" />
        <svg v-else class="h-10 w-10 shrink-0 text-primary" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" data-library-icon>
            <path d="M12 3 2 8v2h20V8L12 3ZM4 12h3v7H4v-7Zm6 0h4v7h-4v-7Zm7 0h3v7h-3v-7ZM2 20h20v2H2v-2Z" />
        </svg>
        <span class="min-w-0 flex-1 break-words">{{ library.name }}
            <small v-if="thisLibrary" class="ml-1 text-muted" data-this-library>({{ $stores.language.activeLanguage === 'bn' ? 'এই পাঠাগার' : 'This library' }})</small>
            <small v-if="library.public_contacts?.address" class="block text-muted">{{ library.public_contacts.address }}</small>
            <small v-if="distance" class="block text-muted">{{ distance }}</small>
        </span>
        <span v-if="selected" aria-hidden="true">✓</span>
    </button>
</template>
<script>
export default {
    props: { library: { type: Object, required: true }, selected: Boolean, disabled: Boolean, thisLibrary: Boolean },
    emits: ['select'],
    data: () => ({ failed: false }),
    watch: { source() { this.failed = false; } },
    computed: {
        source() {
            const value = this.library.image_url || this.library.logo_url;
            return value ? (/^https?:\/\//i.test(value) ? value : this.getApiUrl(value)) : null;
        },
        distance() {
            const value = this.library.distance_m;
            if (typeof value !== 'number') return '';
            const bn = this.$stores.language.activeLanguage === 'bn';
            const number = new Intl.NumberFormat(bn ? 'bn' : 'en', { maximumFractionDigits: value >= 1000 ? 1 : 0 }).format(value >= 1000 ? value / 1000 : value);
            return number + ' ' + (value >= 1000 ? (bn ? 'কিমি' : 'km') : (bn ? 'মিটার' : 'm'));
        }
    }
};
</script>
