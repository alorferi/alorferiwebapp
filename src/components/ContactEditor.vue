<template>
    <section class="edit-contact" :aria-label="label" :aria-busy="busy ? 'true' : 'false'">
        <div class="edit-contact-heading"><h3>{{ label }}</h3><span class="edit-badge" :class="{ 'is-verified': isVerified }"><span v-if="isVerified" aria-hidden="true">✓ </span>{{ isVerified ? copy.verified : current ? copy.unverified : copy.empty }}</span></div>
        <p class="edit-contact-value"><strong>{{ current || copy.empty }}</strong></p>
        <button v-if="!editing" ref="openButton" type="button" :disabled="disabled" class="edit-text-button" @click="open">{{ isVerified ? copy.change : current ? copy.verifyExisting : copy.add }} <span aria-hidden="true">→</span></button>
        <template v-else>
            <form class="edit-contact-form" @submit.prevent="challenge ? verify() : send()">
                <p class="edit-contact-step">{{ challenge ? copy.stepTwo : copy.stepOne }}</p>
                <label class="block">{{ label }}<input ref="contactInput" v-model="value" :type="channel === 'email' ? 'email' : 'tel'" :autocomplete="channel === 'email' ? 'email' : 'tel'" :maxlength="channel === 'email' ? 100 : 25" required :disabled="disabled || busy || Boolean(challenge)" /></label>
                <template v-if="challenge">
                    <p class="edit-hint">{{ copy.sent }} {{ value }}</p>
                    <label class="block">{{ copy.code }}<input ref="codeInput" :value="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required :disabled="disabled || busy" @input="code = $event.target.value.replace(/\D/g, '').slice(0, 6)" /></label>
                    <p v-if="now >= expiresAt" role="status" class="edit-error">{{ copy.expired }}</p>
                </template>
                <p v-else class="edit-hint">{{ unchangedVerified ? copy.unchanged : copy.description }}</p>
                <button class="edit-button edit-button-primary" :disabled="disabled || busy || (!challenge && (remaining > 0 || unchangedVerified)) || Boolean(challenge && now >= expiresAt)">{{ busy ? copy.wait : challenge ? copy.verify : copy.send }}</button>
            </form>
            <div class="edit-contact-tools">
                <button v-if="challenge" type="button" class="edit-text-button" :disabled="disabled || busy || remaining > 0" @click="send()">{{ copy.resend }} {{ remaining ? `(${remaining}s)` : '' }}</button>
                <button v-if="challenge" type="button" class="edit-text-button" :disabled="disabled || busy" @click="editContact">{{ copy.edit }}</button>
                <button type="button" class="edit-text-button" :disabled="disabled || busy" @click="close">{{ copy.cancel }}</button>
            </div>
            <p v-if="!challenge && remaining > 0" class="edit-hint" role="status">{{ copy.resend }} ({{ remaining }}s)</p>
        </template>
        <p v-if="message" class="edit-contact-message" :class="failed ? 'is-error' : 'is-success'" :role="failed ? 'alert' : 'status'">{{ message }}</p>
    </section>
</template>
<script>
import { sameContact } from '@/auth/contactIdentity';
const text = {
    bn: { email: 'ইমেইল', mobile: 'মোবাইল', empty: 'দেওয়া হয়নি', change: 'পরিবর্তন করুন', verifyExisting: 'যাচাই করুন', add: 'যোগ করুন', unchanged: 'এই তথ্য যাচাই করা আছে। পরিবর্তন করতে নতুন তথ্য দিন।', description: 'নতুন ইমেইল বা মোবাইলে পাঠানো কোড দিয়ে যাচাই করলে পরিবর্তন সংরক্ষণ হবে।', code: '৬ সংখ্যার যাচাই কোড', send: 'কোড পাঠান', verify: 'যাচাই ও সংরক্ষণ করুন', resend: 'নতুন কোড পাঠান', edit: 'সংশোধন করুন', cancel: 'বাতিল', wait: 'অপেক্ষা করুন…', expired: 'কোডের মেয়াদ শেষ। নতুন কোড নিন।', error: 'অনুরোধটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।', saved: 'যাচাই ও সংরক্ষণ হয়েছে।', verified: 'যাচাই করা', unverified: 'যাচাই বাকি', stepOne: 'ধাপ ১ / ২ · নতুন যোগাযোগের তথ্য', stepTwo: 'ধাপ ২ / ২ · কোড যাচাই', sent: 'এই ঠিকানা বা নম্বরে কোড পাঠানো হয়েছে:' },
    en: { email: 'Email', mobile: 'Mobile', empty: 'Not provided', change: 'Change', verifyExisting: 'Verify', add: 'Add', unchanged: 'This contact is verified. Enter a new contact to change it.', description: 'The new contact is saved after you enter the code sent to it.', code: '6-digit code', send: 'Send code', verify: 'Verify and save', resend: 'Send a new code', edit: 'Edit contact', cancel: 'Cancel', wait: 'Please wait…', expired: 'Code expired. Request a new code.', error: 'The request failed. Please try again.', saved: 'Verified and saved.', verified: 'Verified', unverified: 'Not verified', stepOne: 'STEP 1 OF 2 · NEW CONTACT', stepTwo: 'STEP 2 OF 2 · VERIFY CODE', sent: 'Enter the code sent to:' }
};
export default {
    name: 'ContactEditor',
    props: { channel: { type: String, required: true }, initialValue: { type: String, default: '' }, initialVerified: Boolean, disabled: Boolean, libraryId: { type: String, default: '' } },
    emits: ['saved'],
    data() { return { verified: this.initialVerified, failed: false, current: this.initialValue || '', value: '', code: '', editing: false, challenge: null, busy: false, message: '', resendAt: 0, expiresAt: 0, now: Date.now(), timer: null, cancel: new AbortController() }; },
    computed: {
        isVerified() { return this.verified && Boolean(this.current.trim()); },
        unchangedVerified() { return this.isVerified && sameContact(this.value, this.current); },
        copy() { return text[this.$i18n.locale] || text.bn; },
        label() { return this.copy[this.channel]; },
        remaining() { return Math.max(0, Math.ceil((this.resendAt - this.now) / 1000)); },
        endpoint() { return this.$apiServerBaseUrl + (this.libraryId ? `/api/libraries/${this.libraryId}/contact-verification/${this.channel}` : `/api/auth/${this.channel}-verification`); }
    },
    watch: {
        initialValue(value) { this.current = value || ''; this.verified = this.initialVerified; },
        initialVerified(value) { this.verified = value; }
    },
    mounted() { this.timer = setInterval(() => { this.now = Date.now(); }, 1000); },
    beforeUnmount() { clearInterval(this.timer); this.cancel.abort(); },
    methods: {
        open() { this.editing = true; this.value = this.current; this.message = ''; this.failed = false; this.$nextTick(() => this.$refs.contactInput?.focus()); },
        close() { this.editing = false; this.challenge = null; this.code = ''; this.message = ''; this.failed = false; this.$nextTick(() => this.$refs.openButton?.focus()); },
        editContact() { this.challenge = null; this.code = ''; this.message = ''; this.$nextTick(() => this.$refs.contactInput?.focus()); },
        error(error) {
            this.failed = true;
            this.$nextTick(() => (this.$refs.codeInput || this.$refs.contactInput)?.focus());
            const data = error.response?.data;
            this.message = Object.values(data?.errors || {}).flat().join(' ') || data?.message || this.copy.error;
            if (error.response?.status === 429) this.resendAt = Date.now() + Number(error.response.headers['retry-after'] || 60) * 1000;
        },
        async send() {
            if (this.disabled || this.busy || this.remaining > 0 || this.unchangedVerified) return;
            this.busy = true; this.message = ''; this.failed = false;
            try {
                const response = await this.$axios.post(this.endpoint + '/send', { [this.channel]: this.value }, { signal: this.cancel.signal });
                if (this.cancel.signal.aborted) return;
                this.challenge = response.data.data; this.value = this.challenge[this.channel]; this.code = ''; this.now = Date.now();
                this.resendAt = this.now + this.challenge.resend_after_in_seconds * 1000;
                this.expiresAt = this.now + this.challenge.otc_expired_after_in_seconds * 1000;
                this.$nextTick(() => this.$refs.codeInput?.focus());
            } catch (error) { if (!this.cancel.signal.aborted) this.error(error); }
            finally { this.busy = false; }
        },
        async verify() {
            if (this.disabled || this.busy || !this.challenge) return;
            this.busy = true; this.message = ''; this.failed = false;
            try {
                const response = await this.$axios.post(this.endpoint + '/verify', { challenge_id: this.challenge.challenge_id, code: this.code }, { signal: this.cancel.signal });
                if (this.cancel.signal.aborted) return;
                const record = response.data.data.attributes;
                this.current = record[this.channel]; this.verified = true;
                if (!this.libraryId) this.$stores.user.setActiveUser(record);
                this.close(); this.message = this.copy.saved; this.$emit('saved', record);
            } catch (error) { if (!this.cancel.signal.aborted) this.error(error); }
            finally { this.busy = false; }
        }
    }
};
</script>
