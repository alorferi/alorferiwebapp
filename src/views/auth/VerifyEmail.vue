<template>
    <section class="ui-card p-5 sm:p-8 max-w-lg mx-auto" :aria-busy="busy ? 'true' : 'false'">
        <h1 class="text-2xl font-bold">{{ checking || statusError ? copy.session : verified ? copy.email : copy.title }}</h1>
        <p v-if="!checking && !statusError && !verified" class="my-4">{{ copy.description }}</p>
        <div v-if="verified" class="my-4"><p>{{ currentEmail }}</p><span class="text-green-700"><span aria-hidden="true">✓ </span>{{ copy.verified }}</span></div>
        <p v-if="statusError && !retrySeconds && message" class="text-danger my-4" role="alert">{{ message }}</p>
        <p v-if="retrySeconds" class="my-4" role="status">{{ copy.retryIn.replace('{seconds}', retrySeconds) }}</p>
        <button v-if="statusError && !retrySeconds" type="button" class="ui-button ui-button-primary" :disabled="busy" @click="loadStatus()">{{ copy.retry }}</button>
        <button v-if="!statusError && verified && !editing" type="button" class="ui-button ui-button-light" @click="editing = true">{{ copy.change }}</button>
        <form v-if="!statusError && editing" @submit.prevent="challenge ? verify() : send()">
            <label class="block my-4">{{ copy.email }}<input v-model="email" class="ui-field block w-full" type="email" autocomplete="email" maxlength="100" required :disabled="busy || Boolean(challenge)" /></label>
            <template v-if="challenge">
                <p>{{ challenge.email }}</p>
                <label class="block my-4">{{ copy.code }}<input :value="code" class="ui-field block w-full" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required :disabled="busy" @input="code = $event.target.value.replace(/\D/g, '').slice(0, 6)" /></label>
                <p v-if="now >= expiresAt" role="status">{{ copy.expired }}</p>
            </template>
            <p v-if="message" class="text-danger my-4" role="alert">{{ message }}</p>
            <p v-if="!challenge && unchangedVerified" class="my-4">{{ copy.unchanged }}</p>
            <button class="ui-button ui-button-primary" :disabled="busy || (!challenge && (remaining > 0 || unchangedVerified)) || Boolean(challenge && now >= expiresAt)">{{ busy ? copy.wait : challenge ? copy.verify : copy.send }}</button>
        </form>
        <button v-if="verified && editing" type="button" class="ui-button ui-button-light mt-4" :disabled="busy" @click="cancelEdit">{{ copy.cancel }}</button>
        <p v-if="editing && !challenge && remaining > 0" role="status">{{ copy.resend }} ({{ remaining }}s)</p>
        <div v-if="challenge" class="flex flex-wrap gap-4 my-4">
            <button type="button" class="ui-button ui-button-light" :disabled="busy || remaining > 0" @click="send()">{{ remaining ? `${copy.resend} (${remaining}s)` : copy.resend }}</button>
            <button type="button" class="ui-button ui-button-light" :disabled="busy" @click="edit()">{{ copy.edit }}</button>
        </div>
        <div class="flex flex-wrap gap-4 mt-6">
            <router-link v-if="verified && !challenge" :to="destination" class="ui-button ui-button-light">{{ copy.continue }}</router-link>
            <button type="button" class="ui-button ui-button-light" :disabled="busy" @click="logout()">{{ copy.logout }}</button>
        </div>
    </section>
</template>
<script>
import { verificationReturn, sessionStatus, refreshSession } from '@/auth/emailVerification';
import { sameContact } from '@/auth/contactIdentity';
const text = {
    bn: { session: 'লগইন অবস্থা যাচাই', retryIn: 'অনেকগুলো অনুরোধ এসেছে। {seconds} সেকেন্ড পর আবার চেষ্টা করা হবে।', sessionError: 'লগইন অবস্থা যাচাই করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।', title: 'ইমেইল যাচাই করুন', description: 'অ্যাকাউন্ট ব্যবহার করতে নিজের ইমেইলে পাঠানো কোড দিয়ে যাচাই করুন।', email: 'ইমেইল', code: '৬ সংখ্যার যাচাই কোড', send: 'কোড পাঠান', verify: 'ইমেইল যাচাই করুন', resend: 'নতুন কোড পাঠান', edit: 'ইমেইল সংশোধন করুন', logout: 'লগআউট', wait: 'অপেক্ষা করুন…', expired: 'কোডের মেয়াদ শেষ। নতুন কোড নিন।', error: 'অনুরোধটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।', continue: 'অ্যাকাউন্টে ফিরুন', retry: 'আবার চেষ্টা করুন', verified: 'যাচাই করা', change: 'পরিবর্তন করুন', cancel: 'বাতিল', unchanged: 'এই তথ্য যাচাই করা আছে। পরিবর্তন করতে নতুন ইমেইল দিন।' },
    en: { session: 'Checking your session', retryIn: 'Too many requests. Retrying automatically in {seconds} seconds.', sessionError: 'We could not check your session. Check your connection and try again.', title: 'Verify your email', description: 'Verify your own email address to use your account.', email: 'Email', code: '6-digit code', send: 'Send code', verify: 'Verify email', resend: 'Send a new code', edit: 'Change email', logout: 'Log out', wait: 'Please wait…', expired: 'Code expired. Request a new code.', error: 'The request failed. Please try again.', continue: 'Return to your account', retry: 'Try again', verified: 'Verified', change: 'Change', cancel: 'Cancel', unchanged: 'This email is verified. Enter a new email to change it.' }
};
export default {
    name: 'VerifyEmail',
    data() { return { checking: true, retryAt: 0, email: '', currentEmail: '', editing: false, code: '', challenge: null, busy: true, message: '', statusError: false, verified: false, resendAt: 0, expiresAt: 0, now: Date.now(), timer: null, cancel: new AbortController() }; },
    computed: {
        copy() { return text[this.$i18n.locale] || text.bn; },
        unchangedVerified() { return this.verified && sameContact(this.email, this.currentEmail); },
        destination() { return verificationReturn(this.$route.query.from); },
        retrySeconds() { return Math.max(0, Math.ceil((this.retryAt - this.now) / 1000)); },
        remaining() { return Math.max(0, Math.ceil((this.resendAt - this.now) / 1000)); }
    },
    async created() {
        this.timer = setInterval(() => {
            this.now = Date.now();
            if (this.retryAt && this.now >= this.retryAt && !this.busy) this.loadStatus();
        }, 1000);
        await this.loadStatus();
    },
    beforeUnmount() { clearInterval(this.timer); this.cancel.abort(); },
    methods: {
        async loadStatus() {
            const state = sessionStatus(this.$stores);
            if (state.retryAt > Date.now()) {
                this.retryAt = state.retryAt;
                this.busy = false;
                return;
            }
            this.busy = true; this.message = ''; this.statusError = false; this.retryAt = 0;
            try {
                await refreshSession(this.$stores);
                if (this.cancel.signal.aborted || state.token !== this.$stores.auth.access_token) return;
                const user = this.$stores.user.activeUser;
                this.checking = false;
                this.email = user.email || ''; this.currentEmail = this.email;
                this.verified = Boolean(this.currentEmail.trim() && user.email_verified_at); this.editing = !this.verified;
                if (this.$route.query.check === '1' && !user.requires_email_verification) await this.$router.replace(this.destination);
            } catch (error) {
                if (this.cancel.signal.aborted || state.token !== this.$stores.auth.access_token) return;
                if (error.response?.status === 401) { await this.logout(); return; }
                this.retryAt = state.retryAt; this.now = Date.now();
                this.statusError = true; this.message = this.copy.sessionError;
            } finally { this.busy = false; }
        },
        error(error) {
            const data = error.response?.data;
            this.message = Object.values(data?.errors || {}).flat().join(' ') || data?.message || this.copy.error;
            if (error.response?.status === 429) this.resendAt = Date.now() + Number(error.response.headers['retry-after'] || 60) * 1000;
        },
        async send() {
            if (this.busy || this.remaining > 0 || this.unchangedVerified) return;
            this.busy = true; this.message = '';
            try {
                const response = await this.$axios.post(this.$apiServerBaseUrl + '/api/auth/email-verification/send', { email: this.email }, { signal: this.cancel.signal });
                this.challenge = response.data.data; this.code = ''; this.now = Date.now();
                this.resendAt = this.now + this.challenge.resend_after_in_seconds * 1000;
                this.expiresAt = this.now + this.challenge.otc_expired_after_in_seconds * 1000;
            } catch (error) { if (!this.cancel.signal.aborted) this.error(error); }
            finally { this.busy = false; }
        },
        async verify() {
            if (this.busy || !this.challenge) return;
            this.busy = true; this.message = '';
            try {
                const response = await this.$axios.post(this.$apiServerBaseUrl + '/api/auth/email-verification/verify', { challenge_id: this.challenge.challenge_id, code: this.code }, { signal: this.cancel.signal });
                const user = response.data.data.attributes;
                this.$stores.user.setActiveUser(user);
                this.currentEmail = user.email; this.email = user.email; this.verified = true;
                this.editing = false; this.challenge = null; this.code = '';
                await this.$router.replace(this.destination);
            } catch (error) { if (!this.cancel.signal.aborted) this.error(error); }
            finally { this.busy = false; }
        },
        edit() { this.challenge = null; this.code = ''; this.message = ''; },
        cancelEdit() { this.edit(); this.editing = false; this.email = this.currentEmail; },
        async logout() { await this.$stores.auth.logout(); await this.$router.replace({ name: 'login' }); }
    }
};
</script>
