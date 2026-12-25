<template>
    <UiModal v-model="open" :title="entry.book.title" hide-footer centered>
        <form class="reader-book-form" :aria-busy="saving" @submit.prevent="save">
            <p>{{ copy.privacy }}</p>
            <label for="reader-book-status">{{ copy.shelf }}</label>
            <select id="reader-book-status" v-model="status" class="ui-field" :disabled="saving || !ready"><option v-for="item in statuses" :key="item" :value="item">{{ copy[item] }}</option></select>
            <label for="reader-book-review">{{ copy.review }}</label>
            <textarea id="reader-book-review" v-model="review" class="ui-field" rows="5" maxlength="2000" :disabled="saving || !ready" />
            <label class="reader-visibility"><input v-model="isPublic" type="checkbox" :disabled="saving || !ready" /> {{ copy.publish }}</label>
            <p v-if="!ready && !error" role="status">…</p><p v-if="error" role="alert">{{ error }} <button v-if="!ready" type="button" @click="lookup">{{ copy.retry }}</button></p>
            <div class="reader-actions"><button type="submit" class="profile-action profile-primary" :disabled="saving || !ready">{{ saving ? copy.saving : copy.save }}</button><button type="button" class="profile-action" :disabled="saving" @click="open = false">{{ copy.cancel }}</button></div>
        </form>
    </UiModal>
</template>
<script>
import { readingText, profileHeaders } from './readingText';
export default {
    props: { entry: { type: Object, required: true }, userId: [String, Number] }, emits: ['saved', 'close'],
    data() { return { open: true, saving: false, ready: !!this.entry.id, error: '', status: this.entry.status || 'want_to_read', review: this.entry.review || '', isPublic: !!this.entry.is_public, statuses: ['want_to_read', 'reading', 'read'] }; },
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; } },
    mounted() { if (!this.entry.id) this.lookup(); },
    beforeUnmount() { this.cancel?.abort(); },
    watch: { open(value) { if (!value) this.$emit('close'); } },
    methods: {
        async lookup() {
            const cancel = new AbortController(); this.cancel = cancel;
            try { const response = await this.$axios.get(this.$apiServerBaseUrl + '/api/users/' + encodeURIComponent(this.userId) + '/bookshelf/' + encodeURIComponent(this.entry.book.id), { headers: profileHeaders(this), signal: cancel.signal });
                if (cancel.signal.aborted) return;
                const entry = response.data.data; this.status = entry.status; this.review = entry.review || ''; this.isPublic = entry.is_public; this.ready = true;
            } catch (error) { if (!cancel.signal.aborted) { if (error.response?.status === 404) this.ready = true; else this.error = this.copy.error; } }
        },
        async save() {
        if (this.saving || !this.ready) return;
        this.saving = true; this.error = '';
        try {
            const response = await this.$axios.put(this.$apiServerBaseUrl + '/api/users/' + encodeURIComponent(this.userId) + '/bookshelf/' + encodeURIComponent(this.entry.book.id), { status: this.status, review: this.review || null, is_public: this.isPublic }, { headers: profileHeaders(this) });
            this.$emit('saved', response.data.data); this.open = false;
        } catch (error) { this.error = Object.values(error.response?.data?.errors || {}).flat().join(' ') || this.copy.error; }
        finally { this.saving = false; }
    } }
};
</script>
