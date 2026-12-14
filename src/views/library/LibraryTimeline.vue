<template>
    <div>
        <CreateLibraryPost v-if="hasMemberPermission('library_edit')" :library="library" class="mb-4" />
        <ShowLibraryPosts :library="library" />
    </div>
</template>
<script>
import CreateLibraryPost from "@/views/library/CreateLibraryPost";
import ShowLibraryPosts from "@/views/library/ShowLibraryPosts";
export default {
    name: "LibraryTimeline",
    props: { library: Object },
    components: { ShowLibraryPosts, CreateLibraryPost }
};
</script>
