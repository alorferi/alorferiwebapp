<template><LibrariesHub @authenticate="(mode, tab) => $emit('authenticate', mode, tab)" /></template>
<script>
import LibrariesHub from '@/components/social/LibrariesHub.vue';
export default { name: 'SearchLibraryListView', components: { LibrariesHub }, emits: ['authenticate'] };
</script>
