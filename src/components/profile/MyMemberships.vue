<template>
    <section class="reader-memberships"><h2>{{ copy.memberships }}</h2><p>{{ copy.membershipHint }}</p>
        <p v-if="loading" role="status">…</p><p v-if="error" role="alert">{{ copy.error }} <button type="button" class="profile-action" @click="load(false)">{{ copy.retry }}</button></p>
        <p v-else-if="!loading && !rows.length">{{ copy.noMemberships }}</p>
        <article v-for="member in rows" :key="member.id" class="reader-membership-card"><h3>{{ member.library.name }}</h3><p>{{ copy.memberCode }}: {{ member.member_code }} · {{ copy[member.status] }}</p><router-link class="profile-action" :to="memberPath(member)">{{ copy.memberProfile }}</router-link></article>
        <button v-if="page < lastPage" class="profile-action" type="button" :disabled="loading" @click="load(true)">{{ copy.more }}</button>
    </section>
</template>
<script>
import { readingText, profileHeaders } from './readingText';
import { memberProfilePath } from '@/profileLinks';
import '@/styles/reader-profiles.css';
export default {
    props: { userId: [String, Number] }, data: () => ({ rows: [], loading: false, error: false, page: 0, lastPage: 1 }),
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; } }, mounted() { this.load(false); }, beforeUnmount() { this.cancel?.abort(); },
    methods: { memberPath: memberProfilePath, async load(more) {
        this.cancel?.abort(); const cancel = new AbortController(); this.cancel = cancel;
        this.loading = true; this.error = false;
        try { const response = await this.$axios.get(this.$apiServerBaseUrl + '/api/users/' + encodeURIComponent(this.userId) + '/memberships', { signal: cancel.signal, headers: profileHeaders(this), params: { page: more ? this.page + 1 : 1 } });
            if (cancel.signal.aborted) return;
            this.rows = more ? [...this.rows, ...response.data.data] : response.data.data; this.page = response.data.current_page; this.lastPage = response.data.last_page;
        } catch { if (!cancel.signal.aborted) this.error = true; } finally { if (!cancel.signal.aborted) this.loading = false; }
    } }
};
</script>
