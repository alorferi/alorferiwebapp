import { afterEach, describe, expect, it } from 'vitest';
import { shallowMount, RouterLinkStub } from '@vue/test-utils';
import PostListItem from '@/views/post/PostListItem.vue';

const wrappers = [];
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()));
const wall = { id: 'wall', name: '10 Books Library' };
const author = { id: 'author', first_name: 'Md Babul', surname: 'Mirdha' };
function header(overrides = {}) {
    const wrapper = shallowMount(PostListItem, {
        props: { post: { id: 'post', user: author, body: '', created_at: '2026-12-24T00:00:00Z', postable_type: 'App\\Models\\Library', postable: wall, location_library: wall, ...overrides } },
        global: {
            stubs: { RouterLink: RouterLinkStub, UiDropdown: true },
            mocks: { $t: key => key, $stores: { user: { activeUser: author } }, momentFromNow: () => '2 hours ago', profilePath: (record, library) => (library ? '/libraries/' : '/users/') + record.id, extractUrl: () => '', extractYouTubeVideoId: () => null }
        }
    });
    wrappers.push(wrapper);
    return wrapper;
}
describe('post author and location header', () => {
    it('keeps clickable author and wall in the first row, with time and location in the second', () => {
        const wrapper = header();
        expect(wrapper.get('.social-post-wall-separator').text()).toBe('·');
        const links = wrapper.get('.social-post-identity').findAllComponents(RouterLinkStub);
        expect(links.map(link => link.text())).toEqual(['Md Babul Mirdha', '10 Books Library']);
        expect(links.map(link => link.props('to'))).toEqual(['/users/author', '/libraries/wall']);
        const meta = wrapper.get('.social-post-meta');
        expect(meta.get('time').text()).toBe('2 hours ago');
        expect(meta.get('time').attributes('datetime')).toBe('2026-12-24T00:00:00Z');
        expect(meta.get('.social-post-location .fa-location-dot').exists()).toBe(true);
        expect(meta.getComponent(RouterLinkStub).props('to')).toBe('/libraries/wall');
        expect(wrapper.get('.social-post-header').findComponent({ name: 'UserPhoto' }).props('user')).toEqual(author);
    });
    it('does not turn a personal location tag into a library wall identity', () => {
        const wrapper = header({ postable_type: 'App\\Models\\User' });
        expect(wrapper.get('.social-post-identity').text()).toBe('Md Babul Mirdha');
        expect(wrapper.find('.social-post-wall-separator').exists()).toBe(false);
        expect(wrapper.get('.social-post-location').text()).toContain(wall.name);
    });
    it('omits the location separator and icon when no place was tagged', () => {
        const wrapper = header({ location_library: null });
        expect(wrapper.get('.social-post-meta').text()).toBe('2 hours ago');
        expect(wrapper.find('.social-post-location').exists()).toBe(false);
    });
});
