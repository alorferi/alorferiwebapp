<template>
    <section class="ui-card p-5" :aria-busy="loading || busy">
        <h1 class="text-2xl font-bold">{{ title || copy.title }}</h1>
        <p v-if="loading" role="status">{{ copy.loading }}</p>
        <p v-if="error" class="text-danger my-3" role="alert">{{ error }}</p>
        <p v-if="state" class="my-4" role="status">{{ state }}</p>
        <router-link v-if="memberId" class="ui-button ui-button-primary" :to="{ name: 'membership-fees', params: { id: libraryId, member: memberId } }">{{ copy.fees }}</router-link>
        <button v-if="loadFailed || reloadAvailable" class="ui-button" @click="load">{{ copy.retry }}</button>
        <ContactEditor v-if="!loading && !state && !loadFailed && !verified" :key="channel" :channel="channel" :initial-value="user[channel] || ''" :initial-verified="false" :disabled="busy" />
        <form v-if="!loading && !state && !loadFailed" class="grid gap-4 mt-4" @submit.prevent="submit">
            <p v-if="!plans.length || !policy" role="status">{{ copy.noPlans }}</p>
            <template v-else>
                <label>{{ copy.name }}<input v-model="form.first_name" class="ui-field" required maxlength="50" autocomplete="given-name" /></label>
                <label>{{ copy.surname }}<input v-model="form.surname" class="ui-field" maxlength="50" autocomplete="family-name" /></label>
                <label>{{ copy.address }}<textarea v-model="form.address.village" class="ui-field" required maxlength="255" autocomplete="street-address" /></label>
                <fieldset class="grid gap-2"><legend>{{ copy.plan }}</legend><label v-for="plan in plans" :key="plan.id" class="border rounded-xl p-3 cursor-pointer">
                    <input v-model="planId" type="radio" name="member-plan" :value="plan.id" required /> <strong>{{ plan.name }}</strong><p>{{ plan.description }}</p>
                    <p>{{ copy.admission }}: ৳{{ plan.admission_fee || 0 }} · {{ copy.deposit }}: ৳{{ plan.refundable_security_fee || 0 }}</p>
                    <p>{{ copy.recurring }}: ৳{{ plan.recurrent_fee || 0 }}<span v-if="Number(plan.recurrent_fee) > 0"> / {{ plan.recurrent_frequency_month }} {{ copy.months }}</span></p>
                </label></fieldset>
                <label>{{ copy.channel }}<select v-model="channel" class="ui-field" required><option v-if="user.mobile" value="mobile">SMS — {{ user.mobile }}</option><option v-if="user.email" value="email">Email — {{ user.email }}</option></select></label>
                <details><summary>{{ copy.optional }}</summary><div class="grid gap-3 mt-3">
                    <label>{{ copy.dob }}<input v-model="form.dob" class="ui-field" type="date" /></label>
                    <label>{{ copy.gender }}<select v-model="form.gender" class="ui-field"><option value="">—</option><option value="f">{{ copy.female }}</option><option value="m">{{ copy.male }}</option><option value="o">{{ copy.other }}</option></select></label>
                    <label>{{ copy.occupation }}<input v-model="form.occupation" class="ui-field" maxlength="50" /></label>
                    <label>{{ copy.institute }}<input v-model="form.occupation_institute" class="ui-field" maxlength="100" /></label>
                    <label>{{ copy.student }}<input v-model="form.student_class_or_department" class="ui-field" maxlength="50" /></label>
                    <label>{{ copy.roll }}<input v-model="form.student_roll" class="ui-field" maxlength="10" /></label>
                    <label>{{ copy.year }}<input v-model="form.student_year_or_session" class="ui-field" maxlength="20" /></label>
                </div></details>
                <section class="border rounded-xl p-4"><h2 class="text-xl font-bold">{{ policy.title }} · v{{ policy.version }}</h2><h3 class="text-lg font-semibold mt-3">{{ copy.policy }}</h3><p class="whitespace-pre-wrap break-words">{{ policy.policy_text }}</p><h3 class="text-lg font-semibold mt-4">{{ copy.rules }}</h3><p class="whitespace-pre-wrap break-words">{{ policy.rules_text }}</p></section>
                <label><input v-model="consent" type="checkbox" required /> {{ copy.consent }}</label>
                <p>{{ copy.billing }}</p>
                <button class="ui-button ui-button-primary" :disabled="busy || !verified">{{ busy ? copy.loading : copy.submit }}</button>
            </template>
        </form>
        <section v-if="!loading && !memberId" class="border-t mt-5 pt-4"><p>{{ copy.paper }}</p><button type="button" class="ui-button" :disabled="busy || !verified" @click="requestInvitation">{{ copy.link }}</button><p v-if="linkNotice" role="status">{{ linkNotice }}</p></section>
    </section>
</template>
<script>
import ContactEditor from '@/components/ContactEditor.vue';
const text = {
    bn: { paper: 'কাগজের ফর্মে ইতিমধ্যে সদস্য হয়েছেন?', link: 'অ্যাকাউন্ট যুক্ত করার লিংক পাঠান', policy: 'সদস্যপদ নীতি', rules: 'পাঠাগারের নিয়মাবলি', title: 'পাঠাগারে যোগ দিন', loading: 'অপেক্ষা করুন…', retry: 'আবার চেষ্টা করুন', noPlans: 'এই পাঠাগারে যোগ দেওয়ার প্ল্যান বা পলিসি এখনও প্রকাশিত হয়নি। লাইব্রেরিয়ানের সঙ্গে যোগাযোগ করুন।', name: 'নামের প্রথম অংশ', surname: 'নামের শেষ অংশ (ঐচ্ছিক)', address: 'ঠিকানা', plan: 'সদস্যপদের প্ল্যান', admission: 'ভর্তি ফি', deposit: 'ফেরতযোগ্য জামানত', recurring: 'সদস্য ফি', months: 'মাস', channel: 'কনফার্মেশন পাঠানোর মাধ্যম', optional: 'আরও তথ্য (ঐচ্ছিক)', dob: 'জন্মতারিখ', gender: 'লিঙ্গ', female: 'নারী', male: 'পুরুষ', other: 'অন্যান্য', occupation: 'পেশা', institute: 'প্রতিষ্ঠান', student: 'শ্রেণি / বিভাগ', roll: 'রোল / আইডি', year: 'বর্ষ / সেশন', consent: 'পাঠাগারের নিজস্ব পলিসি, নীতিমালা ও প্রদর্শিত ফি মেনে আবেদন করছি।', billing: 'লাইব্রেরিয়ান অনুমোদন করলে সদস্যপদ ও ফি শুরু হবে।', submit: 'সদস্যপদের আবেদন পাঠান', pending: 'আপনার আবেদন লাইব্রেরিয়ানের অনুমোদনের অপেক্ষায় আছে।', member: 'আপনি ইতিমধ্যে এই পাঠাগারের সদস্য।', failed: 'অনুরোধটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।', fees: 'আমার সদস্য ফি ও রসিদ' },
    en: { paper: 'Already registered on a paper form?', link: 'Send my account link', policy: 'Membership policy', rules: 'Library rules', title: 'Join this library', loading: 'Please wait…', retry: 'Try again', noPlans: 'This library has no published membership plans or policy. Please contact the librarian.', name: 'First name', surname: 'Last name (optional)', address: 'Address', plan: 'Membership plan', admission: 'Admission', deposit: 'Refundable deposit', recurring: 'Membership fee', months: 'months', channel: 'Confirmation channel', optional: 'More information (optional)', dob: 'Date of birth', gender: 'Gender', female: 'Female', male: 'Male', other: 'Other', occupation: 'Occupation', institute: 'Institute', student: 'Class / department', roll: 'Roll / ID', year: 'Year / session', consent: 'I agree to this library’s policy, rules and displayed fees.', billing: 'Membership and billing start when the librarian approves your application.', submit: 'Send membership application', pending: 'Your application is waiting for librarian approval.', member: 'You are already a member of this library.', failed: 'The request failed. Please try again.', fees: 'My fees and receipts' }
};
export default {
    components: { ContactEditor }, props: { libraryId: { type: String, required: true }, title: String }, emits: ['submitted'],
    data() { const u = this.$stores.user.activeUser || {}; return { loading: true, busy: false, error: '', loadFailed: false, reloadAvailable: false, linkNotice: '', state: '', memberId: '', policy: null, plans: [], planId: '', channel: u.mobile ? 'mobile' : 'email', consent: false, form: { first_name: u.first_name || '', surname: u.surname || '', address: { village: u.address?.village || u.address?.address_line_1 || '' }, dob: u.dob?.slice(0,10) || '', gender: u.gender || '', occupation: '', occupation_institute: '', student_class_or_department: '', student_roll: '', student_year_or_session: '' } }; },
    computed: { copy() { return text[this.$i18n.locale] || text.bn; }, user() { return this.$stores.user.activeUser || {}; }, verified() { return Boolean(this.user[this.channel] && this.user[this.channel+'_verified_at']); }, base() { return this.$apiServerBaseUrl+'/api/libraries/'+encodeURIComponent(this.libraryId); } },
    mounted() { this.load(); },
    methods: {
        async load() {
            this.loading = true; this.error = ''; this.loadFailed = false; this.reloadAvailable = false; this.consent = false;
            try {
                await this.$stores.user.fetchMe();
                if (!this.form.first_name) this.form.first_name = this.user.first_name || '';
                if (!this.form.surname) this.form.surname = this.user.surname || '';
                const plans = await this.$axios.get(this.$apiServerBaseUrl+'/api/public/libraries/'+encodeURIComponent(this.libraryId)+'/membership-plans'); this.plans = plans.data.data; this.policy = plans.data.policy;
                try { const r = await this.$axios.get(this.base+'/members/my-membership'); this.memberId = r.data.data.attributes.id; this.state = this.copy.member; }
                catch (e) { if (e.response?.status !== 404) throw e; }
                if (!this.state) try { await this.$axios.get(this.base+'/member-requests/my-request'); this.state = this.copy.pending; }
                catch (e) { if (e.response?.status !== 404) throw e; }
            } catch (e) { this.loadFailed = true; this.error = e.response?.data?.message || this.copy.failed; }
            finally { this.loading = false; }
        },
        async requestInvitation() {
            if (this.busy) return; this.busy = true; this.error = ''; this.linkNotice = '';
            try { const r = await this.$axios.post(this.base+'/membership-invitations/request', { preferred_channel: this.channel }); this.linkNotice = r.data.message; }
            catch (e) { this.reloadAvailable = Boolean(e.response?.data?.errors?.policy_id || e.response?.data?.errors?.member_type_id); this.error = Object.values(e.response?.data?.errors || {}).flat().join(' ') || e.response?.data?.message || this.copy.failed; }
            finally { this.busy = false; }
        },
        async submit() {
            if (this.busy || !this.verified || !this.consent) return;
            this.busy = true; this.error = '';
            try { await this.$stores.libraryMemberRequest.createLibraryMemberRequest({ library_id: this.libraryId, member_type_id: this.planId, application: this.form, plan_terms_key: this.plans.find(p => p.id === this.planId)?.terms_key, policy_id: this.policy.id, preferred_channel: this.channel, consent: true }); this.state = this.copy.pending; this.$emit('submitted'); }
            catch (e) { this.reloadAvailable = Boolean(e.response?.data?.errors?.policy_id || e.response?.data?.errors?.member_type_id); this.error = Object.values(e.response?.data?.errors || {}).flat().join(' ') || e.response?.data?.message || this.copy.failed; }
            finally { this.busy = false; }
        }
    }
};
</script>
