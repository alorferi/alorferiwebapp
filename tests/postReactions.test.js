import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import ReactionButton from '@/components/social/ReactionButton.vue';
import { reactions, reactionFor } from '@/components/social/reactions';
import ShowPostComments from '@/views/postcomment/ShowPostComments.vue';
import { useStores } from '@/store';
import api from '@/api';

const wrappers = [];
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); });
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); vi.restoreAllMocks(); });
function button(props = {}) {
    const wrapper = mount(ReactionButton, { props, attachTo: document.body, global: { mocks: { $stores: { language: { activeLanguage: 'en' } } } } });
    wrappers.push(wrapper); return wrapper;
}
const menu = () => document.querySelector('[role=menu]');

describe('four post reactions', () => {
    it('keeps exactly Like/Love/Care/Wow and recognizes the legacy heart', () => {
        expect(reactions.map(item => item.type)).toEqual(['like', 'love', 'care', 'wow']);
        expect(reactionFor({ emoji_html_code: '&#xe022;' }).type).toBe('love');
        expect(reactionFor(null)).toBeNull();
    });
    it('opens on mouse hover and allows crossing to the picker before selecting Love', async () => {
        vi.useFakeTimers();
        const wrapper = button();
        await wrapper.get('.social-reaction-control').trigger('pointerenter', { pointerType: 'mouse' });
        await vi.advanceTimersByTimeAsync(200);
        expect(menu().querySelectorAll('button')).toHaveLength(4);
        await wrapper.get('.social-reaction-control').trigger('pointerleave', { pointerType: 'mouse' });
        menu().dispatchEvent(new Event('pointerenter'));
        await vi.advanceTimersByTimeAsync(300);
        expect(menu()).not.toBeNull();
        menu().querySelector('[aria-label=Love]').click(); await flushPromises();
        expect(wrapper.emitted('select')[0][0].type).toBe('love');
        expect(menu()).toBeNull();
    });
    it('opens on touch hold without toggling Like, and vertical scrolling cancels a pending hold', async () => {
        vi.useFakeTimers();
        const wrapper = button();
        const trigger = wrapper.get('.social-reaction-trigger');
        await trigger.trigger('pointerdown', { pointerType: 'touch', clientX: 20, clientY: 40 });
        await vi.advanceTimersByTimeAsync(499); expect(menu()).toBeNull();
        await vi.advanceTimersByTimeAsync(1); expect(menu()).not.toBeNull();
        await vi.advanceTimersByTimeAsync(2000);
        await trigger.trigger('pointerup'); await trigger.trigger('click');
        expect(wrapper.emitted('toggle')).toBeUndefined();
        menu().querySelector('[aria-label=Care]').click(); await flushPromises();
        expect(wrapper.emitted('select')[0][0].type).toBe('care');
        await vi.advanceTimersByTimeAsync(1000);
        await trigger.trigger('pointerdown', { pointerType: 'touch', clientX: 20, clientY: 40 });
        await trigger.trigger('pointermove', { clientX: 20, clientY: 80 });
        await vi.advanceTimersByTimeAsync(600); expect(menu()).toBeNull();
    });
    it('supports the single trigger, keyboard navigation, Escape and ordinary tap removal', async () => {
        const wrapper = button({ reaction: { emoji_html_code: '&#xe022;' } });
        expect(wrapper.get('.social-reaction-trigger').text()).toContain('Love');
        expect(wrapper.find('.social-reaction-more').exists()).toBe(false);
        expect(wrapper.get('.social-reaction-trigger').attributes('aria-haspopup')).toBe('menu');
        await wrapper.get('.social-reaction-trigger').trigger('keydown', { key: 'ArrowDown' }); await flushPromises();
        expect(document.activeElement.getAttribute('aria-label')).toBe('Like');
        menu().dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
        expect(document.activeElement.getAttribute('aria-label')).toBe('Wow');
        menu().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await flushPromises();
        expect(menu()).toBeNull();
        expect(document.activeElement).toBe(wrapper.get('.social-reaction-trigger').element);
        await wrapper.get('.social-reaction-trigger').trigger('click');
        expect(wrapper.emitted('toggle')).toHaveLength(1);
    });
    it('closes on outside interaction and does not open while saving', async () => {
        const wrapper = button();
        await wrapper.get('.social-reaction-trigger').trigger('keydown', { key: 'ArrowDown' }); await flushPromises();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await flushPromises();
        expect(menu()).toBeNull();
        await wrapper.setProps({ disabled: true });
        expect(wrapper.get('.social-reaction-trigger').element.disabled).toBe(true);
        await wrapper.vm.openPicker(); expect(menu()).toBeNull();
    });
});

describe('post reaction writes', () => {
    it('reconciles one reaction without incrementing totals on switches or repeated snapshots', async () => {
        const stores = useStores();
        const post = reactive({ id: 'p', my_like: null, likes_data: { data: [], meta: { total: 20 } } });
        stores.post.insertPostToFeed({ attributes: post });
        const previous = api.defaults.adapter;
        let code = reactions[0].code;
        api.defaults.adapter = async config => ({ config, status: 200, statusText: 'OK', headers: {}, data: config.method === 'delete'
            ? { meta: { total: 20 } } : { data: { attributes: { id: 'mine', emoji_html_code: code } }, meta: { total: 21 } } });
        try {
            const packet = { overhead: { post }, payload: { emoji_html_code: code } };
            await stores.like.storePostLike(packet);
            expect(post.likes_data.meta.total).toBe(21);
            code = reactions[1].code;
            await stores.like.storePostLike({ ...packet, payload: { emoji_html_code: code } });
            expect(post.my_like.emoji_html_code).toBe(code);
            expect(post.likes_data.meta.total).toBe(21);
            expect(post.likes_data.data).toHaveLength(1);
            const snapshot = { data: [], meta: { total: 21 } };
            stores.post.pushPostLikes({ post, data: snapshot });
            stores.post.pushPostLikes({ post, data: snapshot });
            expect(post.likes_data.meta.total).toBe(21);
            await stores.like.deletePostLike(packet);
            expect(post.my_like).toBeNull(); expect(post.likes_data.meta.total).toBe(20);
        } finally { api.defaults.adapter = previous; }
    });
    it('updates a post outside the current feed and keeps all state on a failed request', async () => {
        const stores = useStores();
        const post = reactive({ id: 'outside', my_like: { id: 'mine', emoji_html_code: reactions[1].code }, likes_data: { data: [], meta: { total: 8 } } });
        stores.post.reconcileReaction({ post, like: { id: 'mine', emoji_html_code: reactions[2].code }, total: 8 });
        expect(post.my_like.emoji_html_code).toBe(reactions[2].code); expect(post.likes_data.meta.total).toBe(8);
        const previous = api.defaults.adapter;
        api.defaults.adapter = async () => { throw new Error('offline'); };
        try {
            await expect(stores.like.storePostLike({ overhead: { post }, payload: { emoji_html_code: reactions[3].code } })).rejects.toThrow('offline');
            expect(post.my_like.emoji_html_code).toBe(reactions[2].code); expect(post.likes_data.meta.total).toBe(8);
        } finally { api.defaults.adapter = previous; }
    });
    it('keeps the selected reaction and shows a retryable error when switching fails', async () => {
        const post = reactive({ id: 'p', my_like: { id: 'mine', emoji_html_code: reactions[1].code }, comments_data: { data: [], meta: { total: 0 } }, likes_data: { data: [], meta: { total: 8 } } });
        const save = vi.fn().mockRejectedValue(new Error('offline'));
        const wrapper = mount(ShowPostComments, { props: { post }, global: {
            mocks: { $t: key => key, $stores: { language: { activeLanguage: 'en' } }, $actions: { storePostLike: save } },
            stubs: { CreatePostComment: true, CommentListItem: true, Loading: true, PostLikesModal: true }
        } });
        wrappers.push(wrapper);
        wrapper.getComponent(ReactionButton).vm.$emit('select', reactions[2]); await flushPromises();
        expect(save.mock.calls[0][0].payload.emoji_html_code).toBe(reactions[2].code);
        expect(post.my_like.emoji_html_code).toBe(reactions[1].code);
        expect(wrapper.get('[role=alert]').text()).toBe('social.requestError');
        expect(wrapper.get('.social-reaction-trigger').element.disabled).toBe(false);
    });
});
