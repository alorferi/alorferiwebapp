<template>
    <div class="edit-actions">
        <p role="status"><span class="edit-dot" :class="{ 'is-dirty': dirty }" aria-hidden="true" />{{ saving ? copy.saving : dirty ? copy.unsaved : copy.ready }}</p>
        <div><button type="button" class="edit-button edit-button-secondary" :disabled="saving" @click="$emit('cancel')">{{ copy.cancel }}</button><button class="edit-button edit-button-primary" type="submit" :form="formId" :disabled="saving">{{ saving ? copy.saving : copy.save }}</button></div>
    </div>
</template>
<script>
import { editorText } from '@/components/editText';
export default {
    name: 'EditActions', props: { formId: { type: String, required: true }, dirty: Boolean, saving: Boolean }, emits: ['cancel'],
    computed: { copy() { return editorText[this.$i18n.locale] || editorText.en; } }
};
</script>
