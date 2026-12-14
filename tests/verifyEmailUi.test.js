import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import VerifyEmail from '@/views/auth/VerifyEmail.vue';

afterEach(() => { vi.useRealTimers(); });
function screen(overrides = {}, locale = 'bn', check = undefined, fetchMe = vi.fn().mockResolvedValue()) {
    const user = { id: 'reader', email: null, requires_email_verification: true, ...overrides };
    const stores = { user: { activeUser: user, fetchMe, setActiveUser: vi.fn() }, auth: { logout: vi.fn().mockResolvedValue() } };
    const axios = { post: vi.fn() };
    const router = { replace: vi.fn().mockResolvedValue() };
    const wrapper = mount(VerifyEmail, { global: { stubs: { RouterLink: true }, mocks: { $stores: stores, $axios: axios, $router: router, $route: { query: { check, from: '/libraries/one' } }, $i18n: { locale }, $apiServerBaseUrl: 'https://api.example.test' } } });
    return { wrapper, stores, axios, router };
}
describe('email verification screen', () => {
    it.each(['bn', 'en'])('shows verified state without asking for verification again (%s)', async locale => {
        const { wrapper, axios } = screen({ email: 'reader@example.test', email_verified_at: '2026-12-11T00:00:00Z', requires_email_verification: false }, locale);
        await flushPromises();
        expect(wrapper.find('form').exists()).toBe(false);
        expect(wrapper.text()).toContain(locale === 'bn' ? 'যাচাই করা' : 'Verified');
        expect(wrapper.text()).not.toContain(locale === 'bn' ? 'ইমেইল যাচাই করুন' : 'Verify your email');
        await wrapper.findAll('button').find(button => button.text() === (locale === 'bn' ? 'পরিবর্তন করুন' : 'Change')).trigger('click');
        await wrapper.get('input').setValue(' Reader@Example.test ');
        expect(wrapper.get('form button').attributes('disabled')).toBeDefined();
        await wrapper.get('form').trigger('submit');
        expect(axios.post).not.toHaveBeenCalled();
        await wrapper.get('input').setValue('new@example.test');
        expect(wrapper.get('form button').attributes('disabled')).toBeUndefined();
        await wrapper.findAll('button').find(button => button.text() === (locale === 'bn' ? 'বাতিল' : 'Cancel')).trigger('click');
        expect(wrapper.find('form').exists()).toBe(false);
        expect(wrapper.text()).toContain('reader@example.test');
        wrapper.unmount();
    });
    it('recovers a throttled session without prompting for email or submitting a code', async () => {
        vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
        const fetchMe = vi.fn().mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '3' } } }).mockResolvedValue();
        const { wrapper, stores, axios, router } = screen({ requires_email_verification: false }, 'en', '1', fetchMe);
        await flushPromises();
        expect(wrapper.text()).toContain('Retrying automatically in 3 seconds');
        expect(wrapper.text()).not.toContain('Verify your email');
        expect(wrapper.find('form').exists()).toBe(false);
        await vi.advanceTimersByTimeAsync(2000);
        expect(fetchMe).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(1000);
        expect(fetchMe).toHaveBeenCalledTimes(2);
        expect(router.replace).toHaveBeenCalledWith('/libraries/one');
        expect(stores.auth.logout).not.toHaveBeenCalled();
        expect(axios.post).not.toHaveBeenCalled();
        wrapper.unmount();
    });
    it('sends a code, prevents early resends and completes the original navigation', async () => {
        const { wrapper, axios, stores, router } = screen();
        await flushPromises();
        axios.post.mockResolvedValueOnce({ data: { data: { email: 'reader@example.test', challenge_id: 'challenge', resend_after_in_seconds: 60, otc_expired_after_in_seconds: 300 } } });
        await wrapper.get('input[type=email]').setValue('reader@example.test');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(axios.post.mock.calls[0][1]).toEqual({ email: 'reader@example.test' });
        expect(wrapper.findAll('button').find(button => button.text().includes('(60s)')).attributes('disabled')).toBeDefined();
        await wrapper.get('input[inputmode=numeric]').setValue('123456');
        axios.post.mockResolvedValueOnce({ data: { data: { attributes: { email: 'reader@example.test', requires_email_verification: false } } } });
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(axios.post.mock.calls[1][1]).toEqual({ challenge_id: 'challenge', code: '123456' });
        expect(stores.user.setActiveUser).toHaveBeenCalledWith({ email: 'reader@example.test', requires_email_verification: false });
        expect(router.replace).toHaveBeenCalledWith('/libraries/one');
        wrapper.unmount();
    });
    it('keeps the screen usable after a delivery error and supports logout', async () => {
        const { wrapper, axios, stores, router } = screen();
        await flushPromises();
        axios.post.mockRejectedValueOnce({ response: { status: 422, data: { errors: { email: ['ইমেইলটি ব্যবহার হচ্ছে।'] } } } });
        await wrapper.get('input[type=email]').setValue('reader@example.test');
        await wrapper.get('form').trigger('submit'); await flushPromises();
        expect(wrapper.get('[role=alert]').text()).toContain('ইমেইলটি ব্যবহার হচ্ছে।');
        expect(wrapper.get('input[type=email]').attributes('disabled')).toBeUndefined();
        await wrapper.findAll('button').find(button => button.text() === 'লগআউট').trigger('click'); await flushPromises();
        expect(stores.auth.logout).toHaveBeenCalledOnce();
        expect(router.replace).toHaveBeenCalledWith({ name: 'login' });
        wrapper.unmount();
    });
});
