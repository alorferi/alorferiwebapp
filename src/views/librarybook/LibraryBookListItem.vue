<template>
    <article class="directory-row">
        <img v-if="cover && !failed" :src="cover" class="directory-image" alt="" loading="lazy" @error="failed = true" />
        <span v-else class="directory-image" aria-hidden="true"><i class="fas fa-book" /></span>
        <div>
            <h3>{{ item.book.title }}</h3>
            <p v-if="authors">{{ authors }}</p>
            <small>{{ $t("profilePage.code") }} {{ item.book_code }}
                <template v-if="item.shelf_number != null"> · {{ $t("profilePage.shelf") }} {{ item.shelf_number }}</template>
                <template v-if="item.box_number != null"> · {{ $t("profilePage.box") }} {{ item.box_number }}</template>
            </small>
        </div>
    </article>
</template>
<script>
export default {
    name: "LibraryBookListItem",
    props: { item: Object },
    data: () => ({ failed: false }),
    computed: {
        authors() { return this.item.book.authors?.map(author => author.name).join(", "); },
        cover() {
            const url = this.item.book.cover_url;
            return url && (url.startsWith("http") ? url : this.getApiUrl(url));
        }
    }
};
</script>
