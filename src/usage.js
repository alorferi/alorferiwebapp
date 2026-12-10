import { watch } from 'vue';
import api from './api';
import { apiBaseUrl } from './config/runtime';

const interactionInterval = 60_000;

export function trackSocialWebUsage(auth, router) {
    const pending = new Set();
    let lastToken;
    let lastAttempt = -Infinity;
    let lastActivity = -Infinity;

    const record = async (interaction = false) => {
        const token = auth.access_token;
        if (!token || document.visibilityState !== 'visible') return;

        if (token !== lastToken) {
            lastToken = token;
            lastAttempt = -Infinity;
        }
        lastActivity = performance.now();
        if (!navigator.onLine || pending.has(token) || (interaction && lastActivity - lastAttempt < interactionInterval)) return;

        lastAttempt = lastActivity;
        pending.add(token);
        try {
            await api.post(`${apiBaseUrl}/api/usage/social-web`, { track_visit: true }, {
                headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
                timeout: 5000,
            });
        } catch {
            // Retry on the next visible visit or when the connection returns.
        } finally {
            pending.delete(token);
        }
    };

    watch(() => auth.access_token, () => record(), { immediate: true });
    router.afterEach((to, from, failure) => { if (!failure) record(); });
    window.addEventListener('pageshow', event => { if (event.persisted) record(); });
    window.addEventListener('online', () => {
        if (auth.access_token === lastToken && performance.now() - lastActivity < interactionInterval) record();
    });
    document.addEventListener('visibilitychange', () => record());
    for (const eventName of ['pointerdown', 'click', 'keydown', 'wheel', 'touchmove']) {
        window.addEventListener(eventName, event => { if (event.isTrusted) record(true); }, { capture: true, passive: true });
    }
}
