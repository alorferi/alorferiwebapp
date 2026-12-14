<template>
    <div class="flex flex-col mt-2">
        <router-link
            class="ui-list-item hover:bg-light focus:bg-light"
            :to="{ path: profilePath($stores.library.library, true), query: { tab: 'books' } }"
            >Books</router-link
        >

        <router-link
            class="ui-list-item hover:bg-light focus:bg-light"
            :to="{ path: profilePath($stores.library.library, true), query: { tab: 'members' } }"
            >Members</router-link
        >

        <router-link
            class="ui-list-item hover:bg-light focus:bg-light"
            :to="{ path: profilePath($stores.library.library, true), query: { tab: 'about' } }"
            >About</router-link
        >
    </div>
</template>

<script>
// @ is an alias to /src

export default {
  name: "HomeLeftMenu",
  components: {}
};
</script>
