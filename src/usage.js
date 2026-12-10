import { watch } from 'vue';
import api from './api';
import { apiBaseUrl } from './config/runtime';

export function trackSocialWebUsage(auth, router) {
    const pending = new Set();
    const record = async () => {
        const token = auth.access_token;
        if (!token || pending.has(token) || document.visibilityState !== 'visible' || !navigator.onLine) return;

        pending.add(token);
        try {
            await api.post(`${apiBaseUrl}/api/usage/social-web`, null, {
                headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
                timeout: 5000,
            });
        } catch {
            // Retry on the next visible visit or when the connection returns.
        } finally {
            pending.delete(token);
        }
    };

    watch(() => auth.access_token, record, { immediate: true });
    router.afterEach((to, from, failure) => { if (!failure) record(); });
    window.addEventListener('pageshow', event => { if (event.persisted) record(); });
    window.addEventListener('online', record);
    document.addEventListener('visibilitychange', record);
}
