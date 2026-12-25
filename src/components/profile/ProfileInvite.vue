<template>
    <section class="profile-invite">
        <span class="profile-lock"><i class="fas fa-lock" aria-hidden="true" /></span>
        <h2>{{ $t(library ? "preview.library" : "preview.reader") }}</h2>
        <div>
            <button type="button" class="profile-action profile-primary" @click="$emit('authenticate', 'login')">{{ $t("login") }}</button>
            <button type="button" class="profile-action" @click="$emit('authenticate', 'register')">{{ $t("create_new_account") }}</button>
        </div>
    </section>
</template>
<script>
export default { props: { library: Boolean }, emits: ['authenticate'] };
</script>
