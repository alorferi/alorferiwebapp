import { defineStore } from 'pinia';
import { computed, reactive, watch } from 'vue';
import { useAuthStore } from './auth';
import { useUserStore } from './user';
import api from '@/api';
import { apiBaseUrl } from '@/config/runtime';
import { getReaderPage } from '@/readerSeo';
const fresh = () => ({ term: '', page: 1, response: null, loaded: '', loading: false, error: false, scroll: 0, version: 0 });
export const useLibraryDirectoryStore = defineStore('library-directory', () => {
    const auth = useAuthStore(), user = useUserStore();
    const identity = computed(() => auth.access_token ? auth.access_token + ':' + (user.activeUser?.id || '') : 'guest');
    const panes = reactive({ my: fresh(), all: fresh() });
    const calls = new Map();
    function invalidate(scope) { calls.get(scope)?.abort(); panes[scope].version++; panes[scope].loading = false; }
    function reset() { for (const scope of ['my', 'all']) { invalidate(scope); Object.assign(panes[scope], fresh(), { version: panes[scope].version }); } }
    watch(identity, reset, { flush: 'sync' });
    async function load(scope, route, force = false) {
        const pane = panes[scope], term = pane.term.trim(), page = pane.page;
        if (scope === 'my' && (!auth.isLoggedIn || !user.activeUser?.id)) return;
        const key = JSON.stringify([term, page]);
        if (!force && pane.response && pane.loaded === key) return;
        invalidate(scope);
        const cancel = new AbortController(); calls.set(scope, cancel);
        const version = pane.version, session = identity.value;
        pane.loading = true; pane.error = false;
        try {
            let response;
            if (scope === 'my') {
                response = (await api.get(apiBaseUrl + '/api/users/' + encodeURIComponent(user.activeUser.id) + '/libraries', {
                    signal: cancel.signal, headers: { Authorization: 'Bearer ' + auth.access_token }, params: { term, page }
                })).data;
            } else {
                const result = await getReaderPage({ fullPath: route.fullPath });
                if (result.status !== 200 || !result.bootstrap?.directory) throw new Error('Directory unavailable');
                response = result.bootstrap.directory;
            }
            if (version !== pane.version || cancel.signal.aborted || session !== identity.value) return;
            if (!Array.isArray(response.data) || !response.meta) throw new Error('Invalid library page');
            const seen = new Set();
            pane.response = { ...response, data: response.data.filter(row => { const id = String(row.attributes.id); if (seen.has(id)) return false; seen.add(id); return true; }) };
            pane.loaded = key;
        } catch {
            if (version === pane.version && !cancel.signal.aborted && session === identity.value) pane.error = true;
        } finally { if (version === pane.version && session === identity.value) pane.loading = false; }
    }
    return { panes, identity, invalidate, reset, $reset: reset, load };
});
