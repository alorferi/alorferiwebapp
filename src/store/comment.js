import { defineStore } from "pinia";
import { useStores } from "./registry";
import axios from "@/api";
import mixin from "../mixin";
export const useCommentStore = defineStore("comment", {
  state: () => ({
    comment: null,
    reacting: {}
  }),
  getters: {},
  actions: {
    targets(comment) {
      const posts = useStores().post;
      return [...new Set([comment, ...posts.postsResponse.data.flatMap(row => row.attributes.comments_data?.data || [])
        .filter(row => row.attributes.id === comment.id).map(row => row.attributes)])];
    },
    async fetchEngagement(comment) {
      const headers = mixin.methods.getAuthorizationBearerToken();
      const base = mixin.methods.getApiUrl(`/api/comments/${comment.id}/likes`);
      const [likes, mine] = await Promise.all([axios.get(base, { headers }), axios.get(`${base}/my-like`, { headers })]);
      this.targets(comment).forEach(target => {
        target.likes_data = likes.data;
        target.my_like = mine.data?.data?.attributes || null;
      });
    },
    async react(comment, reaction) {
      if (this.reacting[comment.id]) return;
      this.reacting[comment.id] = true;
      try {
        const headers = mixin.methods.getAuthorizationBearerToken();
        const base = mixin.methods.getApiUrl(`/api/comments/${comment.id}/likes`);
        const response = reaction ? await axios.post(base, { emoji_html_code: reaction.code }, { headers })
          : await axios.delete(`${base}/${comment.my_like.id}`, { headers });
        const like = response.data.data?.attributes || null;
        this.targets(comment).forEach(target => {
          const previous = target.my_like;
          const likes = target.likes_data || { data: [], meta: { total: 0 } };
          const rows = likes.data.filter(row => row.attributes.id !== previous?.id && row.attributes.id !== like?.id);
          if (like) rows.unshift({ type: 'Like', attributes: like });
          target.likes_data = { ...likes, data: rows, meta: { ...likes.meta,
            total: response.data.meta?.total ?? Math.max(0, (likes.meta?.total || 0) + (like ? 1 : 0) - (previous ? 1 : 0)) } };
          target.my_like = like;
        });
      } finally { delete this.reacting[comment.id]; }
    },
    setComment(newComment) {
      const state = this;
      state.comment = newComment;
    },
    fetchPostComments(post) {
      const appStores = useStores();
      return new Promise((resolve, reject) => {
        var url = mixin.methods.getApiUrl("/api/posts/" + post.id + "/comments?include_engagement=1");
        const headers = mixin.methods.getAuthorizationBearerToken();
        axios({
          url: url,
          headers: headers,
          method: "GET"
        }).then(response => {
          appStores.post.pushPostComments({
            post: post,
            data: response.data
          });
          resolve(response);
        }).catch(err => {
          console.log("err:", err);
          reject(err);
        });
      });
    },
    storePostComment(packet) {
      const appStores = useStores();
      return new Promise((resolve, reject) => {
        let post_id = packet.overhead.post.id;
        var url = mixin.methods.getApiUrl("/api/posts/" + post_id + "/comments");
        const headers = mixin.methods.getAuthorizationBearerToken();
        headers["Content-Type"] = "application/json";
        axios({
          url: url,
          headers: headers,
          method: "POST",
          data: packet.payload
        }).then(response => {
          appStores.comment.setComment(response.data.data.attributes);
          var data = [];
          data.push(response.data.data);
          let comments = {
            data: data,
            meta: {
              total: 1
            }
          };
          appStores.post.pushPostComments({
            post: packet.overhead.post,
            data: comments,
            append: true
          });
          resolve(response);
        }).catch(err => {
          console.log("err:", err);
          reject(err);
        });
      });
    },
    deletePostComment(packet) {
      const appStores = useStores();
      return new Promise((resolve, reject) => {
        var url = mixin.methods.getApiUrl("/api/posts/" + packet.overhead.post.id + "/comments/" + packet.overhead.comment.id);
        const headers = mixin.methods.getAuthorizationBearerToken();
        axios({
          url: url,
          headers: headers,
          method: "DELETE"
        }).then(response => {
          appStores.post.removePostComment(packet);
          resolve(response);
        }).catch(err => {
          console.log("err:", err);
          reject(err);
        });
      });
    }
  }
});
export default useCommentStore;
