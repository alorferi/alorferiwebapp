export function verificationReturn(value) {
    return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && ![...value].some(character => character.charCodeAt(0) < 32) && !value.startsWith('/verify-email') ? value : '/';
}

// Share a status check between navigation and the recovery screen. Never
// treat a failed request as confirmation of an email requirement.
const checks = new WeakMap();

export function sessionStatus(stores) {
    const token = stores.auth.access_token;
    let state = checks.get(stores.user);
    if (!state || state.token !== token) {
        state = { token, checked: false, retryAt: 0, pending: null };
        checks.set(stores.user, state);
    }
    return state;
}

export function refreshSession(stores) {
    const state = sessionStatus(stores);
    if (state.pending) return state.pending;
    state.checked = false;
    state.pending = stores.user.fetchMe().then(() => {
        state.checked = true;
        state.retryAt = 0;
    }).catch(error => {
        if (error.response?.status === 429) {
            const seconds = Number(error.response.headers?.['retry-after']);
            state.retryAt = Date.now() + (seconds > 0 ? seconds : 60) * 1000;
        }
        throw error;
    }).finally(() => { state.pending = null; });
    return state.pending;
}

export function installEmailVerification(api, router, stores) {
    router.beforeEach(async to => {
        if (!stores.auth.isLoggedIn || ['verify-email', 'login', 'register', 'login-with-otc-to-reset-password', 'reset-password'].includes(to.name)) return;
        const status = sessionStatus(stores);
        if (!status.checked) {
            const recovery = { name: 'verify-email', query: { from: verificationReturn(to.fullPath), check: '1' } };
            if (status.retryAt > Date.now()) return recovery;
            const token = stores.auth.access_token;
            try {
                await refreshSession(stores);
                if (token !== stores.auth.access_token) return false;
            } catch (error) {
                if (token !== stores.auth.access_token) return false;
                if (error.response?.status === 401) {
                    await stores.auth.logout();
                    if (to.meta?.publicProfile) return;
                    return { name: 'login', query: { from: to.fullPath } };
                }
                return recovery;
            }
        }
        if (stores.user.activeUser?.requires_email_verification) return { name: 'verify-email', query: { from: verificationReturn(to.fullPath) } };
    });
    return api.interceptors.response.use(response => response, error => {
        const currentToken = stores.auth.access_token;
        const authorization = error.config?.headers?.get?.('Authorization') ?? error.config?.headers?.Authorization;
        if (error.response?.status === 403 && error.response.data?.status === 'EMAIL_VERIFICATION_REQUIRED' && currentToken && authorization === 'Bearer ' + currentToken) {
            if (stores.user.activeUser) stores.user.setActiveUser({ ...stores.user.activeUser, requires_email_verification: true });
            if (router.currentRoute.value.name !== 'verify-email') void router.replace({ name: 'verify-email', query: { from: verificationReturn(router.currentRoute.value.fullPath) } });
        }
        return Promise.reject(error);
    });
}
