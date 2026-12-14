export function verificationReturn(value) {
    return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') && ![...value].some(character => character.charCodeAt(0) < 32) && !value.startsWith('/verify-email') ? value : '/';
}

export function installEmailVerification(api, router, stores) {
    let checkedToken = null;
    router.beforeEach(async to => {
        if (!stores.auth.isLoggedIn || ['verify-email', 'login', 'register', 'login-with-otc-to-reset-password', 'reset-password'].includes(to.name)) return;
        if (checkedToken !== stores.auth.access_token) {
            const token = stores.auth.access_token;
            try {
                await stores.user.fetchMe();
                if (token !== stores.auth.access_token) return false;
                checkedToken = token;
            } catch (error) {
                if (error.response?.status === 401) {
                    await stores.auth.logout();
                    if (to.meta?.publicProfile) return;
                    return { name: 'login', query: { from: to.fullPath } };
                }
                return { name: 'verify-email', query: { from: verificationReturn(to.fullPath), check: '1' } };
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
