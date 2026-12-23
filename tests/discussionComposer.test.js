import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import DiscussionComposer from '@/views/post/DiscussionComposer.vue';
import CreateUserPost from '@/views/user/CreateUserPost.vue';
import CreateLibraryPost from '@/views/library/CreateLibraryPost.vue';

const wrappers = [];
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()));
const global = {
    stubs: { UserPhoto: true, CreateOrEditPostModal: true, RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } },
    mocks: { $stores: { user: { activeUser: { id: 'reader', first_name: 'Reader' } } }, $t: () => 'Start a discussion', profilePath: user => '/users/' + user.id }
};

describe('shared discussion composer', () => {
    it.each([[CreateUserPost, {}, 'User', undefined], [CreateLibraryPost, { library: { id: 'library' } }, 'library', 'library']])('preserves the editor destination from its entry point', async (component, props, kind, id) => {
        const wrapper = mount(component, { props, global });
        wrappers.push(wrapper);
        const composer = wrapper.getComponent(DiscussionComposer);
        const editor = composer.getComponent({ name: 'CreateOrEditPostModal' });
        expect(editor.props('show')).toBe(false);
        await composer.get('button').trigger('click');
        expect(editor.props('show')).toBe(true);
        expect(editor.props('postable_type')).toBe(kind);
        expect(editor.props('postable_id')).toBe(id);
        editor.vm.$emit('updateVisibleState', false);
        await composer.vm.$nextTick();
        expect(editor.props('show')).toBe(false);
        expect(composer.get('a').attributes('href')).toBe('/users/reader');
    });
});
