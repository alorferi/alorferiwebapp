import { defineStore } from "pinia";
import { useStores } from "./registry";
import axios from "@/api";
import mixin from "../mixin";
export const useLibraryMemberStore = defineStore("libraryMember", {
  state: () => ({
    activeRequest: 0,
    libraryMember: JSON.parse(localStorage.getItem("libraryMember") || null),
    activeLibraryMember: JSON.parse(localStorage.getItem("activeLibraryMember") || null),
    myLibraryMembership: JSON.parse(localStorage.getItem("myLibraryMembership") || null),
    libraryMembersResponse: null,
    libraryStatus: null
  }),
  getters: {},
  actions: {
    setLibraryMembersResponse(libraryMembersResponse) {
      const state = this;
      state.libraryMembersResponse = libraryMembersResponse;
    },
    setMyLibraryMembership(myLibraryMembership) {
      const state = this;
      state.myLibraryMembership = myLibraryMembership;
    },
    fetchLibraryMember(memberId) {
      const appStores = useStores();
      var url = mixin.methods.getApiUrl("/api/libraries/" + memberId);
      var headers = mixin.methods.getHeaderWithAuthorizationBearerToken();
      return new Promise((resolve, reject) => {
        axios.get(url, headers).then(response => {
          const libraryMember = response.data.data.attributes;
          appStores.libraryBook.setLibraryBook(libraryMember);
          resolve(response);
        }).catch(err => {
          console.log("err:", err);
          reject(err);
        });
      });
    },
    async fetchLibraryMembers({ library_id, term, page, signal }) {
      const url = mixin.methods.getApiUrl("/api/libraries/" + library_id + "/members", term, page);
      const response = await axios.get(url, { ...mixin.methods.getHeaderWithAuthorizationBearerToken(), signal });
      if (!signal?.aborted) this.setLibraryMembersResponse(response.data);
      return response;
    },
    async fetchMyLibraryMembership(library_id) {
      const version = ++this.activeRequest;
      const auth = useStores().auth;
      const token = auth.access_token;
      this.myLibraryMembership = null;
      const url = mixin.methods.getApiUrl("/api/libraries/" + library_id + "/members/my-membership");
      const response = await axios.get(url, mixin.methods.getHeaderWithAuthorizationBearerToken());
      if (this.activeRequest === version && auth.access_token === token) this.myLibraryMembership = response.data.data.attributes;
      return response;
    }
  }
});
export default useLibraryMemberStore;
