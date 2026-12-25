import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { flushPromises, mount } from '@vue/test-utils';
import { useAuthStore } from '@/store/auth';
import { useUserStore } from '@/store/user';
import { useLibraryDirectoryStore } from '@/store/library-directory';
import LibrariesHub from '@/components/social/LibrariesHub.vue';
import api from '@/api';
import { getReaderPage } from '@/readerSeo';

vi.mock('@/readerSeo', () => ({ getReaderPage: vi.fn() }));
const page = (ids, current = 1, last = 1) => ({ data: ids.map(id => ({ attributes: { id, name: 'Library ' + id, total_books: 5 } })), meta: { current_page: current, last_page: last } });
const route = scope => ({ fullPath: '/libraries?tab=' + scope });
let auth, user, store, wrappers;
beforeEach(() => {
    localStorage.clear(); setActivePinia(createPinia());
    auth = useAuthStore(); user = useUserStore(); store = useLibraryDirectoryStore(); wrappers = [];
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.stubGlobal('requestAnimationFrame', callback => { callback(); return 0; });
    vi.spyOn(api, 'get').mockResolvedValue({ data: page(['mine']) });
    getReaderPage.mockResolvedValue({ status: 200, bootstrap: { directory: page(['public']) } });
});
afterEach(() => { wrappers.forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); vi.unstubAllGlobals(); });
const signIn = () => { auth.setToken('test-only'); user.setActiveUser({ id: 'reader' }); };
async function hub(path = '/libraries', locale = 'en') {
    const router = createRouter({ history: createMemoryHistory(), routes: [
        { path: '/libraries', name: 'libraries', component: LibrariesHub },
        { path: '/libraries/create', name: 'library-create', component: { template: '<div />' } },
        { path: '/libraries/:id', component: { template: '<div />' } }
    ] });
    await router.push(path); await router.isReady();
    const wrapper = mount(LibrariesHub, { global: { plugins: [router], mocks: {
        $stores: { auth, user, libraryDirectory: store }, $t: key => key, $n: value => value, $i18n: { locale }
    }, stubs: { LibraryLogo: true } } });
    wrappers.push(wrapper); await flushPromises();
    return { wrapper, router };
}

describe('Libraries hub state and privacy', () => {
    it('keeps each query/page/scroll independent and reuses a cached page', async () => {
        signIn(); store.panes.my.term = 'Mine'; store.panes.my.scroll = 400;
        await store.load('my', route('my'));
        store.panes.all.term = 'Public'; store.panes.all.page = 2;
        await store.load('all', route('all')); await store.load('my', route('my'));
        expect(api.get).toHaveBeenCalledTimes(1);
        expect(store.panes.my).toMatchObject({ term: 'Mine', page: 1, scroll: 400 });
        expect(store.panes.all).toMatchObject({ term: 'Public', page: 2 });
    });
    it('purges private rows on logout/account change and ignores a late response', async () => {
        signIn(); let resolve;
        api.get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const pending = store.load('my', route('my'));
        const signal = api.get.mock.calls[0][1].signal;
        auth.applyLogout();
        expect(signal.aborted).toBe(true);
        resolve({ data: page(['private']) }); await pending;
        expect(store.panes.my.response).toBeNull();
        signIn(); await store.load('my', route('my'));
        user.setActiveUser({ id: 'other-reader' });
        expect(store.panes.my.response).toBeNull();
        expect(store.panes.all.response).toBeNull();
        expect(localStorage.getItem('library-directory')).toBeNull();
    });
    it('deduplicates rows and rejects superseded results/errors while retry stays available', async () => {
        signIn(); let resolve;
        api.get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const old = store.load('my', route('my'));
        store.panes.my.term = 'new';
        api.get.mockResolvedValueOnce({ data: page(['new', 'new']) });
        await store.load('my', route('my'));
        resolve({ data: page(['old']) }); await old;
        expect(store.panes.my.response.data).toHaveLength(1);
        expect(store.panes.my.response.data[0].attributes.id).toBe('new');
        api.get.mockRejectedValueOnce(new Error('offline')); await store.load('my', route('my'), true);
        expect(store.panes.my.error).toBe(true);
        await store.load('my', route('my'), true);
        expect(store.panes.my.error).toBe(false);
    });
});

describe('Libraries hub navigation', () => {
    it('defaults visitors to All, asks login for My, and keeps All available', async () => {
        const { wrapper, router } = await hub();
        expect(wrapper.get('[data-library-tab=all]').attributes('aria-selected')).toBe('true');
        expect(wrapper.text()).toContain('Library public');
        await wrapper.get('[data-library-tab=my]').trigger('click'); await flushPromises();
        expect(router.currentRoute.value.query.tab).toBe('my');
        expect(wrapper.emitted('authenticate')).toEqual([['login', 'my']]);
        expect(wrapper.text()).toContain('Sign in');
        expect(api.get).not.toHaveBeenCalled();
        await wrapper.get('[data-library-tab=all]').trigger('click'); await flushPromises();
        expect(wrapper.text()).toContain('Library public');
    });
    it('defaults signed-in readers to My and preserves legacy public search links', async () => {
        signIn(); const { wrapper, router } = await hub();
        expect(router.currentRoute.value.query.tab).toBe('my');
        expect(wrapper.text()).toContain('Library mine');
        expect(api.get.mock.calls[0][0]).toContain('/api/users/reader/libraries');
        await router.push('/libraries?term=old&page=2'); await flushPromises();
        expect(wrapper.get('[data-library-tab=all]').attributes('aria-selected')).toBe('true');
        expect(store.panes.all).toMatchObject({ term: 'old', page: 2 });
    });
    it('restores tab queries/pages, keeps filters in links, and permits same-URL search after cancellation', async () => {
        signIn(); const { wrapper, router } = await hub('/libraries?tab=my&term=mine&page=2#list');
        store.panes.all.term = 'public'; store.panes.all.page = 3;
        await wrapper.get('[data-library-tab=all]').trigger('click'); await flushPromises();
        expect(router.currentRoute.value.query).toEqual({ tab: 'all', term: 'public', page: '3' });
        await wrapper.get('[data-library-tab=my]').trigger('click'); await flushPromises();
        expect(router.currentRoute.value.query).toEqual({ tab: 'my', term: 'mine', page: '2' });
        expect(router.currentRoute.value.hash).toBe('#list');
        await router.push('/libraries?tab=my&term=mine'); await flushPromises();
        const before = api.get.mock.calls.length;
        store.invalidate('my'); store.panes.my.response = null;
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(api.get.mock.calls.length).toBe(before + 1);
    });
    it('debounces search, waits for IME composition, and resets pagination', async () => {
        signIn(); const { wrapper, router } = await hub('/libraries?tab=my&page=2');
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const input = wrapper.get('input[type=search]');
        await input.trigger('compositionstart'); await input.setValue('পাঠাগার');
        vi.advanceTimersByTime(400); await flushPromises();
        expect(router.currentRoute.value.query.page).toBe('2');
        await input.trigger('compositionend'); vi.advanceTimersByTime(300); await flushPromises();
        expect(router.currentRoute.value.query).toEqual({ tab: 'my', term: 'পাঠাগার' });
        expect(api.get.mock.lastCall[1].params).toEqual({ term: 'পাঠাগার', page: 1 });
    });
    it('shows Bengali tabs and genuine empty-My actions, with retry for errors', async () => {
        signIn(); api.get.mockResolvedValueOnce({ data: page([]) });
        const { wrapper } = await hub('/libraries?tab=my', 'bn');
        expect(wrapper.text()).toContain('আমার পাঠাগার'); expect(wrapper.text()).toContain('সব পাঠাগার');
        expect(wrapper.find('a[href="/libraries/create"]').exists()).toBe(true);
        api.get.mockRejectedValueOnce(new Error('offline')); await wrapper.vm.reload(); await flushPromises();
        expect(wrapper.find('[role=alert]').exists()).toBe(true);
        await wrapper.get('[role=alert] button').trigger('click'); await flushPromises();
        expect(wrapper.text()).toContain('Library mine');
    });
    it('retains old My Libraries query and fragment in the redirect', async () => {
        const router = (await import('@/router')).default;
        const legacy = router.options.routes.find(route => route.name === 'my-libraries');
        expect(legacy.redirect({ query: { term: 'বই', page: '2' }, hash: '#list' })).toEqual({ path: '/libraries', query: { term: 'বই', page: '2', tab: 'my' }, hash: '#list' });
    });
});
