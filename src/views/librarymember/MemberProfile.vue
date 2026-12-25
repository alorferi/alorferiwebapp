<template>
    <main class="member-profile" :aria-busy="loading">
        <p v-if="loading && !member" role="status">…</p>
        <div v-if="denied" class="ui-empty-state" role="alert">{{ copy.denied }}</div>
        <div v-else-if="error" role="alert">{{ copy.error }} <button class="profile-action" type="button" @click="member ? loadActivity(false) : load()">{{ copy.retry }}</button></div>
        <template v-if="member">
            <header class="member-profile-header"><p class="member-profile-kind">{{ copy.memberProfile }}</p><router-link :to="profilePath(member.library, true)">{{ member.library.name }}</router-link><h1>{{ member.name }}</h1><p>{{ copy.memberCode }}: {{ member.member_code }} · {{ copy[member.status] }}</p><p>{{ copy.membershipHint }}</p>
                <dl><div v-if="member.member_from"><dt>{{ copy.from }}</dt><dd>{{ date(member.member_from) }}</dd></div><div v-if="member.member_to"><dt>{{ copy.until }}</dt><dd>{{ date(member.member_to) }}</dd></div><div v-if="member.member_type"><dt>{{ copy.details }}</dt><dd>{{ member.member_type }}</dd></div></dl>
                <router-link v-if="member.reader" class="profile-action" :to="profilePath(member.reader)">{{ copy.readerProfile }}</router-link><p v-else>{{ copy.unlinked }}</p>
            </header>
            <nav class="reader-filters" :aria-label="copy.memberProfile"><button v-for="tab in tabs" :key="tab" class="profile-action" type="button" :aria-pressed="section === tab" @click="select(tab)">{{ copy[tab] }}</button></nav>
            <button v-if="section === 'fees' && member.can_manage_fees" type="button" class="profile-action" @click="selectedFee = {}">{{ copy.addFee }}</button>
            <p v-if="section === 'returned'">{{ copy.notReading }}</p>
            <p v-if="!loading && !rows.length && !error">{{ copy.noRows }}</p>
            <div class="reader-book-grid"><article v-for="row in rows" :key="row.id" class="reader-book-card">
                <template v-if="row.book"><img v-if="row.book.cover_url" :src="row.book.cover_url" alt="" loading="lazy" @error="$event.target.hidden = true" /><div><h2>{{ row.book.title }}</h2><p>{{ row.book.authors.join(', ') }}</p><p>{{ row.book_code }}</p><p v-if="row.issued_at">{{ copy.issued }}: {{ date(row.issued_at) }}</p><p v-if="row.due_at">{{ copy.due }}: {{ date(row.due_at) }}</p><p v-if="row.returned_at">{{ copy.returnedOn }}: {{ date(row.returned_at) }}</p><button v-if="member.can_add_to_reader" type="button" class="profile-action" @click="selected = { book: row.book, status: section === 'returned' ? 'read' : 'reading' }">{{ copy.addRead }}</button></div></template>
                <div v-else-if="section === 'fees'"><h2>{{ row.label }}</h2><p>{{ row.amount }} {{ row.currency }} · {{ copy[row.paid ? 'paid' : 'unpaid'] }}</p><p v-if="row.due_date">{{ copy.dueDate }}: {{ date(row.due_date) }}</p><p v-if="row.receipt_reference">{{ copy.receipt }}: {{ row.receipt_reference }}</p><button v-if="member.can_manage_fees" type="button" class="profile-action" @click="selectedFee = row">{{ copy.edit }}</button></div>
                <p v-else-if="section === 'attendance'">{{ date(row.dated_at) }} · {{ row.attendance_type }}</p>
                <p v-else>{{ date(row.processed_at) }} · {{ row.amount }} · {{ copy[row.paid ? 'paid' : 'unpaid'] }}</p>
            </article></div>
            <button v-if="page < lastPage" class="profile-action" type="button" :disabled="loading" @click="loadActivity(true)">{{ copy.more }}</button>
            <MemberFeeEditor v-if="selectedFee" :fee="selectedFee" :endpoint="endpoint.replace(/\/profile$/, '/fees')" @saved="loadActivity(false)" @close="selectedFee = null" />
            <ReaderBookEditor v-if="selected" :entry="selected" :user-id="member.reader.id" @close="selected = null" />
        </template>
    </main>
</template>
<script>
import { profilePath } from '@/profileLinks';
import { readingText, profileHeaders } from '@/components/profile/readingText';
import MemberFeeEditor from '@/components/profile/MemberFeeEditor.vue';
import ReaderBookEditor from '@/components/profile/ReaderBookEditor.vue';
import '@/styles/reader-profiles.css';
export default {
    components: { ReaderBookEditor, MemberFeeEditor }, data: () => ({ member: null, rows: [], loading: true, error: false, denied: false, section: 'loans', tabs: ['loans', 'returned', 'requests', 'attendance', 'fees', 'fines'], page: 0, lastPage: 1, selected: null, selectedFee: null, version: 0 }),
    computed: { copy() { return readingText[this.$i18n.locale] || readingText.en; }, endpoint() { return this.$apiServerBaseUrl + '/api/libraries/' + encodeURIComponent(this.$route.params.library_id) + '/members/' + encodeURIComponent(this.$route.params.member_id) + '/profile'; } },
    mounted() { if (this.tabs.includes(this.$route.query?.section)) this.section = this.$route.query.section; this.load(); }, beforeUnmount() { ++this.version; this.cancel?.abort(); },
    methods: { profilePath, date(value) { return new Intl.DateTimeFormat(this.$i18n.locale, { dateStyle: 'medium' }).format(new Date(value.length === 10 ? value + 'T00:00:00' : value)); },
        async load() { this.loading = true; this.error = this.denied = false; this.cancel = new AbortController();
            try { const response = await this.$axios.get(this.endpoint, { headers: profileHeaders(this), signal: this.cancel.signal }); if (this.cancel.signal.aborted) return; this.member = response.data.data; await this.loadActivity(false); }
            catch (error) { if (!this.cancel.signal.aborted) { this.denied = [403, 404].includes(error.response?.status); this.error = !this.denied; this.loading = false; } }
        },
        select(tab) { if (tab !== this.section) { this.section = tab; if (this.$router && this.$route.path) this.$router.replace({ path: this.$route.path, query: { ...this.$route.query, section: tab }, hash: this.$route.hash }); this.loadActivity(false); } },
        async loadActivity(more) { this.cancel?.abort(); this.cancel = new AbortController(); const version = ++this.version; this.loading = true; this.error = false; if (!more) this.rows = [];
            try { const response = await this.$axios.get(this.endpoint + '/activity', { headers: profileHeaders(this), signal: this.cancel.signal, params: { section: this.section, page: more ? this.page + 1 : 1 } }); if (version !== this.version) return; this.rows = more ? [...this.rows, ...response.data.data] : response.data.data; this.page = response.data.current_page; this.lastPage = response.data.last_page; }
            catch (error) { if (version === this.version && !this.cancel.signal.aborted) { this.denied = [403, 404].includes(error.response?.status); this.error = !this.denied; if (this.denied) this.member = null; } } finally { if (version === this.version) this.loading = false; }
        }
    }
};
</script>
