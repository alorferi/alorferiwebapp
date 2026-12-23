import { defineStore } from "pinia";
import { useStores } from "./registry";
import axios from "@/api";
import mixin from "@/mixin";
export function postMatchesSource(post, source) {
  if (!source || source === '/api/posts') return true;
  const onWall = id => post.postable_type === 'App\\Models\\Library' && String(post.postable?.id || post.postable_id) === id;
  const activity = source.match(/^\/api\/libraries\/([^/]+)\/activity-posts$/);
  if (activity) return onWall(activity[1]) || String(post.location_library?.id) === activity[1];
  const wall = source.match(/^\/api\/libraries\/([^/]+)\/posts$/);
  if (wall) return onWall(wall[1]);
  const tagged = source.match(/^\/api\/libraries\/([^/]+)\/tagged-posts$/);
  if (tagged) return String(post.location_library?.id) === tagged[1] && !onWall(tagged[1]);
  const user = source.match(/^\/api\/users\/([^/]+)\/posts$/);
  return !user || post.postable_type === 'App\\Models\\User' && String(post.postable_id || post.user?.id) === user[1];
}
function resetFeed(state, source = null) {
  state.postsResponse = {
    data: [],
    links: null,
    meta: null
  };
  state.postsPaging = {
    source,
    generation: state.postsPaging.generation + 1,
    loading: false,
    loaded: false,
    next: null,
    error: false
  };
}
function appendPosts(state, response) {
  const ids = new Set(state.postsResponse.data.map(post => String(post.attributes.id)));
  for (const post of response.data) {
    const id = String(post.attributes.id);
    if (!ids.has(id)) {
      ids.add(id);
      state.postsResponse.data.push(post);
    }
  }
  state.postsResponse.links = response.links;
  state.postsResponse.meta = response.meta;
}
export const usePostStore = defineStore("post", {
  state: () => ({
    postsResponse: {
      data: [],
      links: null,
      meta: null
    },
    post: null,
    postsPaging: {
      source: null,
      generation: 0,
      loading: false,
      loaded: false,
      next: null,
      error: false
    }
  }),
  getters: {},
  actions: {
    removePostsOfUser(user) {
      this.postsResponse.data = this.postsResponse.data.filter(post => post.attributes.user.id !== user.id);
    },
    setPost(newPost) {
      const state = this;
      state.post = newPost;
    },
    insertPostToFeed(newPost) {
      const state = this;
      const id = String(newPost.attributes.id);
      state.postsResponse.data = state.postsResponse.data.filter(post => String(post.attributes.id) !== id);
      if (postMatchesSource(newPost.attributes, state.postsPaging.source)) state.postsResponse.data.unshift(newPost);
    },
    updatePostToFeed(updatedPost) {
      const state = this;
      const updated = updatedPost.attributes;
      if (!postMatchesSource(updated, state.postsPaging.source)) {
        state.postsResponse.data = state.postsResponse.data.filter(item => item.attributes.id !== updated.id);
        return;
      }
      const item = state.postsResponse.data.find(item => item.attributes.id === updated.id);
      if (item) {
        const engagement = Object.fromEntries(['comments_data', 'likes_data', 'my_like'].filter(key => updated[key] == null).map(key => [key, item.attributes[key]]));
        Object.assign(item.attributes, updated, engagement);
        if (updated.image_url) item.attributes.image_url = updated.image_url + '?rand=' + Date.now();
      }
    },
    removePost(post) {
      const state = this;
      state.postsResponse.data.forEach(function (postItem, index, arr) {
        if (postItem.attributes.id == post.id) {
          arr.splice(index, 1);
        }
      });
    },
    clearPostsResponse() {
      const state = this;
      resetFeed(state);
    },
    beginPostsFeed(source) {
      const state = this;
      resetFeed(state, source);
    },
    releasePostsFeed(generation) {
      const state = this;
      if (state.postsPaging.generation === generation) resetFeed(state);
    },
    setPostsPaging({
      generation,
      ...changes
    }) {
      const state = this;
      if (state.postsPaging.generation === generation) Object.assign(state.postsPaging, changes);
    },
    setPostsResponse(payload) {
      const state = this;
      return appendPosts(state, payload);
    },
    setUserPostsResponse(payload) {
      const state = this;
      return appendPosts(state, payload);
    },
    pushPostComments(payload) {
      const state = this;
      state.postsResponse.data.forEach(function (post) {
        if (post.attributes.id == payload.post.id) {
          if (post.attributes.comments_data == null) {
            post.attributes.comments_data = payload.data;
          } else {
            payload.data.data.forEach(function (comment) {
              post.attributes.comments_data.data.push(comment);
              post.attributes.comments_data.meta.total++;
            });
          }
        }
      });
    },
    reactionTargets(post) {
      return [...new Set([post, ...this.postsResponse.data.filter(item => item.attributes.id === post.id).map(item => item.attributes)])];
    },
    pushPostLikes(payload) {
      this.reactionTargets(payload.post).forEach(post => { post.likes_data = payload.data; });
    },
    pushMyLikeOnPost(payload) {
      this.reactionTargets(payload.post).forEach(post => { post.my_like = payload.my_like; });
    },
    reconcileReaction({ post, like, total }) {
      this.reactionTargets(post).forEach(current => {
        const previous = current.my_like;
        const likes = current.likes_data || { data: [], meta: { total: 0 } };
        const before = likes.meta?.total ?? likes.data.length;
        const rows = likes.data.filter(item => item.attributes.id !== previous?.id && item.attributes.id !== like?.id);
        if (like) rows.unshift({ type: 'Like', attributes: like });
        current.likes_data = { ...likes, data: rows, meta: { ...likes.meta, total: total ?? Math.max(0, before + (like ? 1 : 0) - (previous ? 1 : 0)) } };
        current.my_like = like;
      });
    },
    removeMyLikeFromPost(packet) {
      this.reconcileReaction({ post: packet.overhead.post, like: null, total: packet.total });
    },
    removePostComment(packet) {
      const state = this;
      state.postsResponse.data.forEach(function (postItem) {
        if (postItem.attributes.id == packet.overhead.post.id) {
          postItem.attributes.comments_data.data.forEach(function (commentItem, index, arr) {
            if (commentItem.attributes.id == packet.overhead.comment.id) {
              arr.splice(index, 1);
              const meta = postItem.attributes.comments_data.meta;
              if (meta) meta.total = Math.max(0, meta.total - 1);
            }
          });
        }
      });
    },
    fetchPostFeed(options = {}) {
      const appStores = useStores();
      return appStores.post.fetchPostsPage({
        ...options,
        source: "/api/posts"
      });
    },
    async fetchPostsPage({
      source,
      generation,
      reset = false,
      retry = false,
      preview = false
    }) {
      const appStores = useStores();
      const state = this;
      if (!appStores.auth.isLoggedIn) return null;
      if (generation != null && generation !== state.postsPaging.generation) return null;
      if (reset || state.postsPaging.source !== source) appStores.post.beginPostsFeed(source);
      const paging = state.postsPaging;
      if (paging.loading || paging.error && !retry || paging.loaded && !paging.next) return null;
      const requestGeneration = paging.generation;
      const token = appStores.auth.access_token;
      const current = () => state.postsPaging.generation === requestGeneration && state.postsPaging.source === source && appStores.auth.isLoggedIn && appStores.auth.access_token === token;
      appStores.post.setPostsPaging({
        generation: requestGeneration,
        loading: true,
        error: false
      });
      try {
        const firstUrl = mixin.methods.getApiUrl(source);
        const pageUrl = new URL(paging.loaded ? paging.next : firstUrl, firstUrl);
        pageUrl.searchParams.set("include_engagement", "1");
        if (preview) pageUrl.searchParams.set("preview", "1");
        const url = pageUrl.href;
        const response = await axios.get(url, {
          headers: mixin.methods.getAuthorizationBearerToken()
        });
        if (!current()) return null;
        if (!response.data || !Array.isArray(response.data.data)) throw new Error("Invalid post page");
        appStores.post.setPostsResponse(response.data);
        appStores.post.setPostsPaging({
          generation: requestGeneration,
          loading: false,
          loaded: true,
          error: false,
          next: response.data.links && response.data.links.next || null
        });
        return response;
      } catch (error) {
        if (!current()) return null;
        appStores.post.setPostsPaging({
          generation: requestGeneration,
          loading: false,
          error: true
        });
        throw error;
      }
    }
  }
});
export default usePostStore;
