<template>
    <div class="relative mb-3" data-library-picker="location">
        <button type="button" class="ui-button ui-button-outline-primary" :disabled="disabled" :aria-expanded="open" @click="open = !open">
            <i class="fas fa-location-dot" aria-hidden="true" />
            {{ modelValue ? copy.place + ': ' + modelValue.name : copy.add }} ▾
        </button>
        <div v-if="open" class="ui-card mt-2 p-3" :aria-busy="loading">
            <label class="block mb-2">
                {{ copy.search }}
                <input v-model="term" type="search" class="ui-field" maxlength="100" :disabled="disabled" @input="search" />
            </label>
            <button type="button" class="ui-button ui-button-link" :disabled="disabled" @click="choose(null)">{{ copy.remove }}</button>
            <ul class="max-h-52 overflow-y-auto" :aria-label="copy.search">
                <li v-for="library in items" :key="library.id">
                    <button type="button" class="ui-menu-item flex w-full items-center gap-2 text-left" :disabled="disabled" :aria-pressed="modelValue?.id === library.id" @click="choose(library)">
                        <img v-if="library.logo_url || library.image_url" :src="getApiUrl(library.logo_url || library.image_url)" alt="" class="h-8 w-8 rounded-full" />
                        <span>{{ library.name }}<small v-if="address(library)" class="block text-muted">{{ address(library) }}</small></span>
                        <span v-if="modelValue?.id === library.id" aria-hidden="true">✓</span>
                    </button>
                </li>
            </ul>
            <p v-if="loading" role="status">{{ copy.loading }}</p>
            <p v-else-if="failed" role="alert">{{ copy.error }} <button type="button" class="ui-button ui-button-link" @click="load(page)">{{ copy.retry }}</button></p>
            <p v-else-if="!items.length">{{ copy.empty }}</p>
            <button v-if="more && !loading && !failed" type="button" class="ui-button ui-button-link" @click="load(page + 1)">{{ copy.more }}</button>
        </div>
    </div>
</template>
<script>
import api from '@/api';
const translations = {
    bn: { place: 'স্থান', add: 'স্থান যোগ করুন', remove: 'স্থান সরান', search: 'লাইব্রেরি খুঁজুন', loading: 'লোড হচ্ছে…', error: 'লাইব্রেরি লোড করা যায়নি।', retry: 'আবার চেষ্টা করুন', empty: 'কোনো লাইব্রেরি পাওয়া যায়নি।', more: 'আরও দেখুন' },
    en: { place: 'Place', add: 'Add place', remove: 'Remove place', search: 'Find a library', loading: 'Loading…', error: 'Unable to load libraries.', retry: 'Retry', empty: 'No libraries found.', more: 'Load more' }
};
export default {
    props: { modelValue: Object, disabled: Boolean },
    emits: ['update:modelValue'],
    data: () => ({ open: false, term: '', items: [], page: 1, more: false, loading: true, failed: false, generation: 0 }),
    computed: { copy() { return translations[this.$stores.language.activeLanguage] || translations.en; } },
    mounted() { this.load(1); },
    beforeUnmount() { clearTimeout(this.timer); this.generation++; this.cancel?.abort(); },
    methods: {
        address(library) { return library.public_contacts?.address || (typeof library.address === 'string' ? library.address : [library.address?.village, library.address?.district?.name].filter(Boolean).join(', ')); },
        choose(library) { this.$emit('update:modelValue', library); this.open = false; },
        search() {
            clearTimeout(this.timer);
            this.generation++;
            this.cancel?.abort();
            this.items = []; this.more = false; this.loading = true;
            this.timer = setTimeout(() => this.load(1), 300);
        },
        async load(page) {
            const generation = ++this.generation;
            this.cancel?.abort();
            this.cancel = new AbortController();
            this.loading = true; this.failed = false; this.page = page;
            try {
                const response = await api.get(this.getApiUrl('/api/public/libraries'), {
                    headers: this.getAuthorizationBearerToken(), signal: this.cancel.signal,
                    params: { term: this.term, page }
                });
                if (generation !== this.generation) return;
                const items = response.data.data.map(item => item.attributes || item);
                this.items = page === 1 ? items : [...this.items, ...items];
                this.more = response.data.meta.current_page < response.data.meta.last_page;
            } catch (error) { if (generation === this.generation && !api.isCancel(error)) this.failed = true; }
            finally { if (generation === this.generation) this.loading = false; }
        }
    }
};
</script>
