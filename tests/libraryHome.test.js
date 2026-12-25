import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, shallowMount } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import ProfileLayout from '@/components/profile/ProfileLayout.vue';
import LibraryTimeline from '@/views/library/LibraryTimeline.vue';
import LibraryPager from '@/views/library/LibraryPager.vue';
import ShowLibraryPosts from '@/views/library/ShowLibraryPosts.vue';
import { postMatchesSource } from '@/store/post';
import { useStores } from '@/store';
import en from '@/locales/en.json';
import bn from '@/locales/bn.json';

const wrappers = [];
const record = { id: 'library-a', name: 'Our library', total_books: 3, total_members: 2 };
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.restoreAllMocks(); });
const translate = (locale, key) => key.split('.').reduce((value, part) => value?.[part], locale === 'bn' ? bn : en) || key;
function screen({ guest = false, locale = 'en', tab, library = true } = {}) {
    const route = reactive({ path: '/our-library', query: { ...(tab ? { tab } : {}), source: 'qr' }, hash: '#profile' });
    const replace = vi.fn(async target => { route.query = target.query; });
    const wrapper = mount(ProfileLayout, {
        props: { library, guest, record },
        slots: { composer: '<div data-composer />', home: '<div data-feed="home" />', posts: '<div data-feed="wall" />', tagged: '<div data-feed="tagged" />', summary: 'Library introduction' },
        global: {
            stubs: { ProfileCover: true, ProfileActions: true, LibraryOverview: { template: '<div data-public-preview />' } },
            mocks: {
                $t: key => translate(locale, key), $i18n: { locale }, $route: route, $router: { replace },
                $stores: { pageTitle: { setPageTitle: vi.fn() }, follower: { followersResponse: {} }, userFollowing: { userFollowingsResponse: {} } }
            }
        }
    });
    // jsdom has no scrolling implementation.
    wrapper.vm.reveal = vi.fn();
    wrappers.push(wrapper);
    return { wrapper, replace, route };
}

describe('shared library Home', () => {
    it.each(['bn', 'en'])('defaults to Home with matching navigation labels (%s)', async locale => {
        const { wrapper } = screen({ locale });
        await flushPromises();
        expect(wrapper.get('[data-tab="home"]').attributes('aria-current')).toBe('page');
        expect(wrapper.get('[data-tab="home"]').text()).toBe(translate(locale, 'libraryHome.home'));
        expect(wrapper.get('[data-tab="posts"]').text()).toBe(translate(locale, 'libraryHome.posts'));
        expect(wrapper.find('[data-feed="home"]').exists()).toBe(true);
        expect(wrapper.find('[data-feed="wall"]').exists()).toBe(false);
        expect(wrapper.text()).toContain('Library introduction');
        expect(wrapper.get('.profile-posts').get('[data-composer]').exists()).toBe(true);
        expect(wrapper.get('[data-composer]').element.compareDocumentPosition(wrapper.get('[data-feed="home"]').element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    it('preserves explicit tabs, QR parameters and hashes when switching back to Home', async () => {
        const { wrapper, replace } = screen();
        await wrapper.get('[data-tab="posts"]').trigger('click');
        expect(wrapper.find('[data-feed="wall"]').exists()).toBe(true);
        await wrapper.get('[data-tab="tagged"]').trigger('click');
        expect(wrapper.find('[data-feed="tagged"]').exists()).toBe(true);
        await wrapper.get('[data-tab="home"]').trigger('click');
        expect(replace).toHaveBeenLastCalledWith({ path: '/our-library', query: { tab: undefined, source: 'qr' }, hash: '#profile' });
        expect(wrapper.find('[data-feed="home"]').exists()).toBe(true);
    });
    it('shows only the existing public preview to guests and requires login for tagged posts', async () => {
        const { wrapper, replace } = screen({ guest: true });
        expect(wrapper.find('[data-public-preview]').exists()).toBe(true);
        expect(wrapper.find('[data-feed="home"]').exists()).toBe(false);
        expect(wrapper.find('[data-composer]').exists()).toBe(false);
        await wrapper.get('[data-tab="tagged"]').trigger('click');
        expect(wrapper.emitted('authenticate')).toEqual([['login', 'tagged']]);
        expect(replace).not.toHaveBeenCalled();
    });
    it('opens reader Posts first with Info beside the timeline and preserves explicit tabs', async () => {
        const { wrapper, replace } = screen({ library: false });
        expect(wrapper.find('[data-tab="home"]').exists()).toBe(false);
        expect(wrapper.findAll('.profile-tabs [data-tab]')[0].attributes('data-tab')).toBe('posts');
        expect(wrapper.get('[data-tab="posts"]').attributes('aria-current')).toBe('page');
        expect(wrapper.get('.reader-profile-timeline aside').text()).toContain('Library introduction');
        expect(wrapper.get('.profile-posts [data-feed="wall"]').exists()).toBe(true);
        await wrapper.get('[data-tab="about"]').trigger('click');
        expect(wrapper.find('[data-feed="wall"]').exists()).toBe(false);
        expect(replace).toHaveBeenLastCalledWith({ path: '/our-library', query: { tab: 'about', source: 'qr' }, hash: '#profile' });
        await wrapper.get('[data-tab="posts"]').trigger('click');
        expect(wrapper.find('[data-feed="wall"]').exists()).toBe(true);
        expect(replace).toHaveBeenLastCalledWith({ path: '/our-library', query: { tab: undefined, source: 'qr' }, hash: '#profile' });
    });
    it('uses one combined endpoint on Home and preserves the wall-only endpoint', async () => {
        const wrapper = mount(ShowLibraryPosts, { props: { library: record, activity: true }, global: { stubs: { PostFeed: true }, mocks: { $t: key => key } } });
        wrappers.push(wrapper);
        expect(wrapper.getComponent({ name: 'PostFeed' }).props('source')).toBe('/api/libraries/library-a/activity-posts');
        expect(wrapper.getComponent({ name: 'PostFeed' }).props('preview')).toBe(true);
        expect(wrapper.getComponent({ name: 'PostFeed' }).props('autoLoad')).toBe(false);
        await wrapper.setProps({ activity: false });
        expect(wrapper.getComponent({ name: 'PostFeed' }).props('source')).toBe('/api/libraries/library-a/posts');
    });
    it('keeps the library-wall composer permission on the Library posts tab', async () => {
        const wrapper = mount(LibraryTimeline, { props: { library: { ...record, can_post_to_wall: false } }, global: { stubs: { CreateLibraryPost: true, ShowLibraryPosts: true }, mocks: { $t: key => key } } });
        wrappers.push(wrapper);
        expect(wrapper.findComponent({ name: 'CreateLibraryPost' }).exists()).toBe(false);
        await wrapper.setProps({ library: { ...record, can_post_to_wall: true } });
        expect(wrapper.findComponent({ name: 'CreateLibraryPost' }).exists()).toBe(true);
    });
    it('shows the top Home composer only while the library grants wall posting', async () => {
        const stores = reactive({ library: { library: { ...record, can_post_to_wall: false } }, libraryFollower: { fetchLibraryFollowers: vi.fn().mockResolvedValue() } });
        const wrapper = shallowMount(LibraryPager, {
            global: {
                stubs: { ProfileLayout: { template: '<div><slot name="composer" /></div>' } },
                mocks: { $stores: stores, $i18n: { locale: 'en' }, getMyLibraryMembership: () => null, getMyLibraryMemberRequest: () => null, hasMemberPermission: () => false }
            }
        });
        wrappers.push(wrapper);
        expect(wrapper.findComponent({ name: 'CreateLibraryPost' }).exists()).toBe(false);
        stores.library.library = { ...record, can_post_to_wall: true };
        await flushPromises();
        expect(wrapper.findComponent({ name: 'CreateLibraryPost' }).props('library').id).toBe(record.id);
        stores.library.library = { ...record, can_post_to_wall: false };
        await flushPromises();
        expect(wrapper.findComponent({ name: 'CreateLibraryPost' }).exists()).toBe(false);
    });
});

describe('Home feed reconciliation', () => {
    const wall = { id: 'post', postable_type: 'App\\Models\\Library', postable_id: record.id, postable: record, user: { id: 'author' } };
    const source = '/api/libraries/library-a/activity-posts';
    it('accepts the wall or location independently and removes unrelated posts', () => {
        expect(postMatchesSource(wall, source)).toBe(true);
        const visit = { ...wall, postable_type: 'App\\Models\\User', location_library: record };
        expect(postMatchesSource(visit, source)).toBe(true);
        expect(postMatchesSource({ ...visit, location_library: null }, source)).toBe(false);
        expect(postMatchesSource({ ...wall, location_library: { id: 'other' } }, source)).toBe(true);
    });
    it('shows a post only once and preserves engagement when its location changes', () => {
        const store = useStores().post;
        store.beginPostsFeed(source);
        store.insertPostToFeed({ attributes: { ...wall, location_library: record, comments_data: { data: [1] } } });
        store.insertPostToFeed({ attributes: { ...wall, location_library: record, comments_data: { data: [1] } } });
        expect(store.postsResponse.data).toHaveLength(1);
        store.updatePostToFeed({ attributes: { ...wall, location_library: null, comments_data: null } });
        expect(store.postsResponse.data).toHaveLength(1);
        expect(store.postsResponse.data[0].attributes.comments_data.data).toEqual([1]);
        store.updatePostToFeed({ attributes: { ...wall, postable_type: 'App\\Models\\User', location_library: null } });
        expect(store.postsResponse.data).toHaveLength(0);
    });
});
