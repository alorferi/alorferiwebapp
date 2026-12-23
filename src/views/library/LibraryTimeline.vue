<template>
    <div>
        <h2 v-if="activity" class="mb-4 text-lg font-semibold">{{ $t('libraryHome.activity') }}</h2>
        <CreateLibraryPost v-if="!activity && library.can_post_to_wall" :library="library" />
        <ShowLibraryPosts :library="library" :activity="activity" />
        <RecentLibraryBooks v-if="activity" :library="library" />
    </div>
</template>
<script>
import CreateLibraryPost from "@/views/library/CreateLibraryPost";
import ShowLibraryPosts from "@/views/library/ShowLibraryPosts";
import RecentLibraryBooks from "./RecentLibraryBooks.vue";
export default {
    name: "LibraryTimeline",
    props: { library: Object, activity: Boolean },
    components: { ShowLibraryPosts, CreateLibraryPost, RecentLibraryBooks }
};
</script>
