import api from './api';
import { apiBaseUrl } from './config/runtime';

let current;
let navigation = 0;
export const readerUri = route => route.fullPath.split('#')[0];
export function invalidateReaderPage() { current = undefined; }

export function applyReaderMetadata(metadata) {
    document.head.querySelectorAll('title, meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"], link[rel="canonical"], script[data-reader-seo], script[type="application/ld+json"]').forEach(tag => tag.remove());
    document.title = metadata.title;
    const meta = (key, value, property = false) => {
        const tag = document.createElement('meta');
        tag.setAttribute(property ? 'property' : 'name', key);
        tag.content = String(value);
        document.head.append(tag);
    };
    meta('description', metadata.description);
    meta('robots', metadata.robots);
    if (metadata.canonical) {
        const link = document.createElement('link');
        link.rel = 'canonical';
        link.href = metadata.canonical;
        document.head.append(link);
        meta('og:url', metadata.canonical, true);
    }
    for (const [key, value] of Object.entries({ title: metadata.title, description: metadata.description, image: metadata.image })) {
        meta('og:' + key, value, true);
        meta('twitter:' + key, value);
    }
    meta('og:type', metadata.type || 'website', true);
    meta('og:site_name', 'Alor Feri', true);
    meta('og:locale', 'bn_BD', true);
    meta('twitter:card', 'summary');
    for (const schema of metadata.schema || []) {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.dataset.readerSeo = '';
        script.textContent = JSON.stringify(schema);
        document.head.append(script);
    }
}

export function getReaderPage(route) {
    const uri = readerUri(route);
    if (current?.uri === uri) return current.promise;
    const element = document.getElementById('reader-bootstrap');
    let initial;
    if (element) {
        try { initial = JSON.parse(element.textContent); } catch { /* Fetch a fresh anonymous page. */ }
        element.remove();
    }
    const promise = initial?.uri === uri ? Promise.resolve(initial) : api.get(apiBaseUrl + '/api/public/reader-page', {
        params: { path: uri }, headers: { Authorization: null }, timeout: 10000
    }).then(response => response.data).catch(error => {
        if (error.response?.data?.metadata) return error.response.data;
        if (current?.promise === promise) current = undefined;
        throw error;
    }).then(page => {
        if (page.status >= 500 && current?.promise === promise) current = undefined;
        return page;
    });
    current = { uri, promise };
    return promise;
}

export function installReaderSeo(router) {
    router.beforeEach(() => { navigation++; current = undefined; });
    router.afterEach(async (route, from, failure) => {
        if (failure) return;
        const sequence = navigation;
        const fallback = { title: (route.meta.title || 'Alor Feri') + (route.meta.title ? ' | Alor Feri' : ''),
            description: 'আলোর ফেরী — পাঠাগারভিত্তিক সামাজিক নেটওয়ার্ক', robots: 'noindex,follow',
            canonical: null, image: apiBaseUrl + '/images/defaults/logo_large.png', schema: [] };
        if (route.name !== 'home' && route.name !== 'libraries' && !route.meta.publicProfile) {
            applyReaderMetadata(fallback);
            return;
        }
        try {
            const page = await getReaderPage(route);
            if (sequence === navigation) applyReaderMetadata(page.metadata);
        } catch {
            if (sequence === navigation) applyReaderMetadata(fallback);
        }
    });
}
