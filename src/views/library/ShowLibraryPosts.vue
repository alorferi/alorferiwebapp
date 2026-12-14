<template>
    <PostFeed :source="'/api/libraries/' + library.id + '/posts'" :empty-message="$t('profilePage.noDiscussions')" />
</template>

<script>
import PostFeed from "@/views/post/PostFeed";
export default {
  name: "ShowLibraryPosts",
  components: {
    PostFeed
  },
  props: ["library"]
};
</script>
