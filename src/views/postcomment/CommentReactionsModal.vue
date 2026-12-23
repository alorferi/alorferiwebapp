<template>
    <UiModal :model-value="true" :title="bengali ? 'প্রতিক্রিয়া' : 'Reactions'" ok-only close-on-confirm centered @update:model-value="value => !value && $emit('close')">
        <LikeListItem v-for="like in rows" :key="like.attributes.id" :like="like.attributes" />
        <p v-if="failed" role="alert">{{ $t('social.requestError') }}</p>
        <button v-if="next || failed" type="button" class="ui-button" :disabled="busy" @click="load">{{ $t(failed ? 'social.retry' : 'social.loadMore') }}</button>
        <Loading v-if="busy" />
    </UiModal>
</template>
<script>
import axios from '@/api';
import mixin from '@/mixin';
import LikeListItem from '@/views/postlike/LikeListItem.vue';
import Loading from '@/components/Loading.vue';
export default {
  components: { LikeListItem, Loading }, props: ['comment'], emits: ['close'],
  data: () => ({ rows: [], next: null, busy: false, failed: false }),
  computed: { bengali() { return this.$stores.language.activeLanguage === 'bn'; } },
  mounted() { this.load(); },
  methods: {
    async load() {
      if (this.busy) return;
      this.busy = true; this.failed = false;
      try {
        const response = await axios.get(this.next || mixin.methods.getApiUrl(`/api/comments/${this.comment.id}/likes`), { headers: mixin.methods.getAuthorizationBearerToken() });
        const ids = new Set(this.rows.map(row => row.attributes.id));
        this.rows.push(...response.data.data.filter(row => !ids.has(row.attributes.id)));
        this.next = response.data.links?.next || null;
      } catch { this.failed = true; }
      finally { this.busy = false; }
    }
  }
};
</script>
