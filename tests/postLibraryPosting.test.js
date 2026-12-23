import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import api from '@/api';
import { useStores } from '@/store';
import { postMatchesSource } from '@/store/post';
import PostLibraryPicker from '@/views/post/PostLibraryPicker.vue';
import PostEditor from '@/views/post/CreateOrEditPostModal.vue';

const wrappers = [];
const library = { id: 'library-a', name: 'পাঠাগার' };
const wall = { id: 'p', postable_type: 'App\\Models\\Library', postable_id: library.id, postable: library, user: { id: 'author' }, location_library: { id: 'library-b' }, title: 'Existing title', body: 'Existing body', image_url: null };
const methods = { getApiUrl: path => path, getAuthorizationBearerToken: () => ({ Authorization: 'Bearer fixture' }) };
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); vi.restoreAllMocks(); });
function picker(response, selected = null) {
    vi.spyOn(api, 'get').mockResolvedValue(response);
    const wrapper = mount(PostLibraryPicker, {
        props: { modelValue: selected },
        global: { mixins: [{ methods }], mocks: { $stores: { language: { activeLanguage: 'bn' }, user: { activeUser: { id: 'author' } } } } }
    });
    wrappers.push(wrapper); return wrapper;
}
const page = (items, next = false) => ({ data: { data: items.map(attributes => ({ attributes })), meta: { current_page: 1, last_page: next ? 2 : 1 } } });

describe('library picker', () => {
    it('offers a place from public libraries and lets readers remove it', async () => {
        const wrapper = picker(page([library]), library);
        await flushPromises();
        expect(api.get).toHaveBeenCalledWith('/api/public/libraries', expect.objectContaining({ params: { term: '', page: 1 } }));
        expect(wrapper.get('button').text()).toContain('স্থান: পাঠাগার');
        await wrapper.get('button').trigger('click');
        expect(wrapper.get('.ui-button-link').text()).toBe('স্থান সরান');
        await wrapper.get('.ui-button-link').trigger('click');
        expect(wrapper.emitted('update:modelValue')).toEqual([[null]]);
    });
    it('keeps an empty search open, debounces requests, and selects a location without a wall permission', async () => {
        vi.useFakeTimers();
        const wrapper = picker(page([library]));
        await flushPromises();
        expect(api.get).toHaveBeenCalledWith('/api/public/libraries', expect.anything());
        await wrapper.get('button').trigger('click');
        api.get.mockResolvedValueOnce(page([]));
        await wrapper.get('input').setValue('missing');
        await vi.advanceTimersByTimeAsync(300); await flushPromises();
        expect(wrapper.find('input').exists()).toBe(true);
        api.get.mockResolvedValueOnce(page([library]));
        await wrapper.get('input').setValue('পাঠ');
        await vi.advanceTimersByTimeAsync(300); await flushPromises();
        await wrapper.get('li button').trigger('click');
        expect(wrapper.emitted('update:modelValue')).toEqual([[library]]);
    });
    it('does not clear the current selection on loading failure and allows retry', async () => {
        const wrapper = picker(page([library]), library);
        await flushPromises(); await wrapper.get('button').trigger('click');
        api.get.mockRejectedValueOnce(new Error('offline'));
        await wrapper.vm.load(1); await flushPromises();
        expect(wrapper.get('[role="alert"]').text()).toContain('লোড করা যায়নি');
        expect(wrapper.emitted('update:modelValue')).toBeUndefined();
        api.get.mockResolvedValueOnce(page([library]));
        await wrapper.get('[role="alert"] button').trigger('click'); await flushPromises();
        expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    });
    it('keeps the add-place control available when search has no libraries', async () => {
        const wrapper = picker(page([])); await flushPromises();
        expect(wrapper.get('button').text()).toContain('স্থান যোগ করুন');
        expect(api.get.mock.calls.every(([url]) => url === '/api/public/libraries')).toBe(true);
    });
});

function editor(post = wall, context = {}) {
    const updateUserPost = vi.fn().mockResolvedValue({});
    const storeUserPost = vi.fn().mockResolvedValue({});
    const wrapper = mount(PostEditor, {
        props: { show: true, post, postable_type: post?.postable_type || 'User', ...context },
        global: {
            mixins: [{ methods }],
            mocks: { $t: key => key, $stores: { user: { activeUser: { id: 'author' } }, language: { activeLanguage: 'bn' }, userPost: { updateUserPost, storeUserPost } } },
            stubs: { UiModal: { template: '<section><slot /></section>' }, UiFileInput: true, UserPhoto: true, Loading: true, PostLibraryPicker: true }
        }
    });
    wrappers.push(wrapper); wrapper.vm.showModal(); return { wrapper, updateUserPost, storeUserPost };
}
describe('existing feed editor', () => {
    it('places the only library control after image upload and removes the wall picker', async () => {
        const { wrapper } = editor(); await flushPromises();
        expect(wrapper.findAllComponents(PostLibraryPicker)).toHaveLength(1);
        const input = wrapper.get('ui-file-input-stub').element;
        const place = wrapper.get('post-library-picker-stub').element;
        expect(input.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(wrapper.text()).not.toContain('কোথায় পোস্ট করবেন');
    });
    it('creates a personal post from the feed without sending a destination', async () => {
        const { wrapper, storeUserPost } = editor(null); await flushPromises();
        await wrapper.get('textarea').setValue('Personal discussion');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(storeUserPost.mock.calls[0][0].formData.has('library_id')).toBe(false);
    });
    it('creates a library post using the fixed wall context', async () => {
        const { wrapper, storeUserPost } = editor(null, { postable_type: 'library', postable_id: library.id });
        await flushPromises();
        await wrapper.get('textarea').setValue('Wall discussion');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(storeUserPost.mock.calls[0][0].formData.get('library_id')).toBe(library.id);
    });
    it('does not let another wall context reassign an existing personal post', async () => {
        const post = { ...wall, postable_type: 'App\\Models\\User', postable: null };
        const { wrapper, updateUserPost } = editor(post, { postable_type: 'library', postable_id: 'other-library' });
        await flushPromises();
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(updateUserPost.mock.calls[0][0].formData.has('library_id')).toBe(false);
    });
    it('preserves a wall post by omitting its destination and unchanged place during edits', async () => {
        const { wrapper, updateUserPost } = editor(); await flushPromises();
        expect(wrapper.vm.locationLibrary).toEqual(wall.location_library);
        await wrapper.get('textarea').setValue('Edited');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        const form = updateUserPost.mock.calls[0][0].formData;
        expect(form.has('library_id')).toBe(false);
        expect(form.get('title')).toBe('Existing title');
        expect(form.get('body')).toBe('Edited');
        expect(form.has('location_library_id')).toBe(false);
    });
    it('can edit an old image-only post without changing its wall or uploading a new image', async () => {
        const { wrapper, updateUserPost } = editor({ ...wall, title: '', body: '', image_url: '/existing-photo.png' });
        await flushPromises();
        await wrapper.get('form').trigger('submit'); await flushPromises();
        const form = updateUserPost.mock.calls[0][0].formData;
        expect(form.has('library_id')).toBe(false);
        expect(form.has('image')).toBe(false);
    });
    it('removes only the place and retains the draft on failure', async () => {
        const { wrapper, updateUserPost } = editor();
        await flushPromises();
        wrapper.vm.setLocation(null);
        updateUserPost.mockRejectedValueOnce({ response: { data: { message: 'Permission changed' } } });
        await wrapper.get('textarea').setValue('Keep draft');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        const form = updateUserPost.mock.calls[0][0].formData;
        expect(form.has('library_id')).toBe(false);
        expect(form.get('location_library_id')).toBe('');
        expect(wrapper.get('textarea').element.value).toBe('Keep draft');
        expect(wrapper.vm.is_loading).toBe(false);
        expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    });
});

describe('feed reconciliation', () => {
    it('keeps wall and location membership independent and avoids official/tagged duplication', () => {
        expect(postMatchesSource(wall, '/api/libraries/library-a/posts')).toBe(true);
        expect(postMatchesSource(wall, '/api/libraries/library-b/tagged-posts')).toBe(true);
        expect(postMatchesSource({ ...wall, location_library: library }, '/api/libraries/library-a/tagged-posts')).toBe(false);
        expect(postMatchesSource(wall, '/api/users/author/posts')).toBe(false);
    });
    it('updates library identity immediately, retains engagement, and removes posts moved out of the current feed', () => {
        const stores = useStores();
        stores.post.beginPostsFeed('/api/posts');
        stores.post.insertPostToFeed({ attributes: { ...wall, comments_data: { data: [1] } } });
        const updated = { ...wall, postable: { id: 'library-b', name: 'Other library' }, comments_data: null };
        stores.post.updatePostToFeed({ attributes: updated });
        expect(stores.post.postsResponse.data[0].attributes.postable.name).toBe('Other library');
        expect(stores.post.postsResponse.data[0].attributes.comments_data.data).toEqual([1]);
        stores.post.postsPaging.source = '/api/libraries/library-a/posts';
        stores.post.updatePostToFeed({ attributes: updated });
        expect(stores.post.postsResponse.data).toEqual([]);
    });
});
