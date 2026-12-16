import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

vi.mock('../src/api', () => ({ default: { get: vi.fn() } }));

const metadata = {
    title: 'বইঘর | Alor Feri', description: 'বই পড়ুন', canonical: 'https://alorferi.com/books',
    image: 'https://dash.alorferi.com/api/public/libraries/123/image', robots: 'index,follow',
    schema: [{ '@context': 'https://schema.org', '@type': 'Library', name: '</script><script>bad()</script>' }]
};

afterEach(() => { document.head.innerHTML = ''; document.body.innerHTML = ''; vi.resetModules(); vi.clearAllMocks(); });

describe('reader SEO', () => {
    it('resolves the backend independently of the nested dist document root', () => {
        const output = execFileSync('php', ['-r', "require getcwd().'/deploy/profile-shell.php'; $_SERVER['DOCUMENT_ROOT']='/var/www/html/aflsrc/alorferiwebapp/dist'; unset($_SERVER['ALORFERI_BACKEND_ROOT']); echo readerBackendRoot(), \"\\n\"; $_SERVER['ALORFERI_BACKEND_ROOT']='/srv/fixture/alorferibackend'; echo readerBackendRoot();"], { encoding: 'utf8' });
        expect(output.split('\n')).toEqual(['/var/www/html/aflsrc/alorferibackend', '/srv/fixture/alorferibackend']);
    });

    it('replaces stale metadata and JSON-LD safely across library and protected navigation', async () => {
        const { applyReaderMetadata } = await import('../src/readerSeo');
        document.head.innerHTML = '<title>Old</title><meta name="description" content="old"><link rel="canonical" href="https://old.test/"><script type="application/ld+json">{}</script><meta name="viewport" content="width=device-width">';
        applyReaderMetadata(metadata);
        applyReaderMetadata(metadata);
        expect(document.querySelectorAll('title')).toHaveLength(1);
        expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1);
        expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
        expect(document.querySelectorAll('script')).toHaveLength(1);
        expect(JSON.parse(document.querySelector('script').textContent).name).toContain('</script>');
        expect(document.querySelector('meta[name="viewport"]')).not.toBeNull();
        applyReaderMetadata({ ...metadata, canonical: null, schema: [], robots: 'noindex,follow' });
        expect(document.querySelector('link[rel="canonical"]')).toBeNull();
        expect(document.querySelector('meta[property="og:url"]')).toBeNull();
        expect(document.querySelector('script')).toBeNull();
    });

    it('consumes anonymous server bootstrap without another request and ignores the fragment', async () => {
        const api = (await import('../src/api')).default;
        const page = { uri: '/books?tab=about', metadata, status: 200, bootstrap: { kind: 'profile' } };
        const script = document.createElement('script');
        script.id = 'reader-bootstrap'; script.type = 'application/json'; script.textContent = JSON.stringify(page);
        document.body.append(script);
        const { getReaderPage } = await import('../src/readerSeo');
        const route = { fullPath: '/books?tab=about#contact' };
        expect(await getReaderPage(route)).toEqual(page);
        expect(await getReaderPage(route)).toEqual(page);
        expect(api.get).not.toHaveBeenCalled();
        expect(document.getElementById('reader-bootstrap')).toBeNull();
    });

    it('deduplicates navigation requests, never sends authorization, and permits recovery after 503', async () => {
        const api = (await import('../src/api')).default;
        api.get.mockResolvedValueOnce({ data: { status: 503, metadata } }).mockResolvedValueOnce({ data: { status: 200, metadata } });
        const { getReaderPage } = await import('../src/readerSeo');
        const route = { fullPath: '/libraries' };
        const first = getReaderPage(route), second = getReaderPage(route);
        expect(first).toBe(second);
        expect((await first).status).toBe(503);
        expect((await getReaderPage(route)).status).toBe(200);
        expect(api.get).toHaveBeenCalledTimes(2);
        expect(api.get.mock.calls[0][1].headers).toEqual({ Authorization: null });
    });

    it('does not let a slower previous navigation overwrite the current metadata', async () => {
        const api = (await import('../src/api')).default;
        let resolve;
        api.get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        const { installReaderSeo } = await import('../src/readerSeo');
        let before, after;
        installReaderSeo({ beforeEach(fn) { before = fn; }, afterEach(fn) { after = fn; } });
        before();
        const old = after({ name: 'libraries', fullPath: '/libraries', meta: {} }, {});
        before();
        await after({ name: 'library-edit', fullPath: '/libraries/123/edit', meta: { title: 'Edit', requiresAuth: true } }, {});
        resolve({ data: { status: 200, metadata } });
        await old;
        expect(document.title).toBe('Edit | Alor Feri');
        expect(document.querySelector('meta[name="robots"]').content).toBe('noindex,follow');
    });

    it('renders the PHP adapter document with one head, visible content and inert escaped bootstrap', () => {
        const page = { status: 200, metadata, bootstrap: { kind: 'profile', profile: { name: '</script><script>bad()</script>' } },
            head: '<title>বইঘর | Alor Feri</title><meta name="description" content="Books"><link rel="canonical" href="https://alorferi.com/books">',
            html: '<main><h1>বইঘর</h1><a href="/libraries">পাঠাগার</a></main>' };
        const html = readFileSync('index.html', 'utf8').replace('</head>', '<meta name="description" content="stale"></head>');
        const rendered = execFileSync('php', ['-r', "require getcwd().'/deploy/profile-shell.php'; $fixture=json_decode(stream_get_contents(STDIN),true); echo readerDocument($fixture['html'],$fixture['page'],'/books');"], {
            input: JSON.stringify({ html, page }), encoding: 'utf8'
        });
        const document = new DOMParser().parseFromString(rendered, 'text/html');
        expect(document.querySelectorAll('title')).toHaveLength(1);
        expect(document.querySelectorAll('meta[name="description"]')).toHaveLength(1);
        expect(document.querySelector('#app-root h1').textContent).toBe('বইঘর');
        expect(document.querySelector('script[type="module"]').getAttribute('src')).toBe('/src/main.js');
        expect(JSON.parse(document.getElementById('reader-bootstrap').textContent).bootstrap.profile.name).toContain('</script>');
        expect(document.querySelectorAll('script')).toHaveLength(2);
    });
});
