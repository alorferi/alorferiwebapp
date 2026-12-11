import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { useEditExperience } from '@/composables/useEditExperience';
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.restoreAllMocks(); });
async function fixture() {
    let authenticated = true;
    const Editor = defineComponent({ setup() { return useEditExperience(() => 'Discard draft?', () => authenticated); }, render() { return h('div', 'Editor'); } });
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/edit', component: Editor }, { path: '/other', component: { render: () => h('div', 'Other') } }] });
    await router.push('/edit'); await router.isReady();
    const wrapper = mount(RouterView, { global: { plugins: [router] } }); wrappers.push(wrapper); await flushPromises();
    return { router, editor: wrapper.findComponent(Editor).vm, logout: () => { authenticated = false; } };
}
describe('unsaved editor navigation', () => {
    it('keeps a draft on cancelled navigation, and permits an explicit discard', async () => {
        const { router, editor } = await fixture();
        editor.markDirty();
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        await router.push('/other'); expect(router.currentRoute.value.path).toBe('/edit');
        expect(confirm).toHaveBeenCalledWith('Discard draft?');
        confirm.mockReturnValue(true); await router.push('/other'); expect(router.currentRoute.value.path).toBe('/other');
    });
    it('protects reloads while dirty and clears the warning after successful save', async () => {
        const { router, editor } = await fixture(); editor.markDirty();
        const before = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(before); expect(before.defaultPrevented).toBe(true);
        editor.markSaved();
        const after = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(after); expect(after.defaultPrevented).toBe(false);
        const confirm = vi.spyOn(window, 'confirm'); await router.push('/other'); expect(confirm).not.toHaveBeenCalled();
    });
    it('does not block logout or an expired session with a discard prompt', async () => {
        const { router, editor, logout } = await fixture(); editor.markDirty(); logout();
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
        await router.push('/other'); expect(router.currentRoute.value.path).toBe('/other'); expect(confirm).not.toHaveBeenCalled();
    });
});
