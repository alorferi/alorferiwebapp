<template>
    <article class="directory-row">
        <UserPhoto :user="item" size="54" />
        <div>
            <h3>
                <router-link v-if="item.user_id" :to="profilePath({ id: item.user_id, public_username: item.public_username })">{{ name }}</router-link>
                <template v-else>{{ name }}</template>
            </h3>
            <small>{{ $t("profilePage.code") }} {{ item.member_code }}</small>
            <p v-if="item.total_reading_books != null && item.total_has_read_books != null">
                {{ $t("social.reading") }} {{ item.total_reading_books }} · {{ $t("social.hasRead") }} {{ item.total_has_read_books }}
            </p>
        </div>
    </article>
</template>
<script>
import UserPhoto from "@/views/user/UserPhoto.vue";
export default {
    components: { UserPhoto },
    props: { item: Object },
    computed: { name() { return [this.item.first_name, this.item.surname, this.item.nickname].filter(Boolean).join(" "); } }
};
</script>
