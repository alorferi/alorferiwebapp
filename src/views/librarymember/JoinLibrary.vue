<template><main class="max-w-2xl mx-auto p-4"><MembershipForm :key="$route.params.id" :library-id="$route.params.id" /></main></template>
<script>
import MembershipForm from './MembershipForm.vue';
export default { components: { MembershipForm } };
</script>
