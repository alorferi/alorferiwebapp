<template>
    <div class="edit-page">
        <header class="edit-heading"><router-link class="edit-back" :to="profileDestination"><span aria-hidden="true">←</span>{{ copy.back }}</router-link><p class="edit-eyebrow">{{ copy.account }}</p><h1>{{ copy.profileTitle }}</h1><p>{{ copy.profileDescription }}</p></header>
        <div v-if="saveError" ref="errorSummary" role="alert" tabindex="-1" class="edit-error-summary"><strong>{{ copy.errorTitle }}</strong><p>{{ errorMessage || copy.error }}</p><ul v-if="Object.keys(errors).length"><li v-for="(messages, key) in errors" :key="key"><a :href="'#' + key">{{ messages.join(' ') }}</a></li></ul></div>
        <div class="edit-grid">
            <form id="profile-edit-form" ref="editForm" class="edit-main" :aria-busy="saving" @submit.prevent="submitForm" @input="markDirty" @change="markDirty">
                <fieldset :disabled="saving" class="edit-fieldset">
                    <EditSection id="profile-identity" :title="copy.identity" :description="copy.identityHint"><div class="edit-fields">
                        <ProfileUsernameField v-model="userData.username" :user-id="$stores.user.activeUser.id" :errors="errors" :disabled="saving" />
                        <EditTextField name="first_name" type="text" :label="copy.firstname" :data="userData.first_name" :errors="errors" required :maxlength="50" autocomplete="given-name" @update:field="userData.first_name = $event" />
                        <EditTextField name="surname" type="text" :label="copy.surname" :data="userData.surname" :errors="errors" :maxlength="50" autocomplete="family-name" @update:field="userData.surname = $event" />
                        <EditTextField name="nickname" type="text" :label="copy.nickname" :data="userData.nickname" :errors="errors" :maxlength="50" autocomplete="nickname" @update:field="userData.nickname = $event" />
                        <div class="edit-field edit-field-wide"><label for="intro">{{ copy.intro }}</label><textarea id="intro" v-model="userData.intro" name="intro" rows="3" maxlength="255" aria-describedby="intro-hint" /><p id="intro-hint" class="edit-hint">{{ copy.introHint }}</p><p v-if="errors.intro" class="edit-error">{{ errors.intro.join(' ') }}</p></div>
                    </div></EditSection>
                    <EditSection id="profile-personal" :title="copy.personal" :description="copy.personalHint"><div class="edit-fields"><EditTextField name="dob" type="date" :label="copy.dob" :data="userData.dob" :errors="errors" required autocomplete="bday" @update:field="userData.dob = $event" /><GenderInputField name="gender" :label="copy.gender" :data="userData.gender" :errors="errors" @update:field="userData.gender = $event; markDirty()" /></div></EditSection>
                    <EditSection id="profile-location" :title="copy.location" :description="copy.profileLocationHint"><div class="edit-field"><label for="address">{{ copy.address }}</label><textarea id="address" v-model="userData.address" name="address" autocomplete="street-address" maxlength="255" rows="3" /><p v-if="errors.address" class="edit-error">{{ errors.address.join(' ') }}</p></div></EditSection>
                </fieldset>
            </form>
            <aside class="edit-aside"><EditSection id="profile-contacts" :title="copy.contacts" :description="copy.contactHint"><ContactEditor :disabled="saving" channel="email" :initial-value="$stores.user.activeUser?.email || ''" :initial-verified="Boolean($stores.user.activeUser?.email_verified_at)" /><ContactEditor :disabled="saving" channel="mobile" :initial-value="$stores.user.activeUser?.mobile || ''" :initial-verified="Boolean($stores.user.activeUser?.mobile_verified_at)" /></EditSection><div class="edit-note"><span aria-hidden="true">✓</span><p>{{ copy.contactNote }}</p></div></aside>
        </div>
        <EditActions form-id="profile-edit-form" :dirty="dirty" :saving="saving" @cancel="$router.push(profileDestination)" />
    </div>
</template>
<script>
import { myProfilePath } from '@/profileLinks';
import ProfileUsernameField from '@/components/profile/ProfileUsernameField.vue';
import { getCurrentInstance } from 'vue';
import ContactEditor from '@/components/ContactEditor.vue';
import EditSection from '@/components/EditSection.vue';
import EditActions from '@/components/EditActions.vue';
import EditTextField from '@/components/EditTextField';
import GenderInputField from '@/components/GenderInputField';
import { editorText } from '@/components/editText';
import { useEditExperience } from '@/composables/useEditExperience';
import '@/styles/edit-page.css';
export default {
    name: 'EditMyProfile', components: { ProfileUsernameField, ContactEditor, EditSection, EditActions, EditTextField, GenderInputField },
    setup() { const instance = getCurrentInstance(); return useEditExperience(() => (editorText[instance.proxy.$i18n.locale] || editorText.en).discard, () => instance.proxy.$stores.auth?.isLoggedIn !== false); },
    data() {
        const user = this.$stores.user.activeUser;
        return { originalUsername: user.public_username || '', userData: { username: user.public_username || '', first_name: user.first_name || '', surname: user.surname || '', nickname: user.nickname || '', intro: user.intro || '', address: user.address || '', dob: user.dob ? user.dob.slice(0, 10) : '', gender: user.gender || '' }, errors: {}, saving: false, saveError: false, errorMessage: '' };
    },
    computed: { profileDestination() { return myProfilePath(this.$stores.user.activeUser); }, copy() { return editorText[this.$i18n.locale] || editorText.en; } },
    methods: {
        async submitForm() {
            if (this.saving) return;
            this.saving = true; this.saveError = false; this.errors = {}; this.errorMessage = '';
            try {
                const formData = { ...this.userData };
                if (formData.username === this.originalUsername) delete formData.username;
                else if (!formData.username) formData.username = null;
                await this.$stores.user.updateMe({ formData });
                this.markSaved();
                if (!this.componentLeaving) await this.$router.push(this.profileDestination);
            } catch (error) {
                this.errors = error.response?.data?.errors || {}; this.errorMessage = error.response?.data?.message || ''; this.saveError = true;
                this.$nextTick(() => this.$refs.errorSummary?.focus());
            } finally { this.saving = false; }
        }
    }
};
</script>
