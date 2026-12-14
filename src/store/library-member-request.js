import { defineStore } from "pinia";
import { useStores } from "./registry";
import axios from "@/api";
import mixin from '../mixin';
export const useLibraryMemberRequestStore = defineStore("libraryMemberRequest", {
  state: () => ({
    activeRequest: 0,
    myLibraryMemberRequest: JSON.parse(localStorage.getItem("myLibraryMemberRequest") || null)
  }),
  getters: {},
  actions: {
    setMyLibraryMemberRequest(myLibraryMemberRequest) {
      const state = this;
      state.myLibraryMemberRequest = myLibraryMemberRequest;
    },
    async fetchMyLibraryMemberRequest(library_id) {
      const version = ++this.activeRequest;
      const auth = useStores().auth;
      const token = auth.access_token;
      this.myLibraryMemberRequest = null;
      const url = mixin.methods.getApiUrl("/api/libraries/" + library_id + "/member-requests/my-request");
      const response = await axios.get(url, mixin.methods.getHeaderWithAuthorizationBearerToken());
      if (this.activeRequest === version && auth.access_token === token) this.myLibraryMemberRequest = response.data.data.attributes;
      return response;
    },
    async createLibraryMemberRequest(payload) {
      const version = ++this.activeRequest;
      const auth = useStores().auth;
      const token = auth.access_token;
      const url = mixin.methods.getApiUrl("/api/libraries/" + payload.library_id + "/member-requests");
      const response = await axios.post(url, payload, mixin.methods.getHeaderWithAuthorizationBearerToken());
      if (this.activeRequest === version && auth.access_token === token) this.setMyLibraryMemberRequest(response.data.data.attributes);
      return response;
    }
  }
});
export default useLibraryMemberRequestStore;
