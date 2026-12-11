import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ContactEditor from '@/components/ContactEditor.vue';
import EditMyProfile from '@/views/user/EditMyProfile.vue';
import LibraryForm from '@/components/social/LibraryForm.vue';
import api from '@/api';
vi.mock('@/api', () => ({ default: Object.assign(vi.fn(), { get: vi.fn() }) }));
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.restoreAllMocks(); });
function environment() {
    return {
        $axios: { post: vi.fn() }, $apiServerBaseUrl: 'https://api.example.test', $i18n: { locale: 'en' }, $t: key => key,
        $stores: { user: { activeUser: { first_name: 'Reader', email: 'old@example.test', mobile: '01711111111', dob: '2000-01-01' }, setActiveUser: vi.fn(), updateMe: vi.fn().mockResolvedValue() } },
        $router: { push: vi.fn().mockResolvedValue() }, $route: { params: { id: 'library-one' } }
    };
}
function mountScreen(component, props = {}, mocks = environment()) {
    const wrapper = mount(component, { props, global: { mocks, stubs: { RouterLink: true, GenderInputField: true }, mixins: [{ methods: { getApiUrl: path => 'https://api.example.test' + path, getAuthorizationBearerToken: () => ({ Authorization: 'Bearer synthetic' }) } }] } });
    wrappers.push(wrapper);
    return { wrapper, mocks };
}
async function start(editor, axios, channel) {
    await editor.get('button').trigger('click');
    await editor.get('input').setValue(channel === 'email' ? 'new@example.test' : '01812345678');
    axios.post.mockResolvedValueOnce({ data: { data: { [channel]: channel === 'email' ? 'new@example.test' : '+8801812345678', challenge_id: 'challenge', resend_after_in_seconds: 60, otc_expired_after_in_seconds: 300 } } });
    await editor.get('form').trigger('submit'); await flushPromises();
}
describe('contact changes', () => {
    it.each(['en', 'bn'].flatMap(locale => [['email', ''], ['mobile', ''], ['email', 'library-one'], ['mobile', 'library-one']].map(([channel, libraryId]) => [locale, channel, libraryId])))('shows a verified tick and prevents unchanged sends (%s, %s, %s)', async (locale, channel, libraryId) => {
        const mocks = environment(); mocks.$i18n.locale = locale;
        const current = channel === 'email' ? 'reader@example.test' : '+8801712345678';
        const { wrapper } = mountScreen(ContactEditor, { channel, libraryId, initialValue: current, initialVerified: true }, mocks);
        expect(wrapper.get('.is-verified').text()).toContain(locale === 'bn' ? 'যাচাই করা' : 'Verified');
        expect(wrapper.get('.is-verified [aria-hidden=true]').text()).toBe('✓');
        expect(wrapper.get('button').text()).toContain(locale === 'bn' ? 'পরিবর্তন করুন' : 'Change');
        expect(wrapper.text()).not.toContain(locale === 'bn' ? 'যাচাই বা পরিবর্তন' : 'Verify or change');
        await wrapper.get('button').trigger('click');
        const send = wrapper.get('form button');
        expect(send.attributes('disabled')).toBeDefined();
        await wrapper.get('input').setValue(channel === 'email' ? ' Reader@Example.test ' : '01712-345678');
        await wrapper.get('form').trigger('submit');
        expect(send.attributes('disabled')).toBeDefined();
        expect(mocks.$axios.post).not.toHaveBeenCalled();
        await wrapper.get('input').setValue(channel === 'email' ? 'new@example.test' : '01812345678');
        expect(send.attributes('disabled')).toBeUndefined();
        await wrapper.findAll('button').find(button => button.text() === (locale === 'bn' ? 'বাতিল' : 'Cancel')).trigger('click');
        expect(wrapper.get('strong').text()).toBe(current);
        expect(wrapper.find('.is-verified').exists()).toBe(true);
    });
    it.each([['old@example.test', false, 'Verify'], ['', false, 'Add'], ['', true, 'Add']])('does not mark an unverified or missing contact as verified (%s, %s)', (initialValue, initialVerified, action) => {
        const { wrapper } = mountScreen(ContactEditor, { channel: 'email', initialValue, initialVerified });
        expect(wrapper.find('.is-verified').exists()).toBe(false);
        expect(wrapper.get('button').text()).toContain(action);
    });
    it.each([['email', ''], ['mobile', ''], ['email', 'library-one'], ['mobile', 'library-one']])('verifies %s at the correct scope (%s) before displaying the new value', async (channel, libraryId) => {
        const { wrapper, mocks } = mountScreen(ContactEditor, { channel, libraryId, initialValue: 'old-contact' });
        await start(wrapper, mocks.$axios, channel);
        expect(wrapper.get('strong').text()).toBe('old-contact');
        const base = 'https://api.example.test' + (libraryId ? `/api/libraries/${libraryId}/contact-verification/${channel}` : `/api/auth/${channel}-verification`);
        expect(mocks.$axios.post.mock.calls[0][0]).toBe(base + '/send');
        expect(wrapper.findAll('button').find(button => button.text().includes('(60s)')).attributes('disabled')).toBeDefined();
        await wrapper.get('input[inputmode=numeric]').setValue('123456');
        const record = { [channel]: 'verified-contact' };
        mocks.$axios.post.mockResolvedValueOnce({ data: { data: { attributes: record } } });
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(mocks.$axios.post.mock.calls[1][0]).toBe(base + '/verify');
        expect(wrapper.get('strong').text()).toBe('verified-contact');
        expect(wrapper.get('.is-verified').text()).toContain('✓');
        expect(wrapper.get('button').text()).toContain('Change');
        expect(wrapper.emitted('saved')).toEqual([[record]]);
        expect(mocks.$stores.user.setActiveUser).toHaveBeenCalledTimes(libraryId ? 0 : 1);
        expect(mocks.$router.push).not.toHaveBeenCalled();
    });
    it('loads the verified tick from persisted contact state after reopening', () => {
        const props = { channel: 'mobile', initialValue: '+8801712345678', initialVerified: true };
        const first = mountScreen(ContactEditor, props).wrapper;
        first.unmount(); wrappers.splice(wrappers.indexOf(first), 1);
        const { wrapper } = mountScreen(ContactEditor, props);
        expect(wrapper.get('.is-verified').text()).toContain('Verified');
        expect(wrapper.get('button').text()).toContain('Change');
    });
    it('keeps the previous value after a wrong code, delivery error or cancellation', async () => {
        const { wrapper, mocks } = mountScreen(ContactEditor, { channel: 'mobile', initialValue: 'old-mobile' });
        await wrapper.get('button').trigger('click');
        mocks.$axios.post.mockRejectedValueOnce({ response: { status: 503, data: { message: 'SMS unavailable' } } });
        await wrapper.get('input').setValue('01812345678'); await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.text()).toContain('SMS unavailable');
        await wrapper.findAll('button').find(button => button.text() === 'Cancel').trigger('click');
        await start(wrapper, mocks.$axios, 'mobile');
        mocks.$axios.post.mockRejectedValueOnce({ response: { status: 422, data: { message: 'Wrong code' } } });
        await wrapper.get('input[inputmode=numeric]').setValue('111111'); await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.text()).toContain('Wrong code');
        await wrapper.findAll('button').find(button => button.text() === 'Cancel').trigger('click');
        expect(wrapper.get('strong').text()).toBe('old-mobile');
        expect(wrapper.find('form').exists()).toBe(false);
        expect(wrapper.emitted('saved')).toBeUndefined();
    });
    it('preserves an unsaved personal name through contact verification and excludes contacts from ordinary save', async () => {
        const { wrapper, mocks } = mountScreen(EditMyProfile);
        await wrapper.get('input[name=first_name]').setValue('Unsaved draft');
        const editor = wrapper.findAllComponents(ContactEditor)[0];
        await start(editor, mocks.$axios, 'email');
        mocks.$axios.post.mockResolvedValueOnce({ data: { data: { attributes: { email: 'new@example.test' } } } });
        await editor.get('input[inputmode=numeric]').setValue('123456'); await editor.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.get('input[name=first_name]').element.value).toBe('Unsaved draft');
        expect(wrapper.find('form form').exists()).toBe(false);
        await wrapper.find('form').trigger('submit'); await flushPromises();
        const payload = mocks.$stores.user.updateMe.mock.calls[0][0].formData;
        expect(payload.first_name).toBe('Unsaved draft');
        expect(payload).not.toHaveProperty('email'); expect(payload).not.toHaveProperty('mobile');
    });
    it('preserves the library draft and excludes contact values and verification stamps on ordinary save', async () => {
        api.get.mockResolvedValueOnce({ data: { data: { attributes: { id: 'library-one', name: 'Old library', address: { house: 'Old' }, email: 'old@example.test', mobile: '01711111111', email_verified_at: 'old', mobile_verified_at: 'old' } } } });
        api.mockResolvedValueOnce({ data: {} });
        const { wrapper, mocks } = mountScreen(LibraryForm, { edit: true }); await flushPromises();
        await wrapper.get('input[name=name]').setValue('Library draft');
        const editor = wrapper.findAllComponents(ContactEditor)[1];
        await start(editor, mocks.$axios, 'mobile');
        mocks.$axios.post.mockResolvedValueOnce({ data: { data: { attributes: { email: 'old@example.test', mobile: '+8801812345678' } } } });
        await editor.get('input[inputmode=numeric]').setValue('123456'); await editor.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.get('input[name=name]').element.value).toBe('Library draft');
        expect(wrapper.find('form form').exists()).toBe(false);
        await wrapper.find('form').trigger('submit'); await flushPromises();
        const payload = api.mock.calls[0][0].data;
        expect(payload.name).toBe('Library draft');
        for (const field of ['email', 'mobile', 'email_verified_at', 'mobile_verified_at']) expect(payload).not.toHaveProperty(field);
    });
    it('clears the unsaved warning when a field is restored to its original value', async () => {
        const { wrapper } = mountScreen(EditMyProfile); await flushPromises();
        await wrapper.get('input[name=first_name]').setValue('Changed name'); expect(wrapper.vm.dirty).toBe(true);
        await wrapper.get('input[name=first_name]').setValue('Reader'); expect(wrapper.vm.dirty).toBe(false);
    });
    it('prevents duplicate saves and keeps the draft and focus after a failed profile request', async () => {
        const { wrapper, mocks } = mountScreen(EditMyProfile);
        let reject;
        mocks.$stores.user.updateMe.mockReturnValueOnce(new Promise((_, no) => { reject = no; }));
        await wrapper.get('input[name=first_name]').setValue('Keep this draft');
        await wrapper.get('#profile-edit-form').trigger('submit');
        await wrapper.get('#profile-edit-form').trigger('submit');
        expect(mocks.$stores.user.updateMe).toHaveBeenCalledOnce();
        expect(wrapper.get('button[form="profile-edit-form"]').attributes('disabled')).toBeDefined();
        reject({ response: { data: { errors: { first_name: ['Name is invalid'] } } } });
        await flushPromises();
        expect(wrapper.get('input[name=first_name]').element.value).toBe('Keep this draft');
        expect(wrapper.get('.edit-error-summary').text()).toContain('Name is invalid');
        expect(wrapper.get('button[form="profile-edit-form"]').attributes('disabled')).toBeUndefined();
        expect(wrapper.vm.dirty).toBe(true);
    });
    it('saves only editable library fields and flattens address resources into the API contract', async () => {
        api.get.mockResolvedValueOnce({ data: { data: { attributes: {
            id: 'library-one', name: 'Library', post_code: 'stale', about: 'About', total_bookshelves: 2,
            email: 'old@example.test', mobile: '01711111111', is_verified: true, locked_at: 'private', total_books: 100,
            address: { house: 'House', post_code: 1234, district_id: 'district', district: { id: 'district', name: 'Dhaka' }, subdistrict: { id: 'subdistrict' } },
            location: { id: 'location', lat: 23, lon: 90, alt: 0 }
        } } } });
        api.mockResolvedValueOnce({ data: {} });
        const { wrapper } = mountScreen(LibraryForm, { edit: true }); await flushPromises();
        await wrapper.get('input[name=post_code]').setValue('1207');
        await wrapper.get('#library-edit-form').trigger('submit'); await flushPromises();
        const payload = api.mock.calls.at(-1)[0].data;
        expect(payload.address).toEqual({ house: 'House', post_code: '1207', district_id: 'district', subdistrict_id: 'subdistrict' });
        expect(payload.location).toEqual({ lat: 23, lon: 90, alt: 0 });
        for (const key of ['post_code', 'id', 'is_verified', 'locked_at', 'total_books']) expect(payload).not.toHaveProperty(key);
    });
    it('does not display editable library fields until loading succeeds and can retry a load failure', async () => {
        api.get.mockRejectedValueOnce(new Error('offline'));
        const { wrapper } = mountScreen(LibraryForm, { edit: true }); await flushPromises();
        expect(wrapper.find('form').exists()).toBe(false);
        api.get.mockResolvedValueOnce({ data: { data: { attributes: { name: 'Recovered library', address: { house: 'House' } } } } });
        await wrapper.get('.edit-error-summary button').trigger('click'); await flushPromises();
        expect(wrapper.get('input[name=name]').element.value).toBe('Recovered library');
    });

});
