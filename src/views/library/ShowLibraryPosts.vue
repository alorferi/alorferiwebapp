<template>
    <PostFeed :source="'/api/libraries/' + library.id + (activity ? '/activity-posts' : '/posts')"
        :preview="activity" :auto-load="!activity"
        :empty-message="$t(activity ? 'libraryHome.empty' : 'profilePage.noDiscussions')" />
</template>

<script>
import PostFeed from "@/views/post/PostFeed";
export default {
  name: "ShowLibraryPosts",
  components: {
    PostFeed
  },
  props: { library: Object, activity: Boolean }
};
</script>
