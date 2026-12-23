<template>
    <div class="relative mb-3" data-library-picker="location">
        <button type="button" class="ui-button ui-button-outline-primary" :disabled="disabled" :aria-expanded="open" @click="open = !open">
            <i class="fas fa-location-dot" aria-hidden="true" />
            {{ modelValue ? copy.place + ': ' + modelValue.name : copy.add }} ▾
        </button>
        <div v-if="open" class="ui-card mt-2 p-3" :aria-busy="loading || locating">
            <section v-if="preferred" class="mb-3" data-preferred-library>
                <h3 class="mb-2 font-semibold">{{ copy.preferred }}</h3>
                <PostLibraryLocationOption :library="preferred" :selected="modelValue?.id === preferred.id" :disabled="disabled" @select="choose" />
            </section>
            <label class="block mb-2">
                {{ copy.search }}
                <input v-model="term" type="search" class="ui-field" maxlength="100" :disabled="disabled" @input="search" />
            </label>
            <div class="mb-2 flex flex-wrap gap-2">
                <button type="button" class="ui-button ui-button-outline-primary" :disabled="disabled || locating" data-use-location @click="useLocation">
                    <i class="fas fa-location-crosshairs" aria-hidden="true" />{{ locating ? copy.locating : copy.nearby }}
                </button>
                <button v-if="coordinates || locating || locationError" type="button" class="ui-button ui-button-link" :disabled="disabled" data-all-libraries @click="allLibraries">{{ copy.all }}</button>
            </div>
            <label v-if="coordinates" class="mb-2 block">{{ copy.radius }}
                <select v-model.number="radius" class="ui-field" :disabled="disabled" data-radius @change="reload">
                    <option v-for="value in [10, 25, 50]" :key="value" :value="value">{{ distanceLabel(value) }}</option>
                </select>
            </label>
            <p v-if="locationError" class="mb-2 text-muted" role="alert" data-location-error>{{ locationError }}</p>
            <button type="button" class="ui-button ui-button-link" :disabled="disabled" data-remove-location @click="choose(null)">{{ copy.remove }}</button>
            <ul class="max-h-52 space-y-2 overflow-y-auto" :aria-label="copy.search" data-location-results>
                <li v-for="library in items" :key="library.id">
                    <PostLibraryLocationOption :library="library" :disabled="disabled" :selected="modelValue?.id === library.id" @select="choose" />
                </li>
            </ul>
            <p v-if="loading" role="status">{{ copy.loading }}</p>
            <p v-else-if="failed" role="alert" data-search-error>{{ copy.error }} <button type="button" class="ui-button ui-button-link" @click="load(page)">{{ copy.retry }}</button></p>
            <p v-else-if="!items.length">{{ coordinates ? copy.emptyNearby : copy.empty }}</p>
            <button v-if="more && !loading && !failed" type="button" class="ui-button ui-button-link" @click="load(page + 1)">{{ copy.more }}</button>
        </div>
    </div>
</template>
<script>
import api from '@/api';
import PostLibraryLocationOption from './PostLibraryLocationOption.vue';
const translations = {
    bn: { place: 'স্থান', add: 'স্থান যোগ করুন', remove: 'স্থান সরান', search: 'লাইব্রেরি খুঁজুন', loading: 'লোড হচ্ছে…', error: 'লাইব্রেরি লোড করা যায়নি।', retry: 'আবার চেষ্টা করুন', empty: 'কোনো লাইব্রেরি পাওয়া যায়নি।', more: 'আরও দেখুন', preferred: 'এই পোস্টের পাঠাগার', nearby: 'বর্তমান অবস্থান ব্যবহার করুন', locating: 'অবস্থান খোঁজা হচ্ছে…', all: 'সব পাঠাগার খুঁজুন', radius: 'খোঁজার দূরত্ব', emptyNearby: 'এই দূরত্বে কোনো পাঠাগার পাওয়া যায়নি। দূরত্ব বাড়ান অথবা সব পাঠাগার খুঁজুন।', denied: 'অবস্থানের অনুমতি দেওয়া হয়নি। নাম দিয়ে খুঁজতে পারেন অথবা অনুমতি দিয়ে আবার চেষ্টা করুন।', unavailable: 'বর্তমান অবস্থান পাওয়া যায়নি। ডিভাইসের location চালু করে আবার চেষ্টা করুন, অথবা নাম দিয়ে খুঁজুন।', timeout: 'অবস্থান পেতে সময় শেষ হয়েছে। আবার চেষ্টা করুন অথবা নাম দিয়ে খুঁজুন।', unsupported: 'এই browser-এ অবস্থান পাওয়া যাচ্ছে না। নাম দিয়ে খুঁজুন।' },
    en: { place: 'Place', add: 'Add place', remove: 'Remove place', search: 'Find a library', loading: 'Loading…', error: 'Unable to load libraries.', retry: 'Retry', empty: 'No libraries found.', more: 'Load more', preferred: 'This post’s library', nearby: 'Use current location', locating: 'Finding your location…', all: 'Search all libraries', radius: 'Search radius', emptyNearby: 'No libraries within this radius. Increase the radius or search all libraries.', denied: 'Location permission was denied. Search by name, or allow location and try again.', unavailable: 'Current location is unavailable. Enable device location and retry, or search by name.', timeout: 'Finding your location timed out. Try again or search by name.', unsupported: 'Location is unavailable in this browser. Search by name.' }
};
export default {
    components: { PostLibraryLocationOption },
    props: { modelValue: Object, preferredLibraryId: { type: String, default: null }, disabled: Boolean },
    emits: ['update:modelValue'],
    data: () => ({ open: false, term: '', preferred: null, items: [], page: 1, more: false, loading: true, failed: false, generation: 0, locationGeneration: 0, locating: false, locationError: '', coordinates: null, radius: 10 }),
    computed: { copy() { return translations[this.$stores.language.activeLanguage] || translations.en; } },
    mounted() { this.load(1); },
    beforeUnmount() { this.stop(); },
    watch: {
        open(value) { if (value) this.load(1); else this.stop(); },
        preferredLibraryId() { this.preferred = null; this.reload(); },
        disabled(value) { if (value) { this.open = false; this.stop(); } }
    },
    methods: {
        distanceLabel(value) { return new Intl.NumberFormat(this.$stores.language.activeLanguage === 'bn' ? 'bn' : 'en').format(value) + (this.$stores.language.activeLanguage === 'bn' ? ' কিমি' : ' km'); },
        stop() { clearTimeout(this.timer); this.generation++; this.cancel?.abort(); this.locationGeneration++; this.locating = false; },
        choose(library) { this.$emit('update:modelValue', library); this.open = false; },
        reload() { clearTimeout(this.timer); this.items = []; this.more = false; this.load(1); },
        search() {
            clearTimeout(this.timer);
            this.generation++;
            this.cancel?.abort();
            this.items = []; this.more = false; this.loading = true;
            this.timer = setTimeout(() => this.load(1), 300);
        },
        allLibraries() { this.locationGeneration++; this.locating = false; this.coordinates = null; this.locationError = ''; this.radius = 10; this.reload(); },
        useLocation() {
            if (this.disabled || this.locating) return;
            this.locationError = '';
            if (!navigator.geolocation) { this.locationError = this.copy.unsupported; return; }
            const generation = ++this.locationGeneration;
            this.locating = true;
            const fail = error => {
                if (generation !== this.locationGeneration) return;
                this.locating = false;
                this.locationError = this.copy[error?.code === 1 ? 'denied' : error?.code === 3 ? 'timeout' : 'unavailable'];
            };
            try {
                navigator.geolocation.getCurrentPosition(position => {
                    if (generation !== this.locationGeneration) return;
                    const { latitude, longitude } = position.coords;
                    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) { fail(); return; }
                    this.locating = false;
                    this.coordinates = { latitude, longitude };
                    this.radius = 10;
                    this.reload();
                }, fail, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
            } catch { fail(); }
        },
        async load(page) {
            const generation = ++this.generation;
            this.cancel?.abort();
            this.cancel = new AbortController();
            this.loading = true; this.failed = false; this.page = page;
            try {
                const response = await api.post(this.getApiUrl('/api/post-library-locations/search'), {
                    term: this.term, page,
                    ...(this.preferredLibraryId ? { preferred_library_id: this.preferredLibraryId } : {}),
                    ...(this.coordinates ? { ...this.coordinates, radius_km: this.radius } : {})
                }, { headers: this.getAuthorizationBearerToken(), signal: this.cancel.signal });
                if (generation !== this.generation) return;
                const preferred = response.data.preferred_library;
                this.preferred = preferred ? (preferred.attributes || preferred) : null;
                const items = response.data.data.map(item => item.attributes || item);
                this.items = [...new Map((page === 1 ? items : [...this.items, ...items]).filter(item => item.id !== this.preferred?.id).map(item => [item.id, item])).values()];
                this.more = response.data.meta.current_page < response.data.meta.last_page;
            } catch (error) { if (generation === this.generation && !api.isCancel(error)) this.failed = true; }
            finally { if (generation === this.generation) this.loading = false; }
        }
    }
};
</script>
<style scoped>
[data-preferred-library] h3 {
    margin: 0 0 8px;
    font-size: 16px;
    line-height: 1.5;
}
[data-location-results] {
    margin: 0;
    padding: 0;
    list-style: none;
}
</style>
