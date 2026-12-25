import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ReaderBookshelf from '@/components/profile/ReaderBookshelf.vue';
import ReaderBookEditor from '@/components/profile/ReaderBookEditor.vue';
import MyMemberships from '@/components/profile/MyMemberships.vue';
import MemberFeeEditor from '@/components/profile/MemberFeeEditor.vue';
import MemberProfile from '@/views/librarymember/MemberProfile.vue';
import { memberProfilePath } from '@/profileLinks';
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.restoreAllMocks(); });
const book = { id: 'book-a', title: 'Reading book', cover_url: null, authors: ['Author'] };
const entry = { id: 'entry-a', book, status: 'read', review: 'A reading response', is_public: false };
const paged = rows => ({ data: { data: rows, current_page: 1, last_page: 1 } });
const member = { id: 'member-a', library_id: 'library-a', name: 'Member', member_code: '001', status: 'active', reader: { id: 'reader-a', public_username: 'reader' }, library: { id: 'library-a', name: 'Local library' }, can_add_to_reader: true };
function screen(component, props = {}, extra = {}) {
    const api = { get: vi.fn().mockResolvedValue(paged([])), put: vi.fn().mockResolvedValue({ data: { data: entry } }), delete: vi.fn().mockResolvedValue({}) };
    const wrapper = mount(component, { props, global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, UiModal: { template: '<div><slot /></div>' } }, mocks: { $i18n: { locale: 'en' }, $stores: { auth: { access_token: 'fixture' } }, $apiServerBaseUrl: 'https://api.example.test', $axios: api, $route: { params: { library_id: 'library-a', member_id: 'member-a' } }, ...extra } } });
    wrappers.push(wrapper); return { wrapper, api };
}
describe('reader and library member separation', () => {
    it('uses public curated shelves for guests without requesting memberships or loan history', async () => {
        const { wrapper, api } = screen(ReaderBookshelf, { userId: 'reader-a', guest: true }); await flushPromises();
        expect(api.get).toHaveBeenCalledWith('https://api.example.test/api/public/users/reader-a/bookshelf', expect.anything());
        expect(wrapper.find('#shelf-search').exists()).toBe(false);
        expect(api.get.mock.calls.some(([url]) => /memberships|book-issues|book-collects/.test(url))).toBe(false);
    });
    it('keeps older shelf responses from replacing a newer filter result', async () => {
        const { wrapper, api } = screen(ReaderBookshelf, { userId: 'reader-a' }); await flushPromises();
        let oldReply; api.get.mockImplementationOnce(() => new Promise(resolve => { oldReply = resolve; }));
        wrapper.vm.changeStatus('reading');
        api.get.mockResolvedValueOnce(paged([entry])); wrapper.vm.changeStatus('read'); await flushPromises();
        expect(wrapper.text()).toContain('A reading response');
        oldReply(paged([])); await flushPromises(); expect(wrapper.text()).toContain('A reading response');
    });
    it('requires an explicit publish choice and preserves a preexisting review when adding from library returns', async () => {
        const api = { get: vi.fn().mockResolvedValue({ data: { data: entry } }), put: vi.fn().mockResolvedValue({ data: { data: entry } }) };
        const { wrapper } = screen(ReaderBookEditor, { entry: { book, status: 'read' }, userId: 'reader-a' }, { $axios: api });
        await flushPromises(); expect(wrapper.get('textarea').element.value).toBe(entry.review);
        expect(wrapper.get('input[type=checkbox]').element.checked).toBe(false);
        await wrapper.get('form').trigger('submit');
        expect(api.put.mock.calls[0][1]).toEqual({ status: 'read', review: entry.review, is_public: false });
        expect(api.put.mock.calls[0][0]).toContain('/users/reader-a/bookshelf/book-a');
    });
    it('links each membership to its library-scoped profile', async () => {
        const api = { get: vi.fn().mockResolvedValue(paged([member, { ...member, id: 'member-b', library_id: 'library-b' }])) };
        const { wrapper } = screen(MyMemberships, { userId: 'reader-a' }, { $axios: api }); await flushPromises();
        expect(wrapper.findAll('.reader-membership-card')).toHaveLength(2);
        expect(memberProfilePath(member)).toBe('/libraries/library-a/members/member-a');
        expect(api.get.mock.calls[0][0]).toContain('/users/reader-a/memberships');
    });
    it('shows returned loan records separately and only opens a shelf editor after the member chooses Add', async () => {
        const api = { get: vi.fn().mockImplementation(url => Promise.resolve(url.endsWith('/profile') ? { data: { data: member } } : paged([{ id: 'loan', book, returned_at: '2026-12-25T00:00:00Z' }]))), put: vi.fn() };
        const { wrapper } = screen(MemberProfile, {}, { $axios: api }); await flushPromises();
        wrapper.vm.select('returned'); await flushPromises();
        expect(wrapper.text()).toContain('Returned on'); expect(wrapper.text()).toContain('does not mark it as read');
        expect(wrapper.vm.selected).toBeNull(); expect(api.put).not.toHaveBeenCalled();
        const add = wrapper.findAll('button').find(b => b.text() === 'Add to my reading shelves'); await add.trigger('click');
        expect(wrapper.vm.selected.book.id).toBe(book.id); expect(api.put).not.toHaveBeenCalled();
    });
    it('renders a private state without profile identity after a member permission failure', async () => {
        const api = { get: vi.fn().mockRejectedValue({ response: { status: 403 } }) };
        const { wrapper } = screen(MemberProfile, {}, { $axios: api }); await flushPromises();
        expect(wrapper.find('h1').exists()).toBe(false); expect(wrapper.text()).toContain('private or unavailable');
    });
    it('keeps a fee request key stable across retries and preserves failed input', async () => {
        const api = { post: vi.fn().mockRejectedValueOnce({ response: { data: { errors: { amount: ['Check amount'] } } } }).mockResolvedValueOnce({}) };
        const { wrapper } = screen(MemberFeeEditor, { fee: {}, endpoint: 'https://api.example.test/api/libraries/library-a/members/member-a/fees' }, { $axios: api });
        wrapper.vm.fields.label = 'Membership'; wrapper.vm.fields.amount = '100.00';
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.text()).toContain('Check amount'); expect(wrapper.vm.fields.amount).toBe('100.00');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(api.post.mock.calls[0][1].request_id).toBe(api.post.mock.calls[1][1].request_id);
        expect(api.post.mock.calls[0][1].paid).toBe(false);
    });
});
