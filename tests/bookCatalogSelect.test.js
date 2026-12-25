import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import BookCatalogSelect from '@/components/profile/BookCatalogSelect.vue';
import ReaderBookshelf from '@/components/profile/ReaderBookshelf.vue';
import ReaderBookEditor from '@/components/profile/ReaderBookEditor.vue';
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(w => w.unmount()); vi.useRealTimers(); vi.restoreAllMocks(); });
const books = [
    { id: 'one', title: 'বাংলা বই', authors: ['First Author'], cover_url: '/cover.png' },
    { id: 'two', title: 'Another book', authors: ['Second Author'], cover_url: null }
];
const page = (data = books, current_page = 1, last_page = 1) => ({ data: { data, current_page, last_page } });
function screen(component = BookCatalogSelect, props = {}, api = { get: vi.fn().mockResolvedValue(page()) }, locale = 'en') {
    const wrapper = mount(component, { props, attachTo: document.body, global: {
        mocks: { $i18n: { locale }, $axios: api, $apiServerBaseUrl: 'http://local.test', $stores: { auth: { access_token: 'fixture' } } },
        stubs: { UiModal: { template: '<div><slot /></div>' } }
    } }); wrappers.push(wrapper); return { wrapper, api };
}
async function type(wrapper, term) {
    await wrapper.get('[role=combobox]').setValue(term);
    await vi.advanceTimersByTimeAsync(300); await flushPromises();
}
describe('book suggestion selector', () => {
    it('debounces search, labels suggestions, and selects with the keyboard', async () => {
        vi.useFakeTimers(); const { wrapper, api } = screen();
        await wrapper.get('[role=combobox]').trigger('focus'); expect(api.get).not.toHaveBeenCalled();
        await wrapper.get('[role=combobox]').setValue('book');
        await vi.advanceTimersByTimeAsync(299); expect(api.get).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1); await flushPromises();
        expect(api.get.mock.calls[0][1].params).toEqual({ term: 'book', page: 1 });
        expect(wrapper.findAll('[role=option]')).toHaveLength(2);
        expect(wrapper.get('[role=listbox]').text()).toContain('First Author');
        await wrapper.get('img').trigger('error'); expect(wrapper.find('img').exists()).toBe(false);
        await wrapper.get('[role=combobox]').trigger('keydown', { key: 'ArrowDown' });
        expect(wrapper.get('[role=combobox]').attributes('aria-activedescendant')).toBe(wrapper.get('[role=option]').attributes('id'));
        await wrapper.get('[role=combobox]').trigger('keydown', { key: 'Enter' });
        expect(wrapper.emitted('select')[0]).toEqual([books[0]]);
        expect(wrapper.get('[role=combobox]').element.value).toBe(books[0].title);
        expect(wrapper.find('[role=listbox]').exists()).toBe(false);
    });
    it('ignores older replies and waits for Bengali IME composition to finish', async () => {
        vi.useFakeTimers(); let resolveOld;
        const api = { get: vi.fn().mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValue(page([books[1]])) };
        const { wrapper } = screen(BookCatalogSelect, {}, api, 'bn');
        await type(wrapper, 'old');
        await wrapper.get('[role=combobox]').trigger('compositionstart');
        await wrapper.get('[role=combobox]').setValue('বাংলা');
        await vi.advanceTimersByTimeAsync(500); expect(api.get).toHaveBeenCalledTimes(1);
        await wrapper.get('[role=combobox]').trigger('compositionend');
        await vi.advanceTimersByTimeAsync(300); await flushPromises();
        resolveOld(page([books[0]])); await flushPromises();
        expect(wrapper.findAll('[role=option]')).toHaveLength(1);
        expect(wrapper.get('[role=option]').text()).toContain(books[1].title);
        expect(api.get.mock.calls[1][1].params.term).toBe('বাংলা');
    });
    it('keeps results while paging fails, retries the same page, and deduplicates', async () => {
        vi.useFakeTimers();
        const api = { get: vi.fn().mockResolvedValueOnce(page([books[0]], 1, 2)).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(page(books, 2, 2)) };
        const { wrapper } = screen(BookCatalogSelect, {}, api);
        await type(wrapper, 'book');
        await wrapper.get('.reader-book-select-more').trigger('click'); await flushPromises();
        expect(wrapper.findAll('[role=option]')).toHaveLength(1);
        expect(wrapper.get('[role=alert]').text()).toContain('Could not load book suggestions.');
        await wrapper.get('[role=alert] button').trigger('click'); await flushPromises();
        expect(wrapper.findAll('[role=option]')).toHaveLength(2);
        expect(api.get.mock.calls.map(([, config]) => config.params.page)).toEqual([1, 2, 2]);
        expect(wrapper.find('.reader-book-select-more').exists()).toBe(false);
    });
    it('closes on Escape/outside/Tab and clear cancels a pending search', async () => {
        vi.useFakeTimers(); const { wrapper, api } = screen();
        await type(wrapper, 'missing');
        await wrapper.get('[role=combobox]').trigger('keydown', { key: 'Escape' });
        expect(wrapper.find('[role=listbox]').exists()).toBe(false);
        await wrapper.get('[role=combobox]').trigger('focus');
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await flushPromises();
        expect(wrapper.find('[role=listbox]').exists()).toBe(false);
        await wrapper.get('[role=combobox]').setValue('cancel this');
        await wrapper.get('.reader-book-select-clear').trigger('click');
        await vi.advanceTimersByTimeAsync(500); expect(api.get).toHaveBeenCalledTimes(1);
        expect(wrapper.get('[role=combobox]').element.value).toBe('');
        await wrapper.get('[role=combobox]').trigger('keydown', { key: 'Tab' });
        expect(wrapper.get('[role=combobox]').attributes('aria-expanded')).toBe('false');
    });
    it('renders a localized empty state and does not fetch after unmount', async () => {
        vi.useFakeTimers(); const { wrapper, api } = screen(BookCatalogSelect, {}, { get: vi.fn().mockResolvedValue(page([])) }, 'bn');
        await type(wrapper, 'নেই');
        expect(wrapper.get('[role=status]').text()).toContain('এই নামে কোনো বই পাওয়া যায়নি।');
        await wrapper.get('[role=combobox]').setValue('cancel');
        wrapper.unmount(); wrappers.splice(wrappers.indexOf(wrapper), 1);
        await vi.advanceTimersByTimeAsync(500); expect(api.get).toHaveBeenCalledTimes(1);
    });
    it('opens the existing private-by-default editor only after an explicit choice', async () => {
        vi.useFakeTimers();
        const api = { get: vi.fn().mockImplementation(url => url.endsWith('/catalog') ? Promise.resolve(page())
            : url.endsWith('/one') ? Promise.reject({ response: { status: 404 } }) : Promise.resolve(page([]))) };
        const { wrapper } = screen(ReaderBookshelf, { userId: 'reader', owner: true }, api);
        await flushPromises(); await type(wrapper, 'book');
        expect(wrapper.findComponent(ReaderBookEditor).exists()).toBe(false);
        await wrapper.get('[role=option]').trigger('click'); await flushPromises();
        const editor = wrapper.getComponent(ReaderBookEditor);
        expect(editor.props('entry')).toEqual({ book: books[0] });
        expect(editor.vm.isPublic).toBe(false); expect(editor.vm.status).toBe('want_to_read');
        expect(editor.vm.ready).toBe(true); expect(api.put).toBeUndefined();
    });
});
