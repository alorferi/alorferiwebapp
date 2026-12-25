<template>
    <UiModal v-model="open" :title="copy.fees" hide-footer centered><form class="reader-book-form" :aria-busy="saving" @submit.prevent="save">
        <label for="member-fee-label">{{ copy.feeLabel }}</label><input id="member-fee-label" v-model="fields.label" class="ui-field" maxlength="120" required :disabled="saving" />
        <label for="member-fee-amount">{{ copy.amount }}</label><input id="member-fee-amount" v-model="fields.amount" class="ui-field" type="number" min="0.01" max="9999999999.99" step="0.01" required :disabled="saving" />
        <label for="member-fee-currency">{{ copy.currency }}</label><input id="member-fee-currency" v-model="fields.currency" class="ui-field" maxlength="3" pattern="[A-Z]{3}" required :disabled="saving" />
        <label for="member-fee-due">{{ copy.dueDate }}</label><input id="member-fee-due" v-model="fields.due_date" class="ui-field" type="date" :disabled="saving" />
        <label for="member-fee-receipt">{{ copy.receipt }}</label><input id="member-fee-receipt" v-model="fields.receipt_reference" class="ui-field" maxlength="120" :disabled="saving" />
        <label class="reader-visibility"><input v-model="fields.paid" type="checkbox" :disabled="saving" />{{ copy.paid }}</label>
        <p v-if="error" role="alert">{{ error }}</p><div class="reader-actions"><button type="submit" class="profile-action profile-primary" :disabled="saving">{{ copy.save }}</button><button type="button" class="profile-action" :disabled="saving" @click="open = false">{{ copy.cancel }}</button></div>
    </form></UiModal>
</template>
<script>
import { readingText, profileHeaders } from './readingText';
export default {
    props: { fee: { type: Object, required: true }, endpoint: String }, emits: ['saved', 'close'],
    data() { return { open: true, requestId: crypto.randomUUID(), saving: false, error: '', fields: { label: this.fee.label || '', amount: this.fee.amount || '', currency: this.fee.currency || 'BDT', due_date: this.fee.due_date || '', receipt_reference: this.fee.receipt_reference || '', paid: !!this.fee.paid } }; },
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; } }, watch: { open(value) { if (!value) this.$emit('close'); } },
    methods: { async save() {
        if (this.saving) return; this.saving = true; this.error = '';
        try { const data = { ...this.fields, request_id: this.requestId, due_date: this.fields.due_date || null, receipt_reference: this.fields.receipt_reference || null };
            const config = { headers: profileHeaders(this) };
            if (this.fee.id) await this.$axios.put(this.endpoint + '/' + encodeURIComponent(this.fee.id), data, config);
            else await this.$axios.post(this.endpoint, data, config);
            this.$emit('saved'); this.open = false;
        } catch (error) { this.error = Object.values(error.response?.data?.errors || {}).flat().join(' ') || this.copy.error; } finally { this.saving = false; }
    } }
};
</script>
