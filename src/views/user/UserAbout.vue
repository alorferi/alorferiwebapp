<template>
    <section class="profile-summary">
        <h2>{{ $t("libraryHome.about") }}</h2>
        <p v-if="!compact" class="font-semibold">{{ user.first_name }} {{ user.surname }}</p>
        <p v-if="user.nickname"><i class="far fa-user" aria-hidden="true" />{{ user.nickname }}</p>
        <p v-if="user.intro" class="reader-intro" :class="{ 'profile-excerpt': compact }">{{ user.intro }}</p>
        <p v-else>{{ $t("profilePage.noIntro") }}</p>
        <router-link v-if="isItMe(user) && !user.intro" class="profile-text-action" :to="{ name: 'users.edit-me' }">
            <i class="fas fa-pen" aria-hidden="true" />{{ $t("profilePage.addIntro") }}
        </router-link>
        <button v-else-if="compact && user.intro" type="button" class="profile-text-action" @click="$emit('expand')">
            {{ $t("profilePage.details") }} <i class="fas fa-arrow-right" aria-hidden="true" />
        </button>
    </section>
</template>
<script>
export default {
    name: "UserAbout",
    props: { user: Object, compact: Boolean },
    emits: ["expand"]
};
</script>
