import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import RecentLibraryBooks from '@/views/library/RecentLibraryBooks.vue';
import PostFeed from '@/views/post/PostFeed.vue';
import api from '@/api';
import { useStores } from '@/store';

const wrappers = [];
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const global = {
    stubs: { RouterLink: { name: 'RouterLink', props: ['to'], template: '<a><slot /></a>' } },
    mocks: { $t: key => key, $i18n: { locale: 'en' }, $route: { path: '/library', query: { source: 'qr' }, hash: '#home' }, getApiUrl: path => path }
};
function screen(library = { id: 'library' }) {
    const wrapper = mount(RecentLibraryBooks, { props: { library }, global });
    wrappers.push(wrapper); return wrapper;
}
describe('recent library books below posts', () => {
    it('uses only the first three allowed book cards and keeps the Books destination in the current library', async () => {
        const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [{ type: 'post', title: 'Post' }, ...[1, 2, 3, 4].map(n => ({ type: 'book', title: 'Book ' + n, authors: ['Author'], at: '2026-12-24T10:00:00Z' }))] } });
        const wrapper = screen(); await flushPromises();
        expect(wrapper.findAll('h3').map(n => n.text())).toEqual(['Book 1', 'Book 2', 'Book 3']);
        expect(get).toHaveBeenCalledWith('/api/public/libraries/library/activities', expect.objectContaining({ headers: { Authorization: null } }));
        expect(wrapper.findComponent({ name: 'RouterLink' }).props('to')).toEqual({ path: '/library', query: { source: 'qr', tab: 'books' }, hash: '#home' });
    });
    it('offers retry and handles an empty public book section', async () => {
        vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ data: { data: [] } });
        const wrapper = screen(); await flushPromises();
        expect(wrapper.find('[role=alert]').exists()).toBe(true);
        await wrapper.get('button').trigger('click'); await flushPromises();
        expect(wrapper.text()).toContain('publicLibrary.noBooks');
        expect(wrapper.find('[role=alert]').exists()).toBe(false);
    });
    it('discards stale cards when the route or library visibility changes', async () => {
        let finish;
        const get = vi.spyOn(api, 'get').mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
            .mockResolvedValue({ data: { data: [{ type: 'book', title: 'Current book' }] } });
        const wrapper = screen();
        await wrapper.setProps({ library: { id: 'current' } }); await flushPromises();
        finish({ data: { data: [{ type: 'book', title: 'Stale book' }] } }); await flushPromises();
        expect(wrapper.text()).toContain('Current book');
        expect(wrapper.text()).not.toContain('Stale book');
        await wrapper.setProps({ library: { id: 'current', made_private_at: 'now' } });
        expect(wrapper.findAll('h3')).toHaveLength(0);
        expect(get).toHaveBeenCalledTimes(2);
    });
    it('keeps Home pagination manual so recent books remain reachable', async () => {
        const stores = useStores(); stores.auth.setToken('fixture');
        const get = vi.spyOn(api, 'get').mockResolvedValueOnce({ data: { data: [1, 2, 3].map(id => ({ attributes: { id } })), links: { next: '?page=2&preview=1' }, meta: { total: 4 } } })
            .mockResolvedValue({ data: { data: [{ attributes: { id: 4 } }], links: { next: null }, meta: { total: 4 } } });
        const observer = vi.fn(); vi.stubGlobal('IntersectionObserver', observer);
        const wrapper = mount(PostFeed, { props: { source: '/api/libraries/library/activity-posts', preview: true, autoLoad: false }, global: { stubs: { PostListItem: true, Loading: true }, mocks: { $stores: stores, $t: key => key } } });
        wrappers.push(wrapper); await flushPromises();
        expect(new URL(get.mock.calls[0][0]).searchParams.get('preview')).toBe('1');
        expect(observer).not.toHaveBeenCalled();
        expect(get).toHaveBeenCalledTimes(1);
        await wrapper.get('.post-feed-pagination button').trigger('click'); await flushPromises();
        expect(stores.post.postsResponse.data).toHaveLength(4);
        expect(get).toHaveBeenCalledTimes(2);
    });
});
