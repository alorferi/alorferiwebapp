import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { reactive } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useStores } from '@/store';
import api from '@/api';
import { reactions } from '@/components/social/reactions';
import ReactionButton from '@/components/social/ReactionButton.vue';
import CommentListItem from '@/views/postcomment/CommentListItem.vue';
import CommentReactionsModal from '@/views/postcomment/CommentReactionsModal.vue';
const wrappers = [];
let adapter;
beforeEach(() => { localStorage.clear(); setActivePinia(createPinia()); adapter = api.defaults.adapter; });
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); api.defaults.adapter = adapter; vi.restoreAllMocks(); });
const comment = () => reactive({ id: 'c', body: 'A comment', user: { id: 'author', first_name: 'Reader', surname: '' }, my_like: null, likes_data: { data: [], meta: { total: 6 } } });
const post = c => reactive({ id: 'p', user: { id: 'author' }, comments_data: { data: [{ type: 'Comment', attributes: c }], meta: { total: 1 } } });

it('switches/removes one reaction and reconciles every displayed copy with the authoritative total', async () => {
    const stores = useStores(); const c = comment(); const duplicate = comment(); const p = post(duplicate);
    stores.post.insertPostToFeed({ attributes: p });
    api.defaults.adapter = async config => ({ config, status: 200, statusText: 'OK', headers: {}, data: config.method === 'delete'
        ? { meta: { total: 6 } } : { data: { attributes: { id: 'mine', emoji_html_code: JSON.parse(config.data).emoji_html_code } }, meta: { total: 7 } } });
    for (const reaction of reactions) {
        await stores.comment.react(c, reaction);
        expect(c.my_like.emoji_html_code).toBe(reaction.code);
        expect(duplicate.my_like.emoji_html_code).toBe(reaction.code);
        expect(c.likes_data.meta.total).toBe(7);
        expect(c.likes_data.data).toHaveLength(1);
    }
    await stores.comment.react(c, null);
    expect(duplicate.my_like).toBeNull(); expect(c.likes_data.meta.total).toBe(6);
});
it('repeated comment snapshots and write responses neither duplicate rows nor double count', () => {
    const stores = useStores(); const c = comment(); const p = post(c); stores.post.insertPostToFeed({ attributes: p });
    const snapshot = { data: [{ attributes: c }], meta: { total: 10 } };
    stores.post.pushPostComments({ post: p, data: snapshot }); stores.post.pushPostComments({ post: p, data: snapshot });
    expect(p.comments_data.meta.total).toBe(10); expect(p.comments_data.data).toHaveLength(1);
    const newRow = { attributes: { ...c, id: 'new' } };
    repeatWrite(); repeatWrite();
    function repeatWrite() { stores.post.pushPostComments({ post: p, data: { data: [newRow] }, append: true }); }
    expect(p.comments_data.meta.total).toBe(11); expect(p.comments_data.data).toHaveLength(2);
    stores.post.removePostComment({ overhead: { post: p, comment: newRow.attributes } });
    expect(p.comments_data.meta.total).toBe(10);
});
it('uses embedded engagement without requests and preserves the selection on a failed switch before retry', async () => {
    const stores = useStores(); const c = comment(); c.my_like = { id: 'mine', emoji_html_code: reactions[1].code };
    const load = vi.spyOn(stores.comment, 'fetchEngagement'); const save = vi.spyOn(stores.comment, 'react').mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce();
    const wrapper = mount(CommentListItem, { props: { comment: c, post: post(c) }, global: {
        mocks: { $t: key => key, $stores: { ...stores, user: { activeUser: { id: 'viewer' } } }, momentFromNow: () => 'now', profilePath: () => '/reader' },
        stubs: { UserPhoto: true, 'router-link': true, UiDropdown: true, CommentReactionsModal: true }
    } }); wrappers.push(wrapper);
    expect(load).not.toHaveBeenCalled();
    wrapper.getComponent(ReactionButton).vm.$emit('select', reactions[2]); await flushPromises();
    expect(c.my_like.emoji_html_code).toBe(reactions[1].code);
    expect(wrapper.get('[role=alert]').text()).toBe('social.requestError');
    wrapper.getComponent(ReactionButton).vm.$emit('select', reactions[2]); await flushPromises();
    expect(save).toHaveBeenCalledTimes(2); expect(wrapper.find('[role=alert]').exists()).toBe(false);
});
it('reactor modal fetches successive pages and retries without losing loaded rows', async () => {
    const calls = []; let fail = true;
    api.defaults.adapter = async config => {
        calls.push(config.url);
        if (config.url.includes('page=2') && fail) { fail = false; throw Error('offline'); }
        const second = config.url.includes('page=2');
        return { config, status: 200, statusText: 'OK', headers: {}, data: { data: [{ attributes: { id: second ? 'two' : 'one' } }], links: { next: second ? null : 'http://localhost/api/comments/c/likes?page=2' } } };
    };
    const wrapper = mount(CommentReactionsModal, { props: { comment: comment() }, global: {
        mocks: { $t: key => key, $stores: { language: { activeLanguage: 'bn' } } },
        stubs: { UiModal: { template: '<div><slot /></div>' }, LikeListItem: true, Loading: true }
    } }); wrappers.push(wrapper); await flushPromises();
    expect(wrapper.vm.rows).toHaveLength(1);
    await wrapper.vm.load(); expect(wrapper.vm.failed).toBe(true); expect(wrapper.vm.rows).toHaveLength(1);
    await wrapper.vm.load(); expect(wrapper.vm.rows.map(row => row.attributes.id)).toEqual(['one', 'two']);
    expect(calls).toHaveLength(3); expect(wrapper.vm.next).toBeNull();
});

it('allows only one pending write per comment across displayed copies', async () => {
    const stores = useStores(); const c = comment(); let resolve;
    let requests = 0;
    api.defaults.adapter = config => {
        requests++;
        return new Promise(done => { resolve = () => done({ config, status: 200, statusText: 'OK', headers: {}, data: {
            data: { attributes: { id: 'mine', emoji_html_code: reactions[0].code } }, meta: { total: 7 }
        } }); });
    };
    const first = stores.comment.react(c, reactions[0]);
    await stores.comment.react(c, reactions[1]);
    expect(requests).toBe(1); expect(stores.comment.reacting[c.id]).toBe(true);
    resolve(); await first;
    expect(stores.comment.reacting[c.id]).toBeUndefined(); expect(c.likes_data.meta.total).toBe(7);
});
