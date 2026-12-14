<template>
    <ProfileDirectory :library="library" :item-component="row" />
</template>
<script>
import ProfileDirectory from "@/components/profile/ProfileDirectory.vue";
import row from "./LibraryMemberListItem.vue";
export default {
    components: { ProfileDirectory },
    props: { library: Object },
    computed: { row() { return row; } }
};
</script>
