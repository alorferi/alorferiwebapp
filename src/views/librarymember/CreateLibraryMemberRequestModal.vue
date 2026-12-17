<template><UiModal :title="library.name" v-model="visible" :hide-footer="true"><MembershipForm v-if="visible" :library-id="library.id" :title="library.name" @submitted="$emit('onClickOk')" /></UiModal></template>
<script>
import MembershipForm from './MembershipForm.vue';
export default { components: { MembershipForm }, props: { showMemberRequestModal: Boolean, library: Object }, emits: ['onClickOk', 'onUpdateVisibleState', 'onClickCancel'], computed: { visible: { get() { return this.showMemberRequestModal; }, set(value) { this.$emit('onUpdateVisibleState', value); if (!value) this.$emit('onClickCancel'); } } } };
</script>
