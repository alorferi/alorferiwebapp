<template>
    <DiscussionComposer :library="library" />
</template>
<script>
import DiscussionComposer from '@/views/post/DiscussionComposer.vue';
export default {
    name: 'CreateLibraryPost',
    components: { DiscussionComposer },
    props: { library: { type: Object, required: true } },
};
</script>
