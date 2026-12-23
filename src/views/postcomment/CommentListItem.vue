<template>
    <div class="flex items-start gap-3 p-2" :data-comment-id="comment.id">
        <UserPhoto :user="comment.user" size="28" />
        <div class="min-w-0 flex-1 social-comment-bubble">
            <div class="flex justify-between gap-2">
                <div class="min-w-0">
                    <router-link
                        class="font-semibold text-sm break-words"
                        :to="profilePath(comment.user)"
                        >{{ comment.user.first_name }} {{ comment.user.surname }}</router-link
                    >
                    <time class="block text-xs text-secondary" :datetime="comment.created_at">{{
                        momentFromNow(comment.created_at)
                    }}</time>
                </div>
                <UiDropdown
                    v-if="isAbletoDeleteComment"
                    trigger-class="ui-button ui-button-link"
                    :label="$t('social.commentActions')"
                >
                    <template #trigger><i class="fas fa-ellipsis-h" aria-hidden="true"></i></template>
                    <button type="button" class="ui-menu-item text-danger" :disabled="deleting" @click="deleteComment">
                        {{ $t("social.deleteComment") }}
                    </button>
                </UiDropdown>
            </div>
            <p class="whitespace-pre-line break-words text-sm mb-0 mt-2">{{ comment.body }}</p>
            <div class="flex flex-wrap items-center gap-2 mt-1">
                <ReactionButton :reaction="comment.my_like" :disabled="reactionBusy || $stores.comment?.reacting?.[comment.id] || !reactionReady" @toggle="react(comment.my_like ? null : reactions[0])" @select="selectReaction" />
                <button v-if="reactionCount" type="button" class="social-read-more" @click="showReactions = true">
                    <span v-for="icon in reactionIcons" :key="icon.type" aria-hidden="true">{{ icon.emoji }}</span> {{ reactionCount }}
                </button>
                <button v-if="!reactionReady && !reactionBusy" type="button" class="social-read-more" @click="loadReaction">{{ $t('social.retry') }}</button>
            </div>
            <CommentReactionsModal v-if="showReactions" :comment="comment" @close="showReactions = false" />
            <p v-if="failed" role="alert" class="text-sm text-danger mt-2 mb-0">{{ $t("social.requestError") }}</p>
        </div>
    </div>
</template>
<script>
import UserPhoto from "../user/UserPhoto";
import ReactionButton from '@/components/social/ReactionButton.vue';
import CommentReactionsModal from './CommentReactionsModal.vue';
import { reactionFor, reactions } from '@/components/social/reactions';
export default {
  name: "CommentListItem",
  props: ["comment", "post"],
  components: {
    UserPhoto, ReactionButton, CommentReactionsModal
  },
  data() {
    return {
      deleting: false,
      reactionBusy: false, reactionReady: false, showReactions: false, reactions,
      failed: false
    };
  },
  computed: {
    reactionCount() { return this.comment.likes_data?.meta?.total || 0; },
    reactionIcons() {
      const seen = new Set();
      return [this.comment.my_like, ...(this.comment.likes_data?.data || []).map(row => row.attributes)]
        .filter(Boolean).map(reactionFor).filter(icon => !seen.has(icon.type) && seen.add(icon.type)).slice(0, 4);
    },
    isAbletoDeleteComment() {
      return this.comment.user.id === this.$stores.user.activeUser.id || this.post.user.id === this.$stores.user.activeUser.id;
    }
  },
  mounted() { this.loadReaction(); },
  methods: {
    async loadReaction() {
      if (this.comment.likes_data) { this.reactionReady = true; return; }
      this.reactionBusy = true;
      this.failed = false;
      try { await this.$stores.comment.fetchEngagement(this.comment); this.reactionReady = true; }
      catch { this.failed = true; }
      finally { this.reactionBusy = false; }
    },
    selectReaction(reaction) {
      if (reactionFor(this.comment.my_like)?.type !== reaction.type) return this.react(reaction);
    },
    async react(reaction) {
      if (this.reactionBusy || !this.reactionReady) return;
      this.reactionBusy = true;
      this.failed = false;
      try { await this.$stores.comment.react(this.comment, reaction); }
      catch { this.failed = true; }
      finally { this.reactionBusy = false; }
    },
    async deleteComment() {
      if (this.deleting) return;
      this.deleting = true;
      this.failed = false;
      try {
        await this.$stores.comment.deletePostComment({
          overhead: {
            post: this.post,
            comment: this.comment
          }
        });
      } catch (error) {
        this.failed = true;
      } finally {
        this.deleting = false;
      }
    }
  }
};
</script>
