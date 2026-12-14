<template>
    <router-link v-if="user?.id" :to="profilePath(user)"
        class="flex items-center gap-3 py-3 border-b border-light break-words">
        <UserPhoto :user="user" size="44" />
        <span class="flex-1 min-w-0">{{ user.first_name }} {{ user.surname }}</span>
        <i class="fas fa-chevron-right" aria-hidden="true" />
    </router-link>
</template>
<script>
import UserPhoto from "@/views/user/UserPhoto";
export default {
    name: "UserFollowerListItem",
    props: { user: Object },
    components: { UserPhoto }
};
</script>
