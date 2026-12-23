<template>
    <div class="ui-card social-composer">
        <div class="social-composer-row">
            <router-link class="social-composer-avatar" :to="profilePath(activeUser)">
                <UserPhoto :user="activeUser" size="40" />
            </router-link>
            <button type="button" class="social-composer-prompt" @click="showEditor = true">
                {{ $t('social.startDiscussion') }}
            </button>
        </div>
        <CreateOrEditPostModal :show="showEditor" :postable_type="library ? 'library' : 'User'"
            :postable_id="library?.id" @updateVisibleState="showEditor = $event" />
    </div>
</template>
<script>
import UserPhoto from '@/views/user/UserPhoto.vue';
import CreateOrEditPostModal from './CreateOrEditPostModal.vue';
export default {
    name: 'DiscussionComposer',
    components: { UserPhoto, CreateOrEditPostModal },
    props: { library: { type: Object, default: null } },
    data: () => ({ showEditor: false }),
    computed: { activeUser() { return this.$stores.user.activeUser || {}; } }
};
</script>
