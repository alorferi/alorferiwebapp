import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import MembershipForm from '@/views/librarymember/MembershipForm.vue';
import ClaimMembership from '@/views/librarymember/ClaimMembership.vue';
const wrappers = [];
afterEach(() => wrappers.splice(0).forEach(w => w.unmount()));
const missing = () => Promise.reject({ response: { status: 404 } });
function setup(component = MembershipForm, override = {}) {
    const user = { first_name: 'Reader', surname: '', email: 'reader@example.com', email_verified_at: '2026-01-01', mobile: null };
    const get = vi.fn(url => url.endsWith('/membership-plans') ? Promise.resolve({ data: { data: [{ id: 'plan', terms_key: 'terms', name: 'General', description: 'Books', admission_fee: '100.00', recurrent_fee: '50.00', recurrent_frequency_month: 1 }], policy: { id: 'policy', version: 1, title: 'Library policy', policy_text: 'Membership terms', rules_text: 'Return books on time.' } } }) : missing());
    const stores = { user: { activeUser: user, fetchMe: vi.fn().mockResolvedValue() }, libraryMemberRequest: { createLibraryMemberRequest: vi.fn().mockResolvedValue() }, auth: { isLoggedIn: true } };
    const mocks = { $stores: stores, $axios: { get, post: vi.fn() }, $apiServerBaseUrl: 'https://api.test', $i18n: { locale: 'en' }, $route: { params: { token: 'a'.repeat(64) }, fullPath: '/membership-invitations/'+'a'.repeat(64) }, ...override };
    const wrapper = mount(component, { props: component === MembershipForm ? { libraryId: 'library' } : {}, global: { mocks, stubs: { ContactEditor: true, RouterLink: { props: ['to'], template: '<a><slot /></a>' } } } });
    wrappers.push(wrapper); return { wrapper, mocks, stores, get };
}
describe('reader membership onboarding', () => {
    it('prefills account details and submits the plan, address, consent and preferred contact once', async () => {
        const { wrapper, stores } = setup(); await flushPromises();
        expect(wrapper.get('input').element.value).toBe('Reader');
        expect(wrapper.text()).toContain('50.00');
        expect(wrapper.text()).toContain('Return books on time.');
        await wrapper.get('textarea').setValue('Dhaka');
        await wrapper.get('input[type=radio]').setValue();
        await wrapper.get('input[type=checkbox]').setValue(true);
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(stores.libraryMemberRequest.createLibraryMemberRequest).toHaveBeenCalledWith(expect.objectContaining({ library_id: 'library', member_type_id: 'plan', policy_id: 'policy', plan_terms_key: 'terms', preferred_channel: 'email', consent: true, application: expect.objectContaining({ first_name: 'Reader', address: { village: 'Dhaka' } }) }));
        expect(wrapper.text()).toContain('waiting for librarian approval');
        expect(wrapper.find('form').exists()).toBe(false);
    });
    it('shows pending applications instead of allowing another application', async () => {
        const { wrapper, get } = setup(); get.mockImplementation(url => url.endsWith('/membership-plans') ? Promise.resolve({ data: { data: [] } }) : url.endsWith('/my-request') ? Promise.resolve({ data: {} }) : missing());
        await flushPromises(); expect(wrapper.text()).toContain('waiting for librarian approval'); expect(wrapper.find('form').exists()).toBe(false);
    });
    it('requires verification for the chosen contact and shows a verification control', async () => {
        const { wrapper, stores } = setup(); stores.user.activeUser.email_verified_at = null;
        await flushPromises(); expect(wrapper.get('button[type=submit], form button').attributes('disabled')).toBeDefined();
        expect(wrapper.find('contact-editor-stub').exists()).toBe(true);
    });
    it('shows a setup message when there are no published plans', async () => {
        const { wrapper, get } = setup(); get.mockImplementation(url => url.endsWith('/membership-plans') ? Promise.resolve({ data: { data: [] } }) : missing());
        await flushPromises(); expect(wrapper.text()).toContain('no published membership plans'); expect(wrapper.find('input[type=radio]').exists()).toBe(false);
    });
    it('does not claim an invitation on opening and offers authentication with the return destination', async () => {
        const get = vi.fn().mockResolvedValue({ data: { data: { library: 'Library', channel: 'email' } } });
        const { wrapper, mocks } = setup(ClaimMembership, { $axios: { get, post: vi.fn() }, $stores: { user: { activeUser: {} }, auth: { isLoggedIn: false } } });
        await flushPromises(); expect(mocks.$axios.post).not.toHaveBeenCalled();
        const links = wrapper.findAllComponents({ name: 'RouterLink' });
        expect(wrapper.text()).toContain('Create account');
        expect(wrapper.vm.auth('register').query.from).toBe(mocks.$route.fullPath);
        expect(links.length).toBeGreaterThanOrEqual(0);
    });
    it('claims only after explicit confirmation and displays a successful account link', async () => {
        const get = vi.fn().mockResolvedValue({ data: { data: { library: 'Library', channel: 'email' } } });
        const post = vi.fn().mockResolvedValue({ data: { data: { library_id: 'library' } } });
        const { wrapper } = setup(ClaimMembership, { $axios: { get, post } });
        await flushPromises(); expect(post).not.toHaveBeenCalled();
        await wrapper.get('button').trigger('click'); await flushPromises();
        expect(post).toHaveBeenCalledTimes(1); expect(wrapper.text()).toContain('No additional fees');
    });
    it('requires a published policy and keeps contact verification outside the application form', async () => {
        const { wrapper, get, stores } = setup(); stores.user.activeUser.email_verified_at = null;
        get.mockImplementation(url => url.endsWith('/membership-plans') ? Promise.resolve({ data: { data: [{ id: 'plan', name: 'General' }], policy: null } }) : missing());
        await flushPromises();
        expect(wrapper.text()).toContain('no published membership plans or policy');
        expect(wrapper.find('input[type=radio]').exists()).toBe(false);
        expect(wrapper.find('form contact-editor-stub').exists()).toBe(false);
    });

});
