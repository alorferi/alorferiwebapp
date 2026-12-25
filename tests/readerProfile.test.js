import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';
import ProfileLayout from '@/components/profile/ProfileLayout.vue';
import ProfileUsernameField from '@/components/profile/ProfileUsernameField.vue';
import EditMyProfile from '@/views/user/EditMyProfile.vue';
import api from '@/api';
import { profileQr } from '@/components/profile/profileQr';

vi.mock('@/api', () => ({ default: { get: vi.fn() } }));
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.useRealTimers(); vi.clearAllMocks(); });
const user = { id: 'reader-id', public_username: 'babulmirdha', name: 'Babul Mirdha', intro: 'বাংলা বই\nReading', cover_url: '/cover.png' };
const mocks = { $t: key => key, $i18n: { locale: 'bn' }, $stores: { pageTitle: { setPageTitle: vi.fn() }, auth: { access_token: 'fixture' } }, $apiServerBaseUrl: 'https://api.example.test' };

describe('public reader profile', () => {
    it('keeps link sharing available when a long Unicode URL exceeds QR capacity', () => {
        expect(profileQr('https://alorferi.com/' + encodeURIComponent('𐐀'.repeat(255)))).toBe('');
        expect(profileQr('https://alorferi.com/babulmirdha')).toMatch(/^data:image/);
    });
    it('opens Posts with public Info and a sign-in panel without mounting protected posts', async () => {
        const route = reactive({ path: '/babulmirdha', query: {}, hash: '#intro' });
        const replace = vi.fn(async target => { route.query = target.query; });
        const wrapper = mount(ProfileLayout, {
            props: { guest: true, record: user }, slots: { posts: '<div data-protected-posts />' }, global: { stubs: { ProfileActions: true }, mocks: { ...mocks, $route: route, $router: { replace } } }
        });
        wrappers.push(wrapper); wrapper.vm.reveal = vi.fn();
        expect(wrapper.get('.profile-handle').text()).toBe('@babulmirdha');
        expect(wrapper.get('.profile-cover img').attributes('src')).toBe('/cover.png');
        expect(wrapper.get('.reader-intro').text()).toContain('বাংলা বই');
        expect(wrapper.get('[data-tab="posts"]').attributes('aria-current')).toBe('page');
        expect(wrapper.get('.reader-profile-timeline aside .reader-intro').text()).toContain('বাংলা বই');
        expect(wrapper.find('.profile-posts .profile-invite').exists()).toBe(true);
        expect(wrapper.find('[data-protected-posts]').exists()).toBe(false);
        await wrapper.get('[data-tab="posts"]').trigger('click');
        expect(wrapper.emitted('authenticate')).toEqual([['login', 'posts']]);
        expect(replace).not.toHaveBeenCalled();
        route.query = { tab: 'posts' }; await flushPromises();
        expect(wrapper.find('.profile-posts .profile-invite').exists()).toBe(true);
        expect(wrapper.find('[data-protected-posts]').exists()).toBe(false);
        await wrapper.get('[data-tab="about"]').trigger('click');
        expect(replace).toHaveBeenCalledWith({ path: '/babulmirdha', query: { tab: 'about' }, hash: '#intro' });
        expect(wrapper.get('.profile-content .reader-intro').text()).toContain('বাংলা বই');
        expect(wrapper.find('[data-protected-posts]').exists()).toBe(false);
    });
});

describe('username editor', () => {
    function field(value = '') {
        const wrapper = mount(ProfileUsernameField, { props: { modelValue: value, userId: user.id }, global: { mocks } });
        wrappers.push(wrapper); return wrapper;
    }
    it('debounces checks and ignores older replies after another edit', async () => {
        vi.useFakeTimers(); let reply;
        api.get.mockImplementationOnce(() => new Promise(resolve => { reply = resolve; }));
        const wrapper = field('first');
        await vi.advanceTimersByTimeAsync(400);
        await wrapper.setProps({ modelValue: 'second' });
        api.get.mockResolvedValueOnce({ data: { data: { available: false } } });
        await vi.advanceTimersByTimeAsync(400);
        expect(wrapper.get('[role=status]').text()).toContain('ইতিমধ্যে');
        reply({ data: { data: { available: true } } }); await flushPromises();
        expect(wrapper.get('[role=status]').text()).toContain('ইতিমধ্যে');
        expect(wrapper.get('#username-preview').text()).toBe('alorferi.com/second');
    });
    it('handles blank, invalid, unavailable server and successful checks', async () => {
        vi.useFakeTimers(); const wrapper = field();
        expect(wrapper.get('#username-preview').text()).toBe('alorferi.com/users/reader-id');
        await wrapper.setProps({ modelValue: '01712345678' });
        await vi.advanceTimersByTimeAsync(400); expect(api.get).not.toHaveBeenCalled();
        api.get.mockRejectedValueOnce({ response: { status: 503 } });
        await wrapper.setProps({ modelValue: 'reader' }); await vi.advanceTimersByTimeAsync(400);
        expect(wrapper.get('[role=status]').text()).toContain('যাচাই করা যায়নি');
        api.get.mockResolvedValueOnce({ data: { data: { available: true } } });
        await wrapper.setProps({ modelValue: 'পাঠক' }); await vi.advanceTimersByTimeAsync(400);
        expect(wrapper.get('[role=status]').text()).toContain('ব্যবহার করতে পারবেন');
    });
    it('does not send an unchanged legacy identifier and submits explicit username removal', async () => {
        const activeUser = reactive({ id: user.id, username: 'reader@example.test', public_username: null, first_name: 'Reader', dob: '1990-01-01' });
        const updateMe = vi.fn().mockResolvedValue();
        const wrapper = mount(EditMyProfile, { global: { stubs: { RouterLink: true, ContactEditor: true, GenderInputField: true, ProfileUsernameField: true }, mocks: { ...mocks, $stores: { ...mocks.$stores, user: { activeUser, updateMe } }, $router: { push: vi.fn() } } } });
        wrappers.push(wrapper);
        expect(wrapper.vm.userData.username).toBe('');
        await wrapper.vm.submitForm();
        expect(updateMe.mock.calls[0][0].formData).not.toHaveProperty('username');
        wrapper.vm.userData.username = 'new.reader'; await wrapper.vm.submitForm();
        expect(updateMe.mock.calls[1][0].formData.username).toBe('new.reader');
        wrapper.vm.originalUsername = 'new.reader'; wrapper.vm.userData.username = ''; await wrapper.vm.submitForm();
        expect(updateMe.mock.calls[2][0].formData.username).toBeNull();
    });
});
