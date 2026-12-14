<template>
    <div class="edit-page">
        <header class="edit-heading"><button class="edit-back" type="button" @click="cancel"><span aria-hidden="true">←</span>{{ copy.back }}</button><p class="edit-eyebrow">{{ copy.library }}</p><h1>{{ edit ? copy.libraryTitle : copy.createTitle }}</h1><p>{{ edit ? copy.libraryDescription : copy.createDescription }}</p></header>
        <div v-if="loading" class="edit-panel edit-loading" role="status"><Loading /><p>{{ copy.loading }}</p></div>
        <div v-else-if="loadError" class="edit-error-summary" role="alert"><p>{{ copy.error }}</p><button class="edit-button edit-button-secondary" type="button" @click="load">{{ copy.retry }}</button></div>
        <template v-else>
            <div v-if="saveError" ref="errorSummary" role="alert" tabindex="-1" class="edit-error-summary"><strong>{{ copy.errorTitle }}</strong><p>{{ errorMessage || copy.error }}</p><ul v-if="Object.keys(errors).length"><li v-for="(messages, key) in errors" :key="key"><a :href="'#' + key">{{ messages.join(' ') }}</a></li></ul></div>
            <div class="edit-grid" :class="{ 'edit-grid-create': !edit }">
                <form id="library-edit-form" ref="editForm" class="edit-main" :aria-busy="saving" @submit.prevent="submit" @input="markDirty" @change="markDirty">
                    <fieldset :disabled="saving" class="edit-fieldset">
                        <EditSection id="library-identity" :title="copy.libraryIdentity" :description="copy.libraryIdentityHint"><div class="edit-fields">
                            <div class="edit-field-wide"><EditTextField name="name" type="text" :label="copy.name" :data="form.name" :errors="errors" required :maxlength="100" autocomplete="organization" @update:field="form.name = $event" /></div>
                            <div class="edit-field edit-field-wide"><label for="about">{{ copy.about }}</label><textarea id="about" v-model="form.about" name="about" rows="4" maxlength="1000" :aria-invalid="Boolean(errors.about)" aria-describedby="about-hint" /><p id="about-hint" class="edit-hint">{{ copy.aboutHint }}</p><p v-if="errors.about" class="edit-error">{{ errors.about.join(' ') }}</p></div>
                            <EditTextField name="founded_at" type="date" :label="copy.founded" :data="form.founded_at" :errors="errors" @update:field="form.founded_at = $event" />
                            <EditTextField name="govt_reg_no" type="text" :label="copy.registration" :data="form.govt_reg_no" :errors="errors" @update:field="form.govt_reg_no = $event" />
                        </div></EditSection>
                        <EditSection id="library-location" :title="copy.location" :description="copy.locationHint"><div class="edit-fields"><div class="edit-field-wide"><EditTextField name="address" type="text" :label="copy.address" :data="form.address.house" :errors="errors" :required="!edit" autocomplete="street-address" @update:field="form.address.house = $event" /></div><EditTextField name="post_code" type="text" :label="copy.postcode" :data="form.post_code" :errors="errors" inputmode="numeric" :maxlength="10" autocomplete="postal-code" @update:field="form.post_code = $event" /></div></EditSection>
                        <EditSection id="library-details" :title="copy.more"><div class="edit-fields"><EditTextField name="total_bookshelves" type="number" :label="copy.shelves" :data="form.total_bookshelves" :errors="errors" min="0" step="1" inputmode="numeric" @update:field="form.total_bookshelves = $event" /><div class="edit-field-wide"><EditTextField name="web_site_url" type="url" :label="copy.website" :data="form.web_site_url" :errors="errors" autocomplete="url" @update:field="form.web_site_url = $event" /><p class="edit-hint">{{ copy.websiteHint }}</p></div></div></EditSection>
                        <EditSection v-if="!edit" id="library-create-contacts" :title="copy.contacts"><div class="edit-fields"><EditTextField name="email" type="email" label="Library Email" :data="form.email" :errors="errors" required autocomplete="email" @update:field="form.email = $event" /><EditTextField name="mobile" type="tel" label="Library Mobile" :data="form.mobile" :errors="errors" required autocomplete="tel" @update:field="form.mobile = $event" /></div></EditSection>
                    </fieldset>
                </form>
                <aside v-if="edit" class="edit-aside"><EditSection id="library-contacts" :title="copy.contacts" :description="copy.contactHint"><ContactEditor :disabled="saving" channel="email" :initial-value="form.email || ''" :initial-verified="Boolean(form.email_verified_at)" :library-id="String($route.params.id)" @saved="updateContacts" /><ContactEditor :disabled="saving" channel="mobile" :initial-value="form.mobile || ''" :initial-verified="Boolean(form.mobile_verified_at)" :library-id="String($route.params.id)" @saved="updateContacts" /></EditSection><div class="edit-note"><span aria-hidden="true">✓</span><p>{{ copy.contactNote }}</p></div></aside>
            </div>
            <EditActions form-id="library-edit-form" :dirty="dirty" :saving="saving" @cancel="cancel" />
        </template>
    </div>
</template>
<script>
import { getCurrentInstance } from 'vue';
import axios from '@/api';
import ContactEditor from '@/components/ContactEditor.vue';
import EditSection from '@/components/EditSection.vue';
import EditActions from '@/components/EditActions.vue';
import EditTextField from '@/components/EditTextField';
import Loading from '@/components/Loading';
import { editorText } from '@/components/editText';
import { useEditExperience } from '@/composables/useEditExperience';
import '@/styles/edit-page.css';
export default {
    name: 'LibraryForm', components: { ContactEditor, EditSection, EditActions, EditTextField, Loading }, props: { edit: Boolean },
    setup() { const instance = getCurrentInstance(); return useEditExperience(() => (editorText[instance.proxy.$i18n.locale] || editorText.en).discard, () => instance.proxy.$stores.auth?.isLoggedIn !== false); },
    data() { return { form: { name: '', about: '', address: { house: '' }, email: '', mobile: '', post_code: '', founded_at: '', govt_reg_no: '', web_site_url: '', total_bookshelves: '' }, loading: this.edit, loadError: false, saving: false, saveError: false, errorMessage: '', errors: {} }; },
    computed: { copy() { return editorText[this.$i18n.locale] || editorText.en; } },
    mounted() { if (this.edit) this.load(); },
    methods: {
        cancel() { this.$router.push(this.edit ? this.profilePath({ ...this.form, id: this.$route.params.id }, true) : { name: 'my-libraries' }); },
        updateContacts(record) { for (const key of ['email', 'mobile', 'email_verified_at', 'mobile_verified_at']) if (key in record) this.form[key] = record[key]; },
        async load() {
            this.loading = true; this.loadError = false;
            try {
                const response = await axios.get(this.getApiUrl('/api/libraries/' + this.$route.params.id), { headers: this.getAuthorizationBearerToken() });
                if (this.componentLeaving) return;
                const resource = response.data.data, record = resource.attributes || resource;
                this.form = { ...this.form, ...record, address: { house: '', ...(record.address || {}) }, post_code: record.address?.post_code || '', founded_at: record.founded_at ? record.founded_at.slice(0, 10) : '' };
            } catch { this.loadError = true; } finally { this.loading = false; }
        },
        async submit() {
            if (this.saving) return;
            this.saving = true; this.saveError = false; this.errors = {}; this.errorMessage = '';
            try {
                const address = {};
                for (const key of ['house', 'road', 'village', 'po_name', 'police_station_id', 'subdistrict_id', 'district_id', 'country_id']) if (key in this.form.address) address[key] = this.form.address[key];
                if (!('subdistrict_id' in address) && this.form.address.subdistrict?.id) address.subdistrict_id = this.form.address.subdistrict.id;
                address.post_code = this.form.post_code || null;
                const payload = { address };
                for (const key of ['name', 'about', 'founded_at', 'govt_reg_no', 'web_site_url', 'total_bookshelves']) payload[key] = this.form[key] === '' ? null : this.form[key];
                if (!this.edit) { payload.email = this.form.email; payload.mobile = this.form.mobile; }
                if (this.form.location) payload.location = { lat: this.form.location.lat, lon: this.form.location.lon, alt: this.form.location.alt };
                const response = await axios({ url: this.getApiUrl('/api/libraries' + (this.edit ? '/' + this.$route.params.id : '')), method: this.edit ? 'PUT' : 'POST', data: payload, headers: this.getAuthorizationBearerToken() });
                if (this.componentLeaving) return;
                const resource = response.data.data, id = this.edit ? this.$route.params.id : resource && (resource.attributes || resource).id || resource;
                this.markSaved();
                await this.$router.push(this.profilePath({ ...this.form, ...(resource?.attributes || resource), id }, true));
            } catch (error) {
                this.errors = error.response?.data?.errors || {}; this.errorMessage = error.response?.data?.message || ''; this.saveError = true;
                this.$nextTick(() => this.$refs.errorSummary?.focus());
            } finally { this.saving = false; }
        }
    }
};
</script>
