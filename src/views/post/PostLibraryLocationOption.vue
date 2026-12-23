<template>
    <button type="button" class="ui-menu-item flex w-full items-center gap-2 whitespace-normal rounded border border-gray-200 bg-white p-3 text-left"
        :disabled="disabled" :aria-pressed="selected" @click="$emit('select', library)">
        <img v-if="library.image_url || library.logo_url" :src="getApiUrl(library.image_url || library.logo_url)" alt="" class="h-8 w-8 shrink-0 rounded-full" />
        <i v-else class="fas fa-building-columns shrink-0" aria-hidden="true" />
        <span class="min-w-0 flex-1 break-words">{{ library.name }}
            <small v-if="library.public_contacts?.address" class="block text-muted">{{ library.public_contacts.address }}</small>
            <small v-if="distance" class="block text-muted">{{ distance }}</small>
        </span>
        <span v-if="selected" aria-hidden="true">✓</span>
    </button>
</template>
<script>
export default {
    props: { library: { type: Object, required: true }, selected: Boolean, disabled: Boolean },
    emits: ['select'],
    computed: {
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
