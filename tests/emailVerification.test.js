import { describe, expect, it, vi } from 'vitest';
import { installEmailVerification, verificationReturn } from '@/auth/emailVerification';

function fixture(required = true) {
    const router = { beforeEach: vi.fn(), currentRoute: { value: { name: 'home', fullPath: '/libraries/one' } }, replace: vi.fn() };
    const api = { interceptors: { response: { use: vi.fn() } } };
    const stores = {
        auth: { isLoggedIn: true, access_token: 'token', logout: vi.fn() },
        user: { activeUser: { requires_email_verification: required }, fetchMe: vi.fn().mockResolvedValue(), setActiveUser: vi.fn() }
    };
    installEmailVerification(api, router, stores);
    return { router, stores, guard: router.beforeEach.mock.calls[0][0], reject: api.interceptors.response.use.mock.calls[0][1] };
}

describe('email verification access', () => {
    it('refreshes existing sessions before routing and preserves the requested destination', async () => {
        const { guard, stores } = fixture();
        expect(await guard({ name: 'libraries', fullPath: '/libraries?term=books' })).toEqual({ name: 'verify-email', query: { from: '/libraries?term=books' } });
        expect(stores.user.fetchMe).toHaveBeenCalledOnce();
        await guard({ name: 'users', fullPath: '/users' });
        expect(stores.user.fetchMe).toHaveBeenCalledOnce();
    });
    it('permits the verifier and recovery routes and unlocks after server verification', async () => {
        const { guard, stores } = fixture();
        expect(await guard({ name: 'verify-email' })).toBeUndefined();
        expect(await guard({ name: 'reset-password' })).toBeUndefined();
        stores.user.activeUser.requires_email_verification = false;
        expect(await guard({ name: 'home', fullPath: '/' })).toBeUndefined();
    });
    it('redirects denied protected requests without losing the login session', async () => {
        const { reject, router, stores } = fixture(false);
        const error = { response: { status: 403, data: { status: 'EMAIL_VERIFICATION_REQUIRED' } }, config: { headers: { Authorization: 'Bearer token' } } };
        await expect(reject(error)).rejects.toBe(error);
        expect(router.replace).toHaveBeenCalledWith({ name: 'verify-email', query: { from: '/libraries/one' } });
        expect(stores.auth.logout).not.toHaveBeenCalled();
        expect(stores.user.setActiveUser).toHaveBeenCalledWith({ requires_email_verification: true });
    });
    it('ignores old-session and unrelated forbidden responses', async () => {
        const { reject, router } = fixture();
        for (const [status, token] of [['EMAIL_VERIFICATION_REQUIRED', 'old-token'], ['FORBIDDEN', 'token']]) {
            const error = { response: { status: 403, data: { status } }, config: { headers: { Authorization: 'Bearer ' + token } } };
            await expect(reject(error)).rejects.toBe(error);
        }
        expect(router.replace).not.toHaveBeenCalled();
    });
    it('shares concurrent checks and honors the retry window without logging out', async () => {
        const { guard, stores } = fixture(false);
        stores.user.fetchMe.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '5' } } });
        const route = { name: 'home', fullPath: '/' };
        const results = await Promise.all([guard(route), guard(route)]);
        expect(results[0].query.check).toBe('1');
        expect(await guard(route)).toEqual(results[0]);
        expect(stores.user.fetchMe).toHaveBeenCalledOnce();
        expect(stores.auth.logout).not.toHaveBeenCalled();
        stores.auth.access_token = 'different';
        expect(await guard(route)).toBeUndefined();
        expect(stores.user.fetchMe).toHaveBeenCalledTimes(2);
    });
    it('provides a retry screen when the initial status check is offline', async () => {
        const { guard, stores } = fixture();
        stores.user.fetchMe.mockRejectedValueOnce(new Error('offline'));
        expect(await guard({ name: 'home', fullPath: '/' })).toEqual({ name: 'verify-email', query: { from: '/', check: '1' } });
    });
    it('allows only internal return paths and avoids verification loops', () => {
        for (const path of ['https://evil.test', '//evil.test', '/\\evil.test', '/verify-email?from=/', '/\nnext', null]) expect(verificationReturn(path)).toBe('/');
        expect(verificationReturn('/libraries/one?tab=books')).toBe('/libraries/one?tab=books');
    });
});
