<template>
    <ProfileDirectory :library="library" :item-component="row" books />
</template>
<script>
import ProfileDirectory from "@/components/profile/ProfileDirectory.vue";
import row from "./LibraryBookListItem.vue";
export default {
    components: { ProfileDirectory },
    props: { library: Object },
    computed: { row() { return row; } }
};
</script>
