import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import LibraryAbout from '@/views/library/LibraryAbout.vue';
import { aboutText, addressText, clockTime, foundedDate, mapUrl, websiteUrl } from '@/views/library/aboutPresentation';
const wrappers = [];
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()); vi.restoreAllMocks(); });
function screen(record = {}, { standalone = false, locale = 'en', memberLibrary = 'library-one' } = {}) {
    const library = { id: 'library-one', name: 'Neighbourhood library', about: 'Our introduction.', total_books: 0, total_members: 12, total_bookshelves: 3, email: 'library@example.test', mobile: '01712345678', email_verified_at: '2026-12-11', mobile_verified_at: null, address: { house: 'House', village: 'Village', district: { name: 'Dhaka' }, post_code: 1207 }, location: { lat: 23.7, lon: 90.4 }, ...record };
    const fetchLibrary = vi.fn().mockResolvedValue();
    const wrapper = mount(LibraryAbout, { props: standalone ? {} : { library }, global: { stubs: { RouterLink: { props: ['to'], template: '<a :data-route="to.name"><slot /></a>' } }, mocks: { $i18n: { locale }, $apiServerBaseUrl: 'https://api.example.test', $route: { params: { id: 'library-one' } }, $stores: { library: { library, fetchLibrary }, user: { activeUser: { id: 'reader' } }, libraryMember: { myLibraryMembership: { user_id: 'reader', library_id: memberLibrary, roles: [{ permissions: [{ name: 'library_edit' }] }] } } } } } });
    wrappers.push(wrapper);
    return { wrapper, fetchLibrary };
}
describe('Library About', () => {
    it.each(['bn', 'en'])('shows grouped information, real verification status and useful contact actions (%s)', locale => {
        const { wrapper } = screen({}, { locale });
        expect(wrapper.text()).toContain(aboutText[locale].story);
        expect(wrapper.get('.library-about-contact:nth-child(2) .library-about-verified').text()).toContain('✓');
        expect(wrapper.find('.library-about-contact:first-child .library-about-verified').exists()).toBe(false);
        expect(wrapper.get('a[href^="tel:"]').attributes('href')).toBe('tel:01712345678');
        expect(wrapper.get('a[href^="mailto:"]').attributes('href')).toBe('mailto:library%40example.test');
        expect(wrapper.get('a[href*="maps/search"]').attributes('rel')).toContain('noopener');
        expect(wrapper.find('.library-about-stats').exists()).toBe(false);
        expect(wrapper.get('.library-about-facts dd').text()).toBe(locale === 'bn' ? '৩' : '3');
        expect(wrapper.get('.library-about-qr').attributes('src')).toMatch(/^data:image/);
        expect(wrapper.text()).toContain('House, Village, Dhaka · 1207');
        expect(wrapper.find('h1').exists()).toBe(false); // The surrounding library page already has its identity.
    });
    it.each(['bn', 'en'])('localizes zero book counts in the standalone header (%s)', async locale => {
        const { wrapper } = screen({}, { locale, standalone: true });
        await flushPromises();
        expect(wrapper.get('.library-about-stats dd').text()).toBe(locale === 'bn' ? '০' : '0');
    });
    it('expands the QR code and hides sharing for restricted libraries', async () => {
        const { wrapper } = screen();
        await wrapper.get('.library-qr-toggle').trigger('click');
        expect(wrapper.get('.library-about-qr').attributes('width')).toBe('294');
        for (const key of ['locked_at', 'made_private_at']) {
            expect(screen({ [key]: '2026-01-01' }).wrapper.find('#library-share-link').exists()).toBe(false);
        }
    });
    it('keeps the full introduction available without executing HTML', async () => {
        const about = '<script>window.injected = true</script>\n' + 'Full introduction. '.repeat(100);
        const { wrapper } = screen({ about });
        expect(wrapper.find('script').exists()).toBe(false);
        expect(wrapper.get('#library-about-story').element.textContent).toBe(about);
        const button = wrapper.get('.library-about-text-button');
        expect(button.attributes('aria-expanded')).toBe('false');
        await button.trigger('click');
        expect(button.attributes('aria-expanded')).toBe('true');
        expect(wrapper.get('#library-about-story').classes()).not.toContain('is-collapsed');
    });
    it('handles empty details and unsafe links without misleading verified badges', () => {
        const { wrapper } = screen({ about: null, email: null, mobile: '', email_verified_at: 'old', mobile_verified_at: 'old', location: null, web_site_url: 'javascript:alert(1)' });
        expect(wrapper.text()).toContain('An introduction has not been added yet.');
        expect(wrapper.find('.library-about-contact .library-about-verified').exists()).toBe(false);
        expect(wrapper.find('a[href*="maps"]').exists()).toBe(false);
        expect(wrapper.find('a[href^="javascript:"]').exists()).toBe(false);
        expect(wrapper.text()).toContain('javascript:alert(1)');
    });
    it('fetches direct visits, shows a retry after failure, and scopes edit permission to the requested library', async () => {
        const { wrapper, fetchLibrary } = screen({}, { standalone: true, memberLibrary: 'other-library' });
        await flushPromises();
        expect(fetchLibrary).toHaveBeenCalledWith('library-one');
        expect(wrapper.get('h1').text()).toBe('Neighbourhood library');
        expect(wrapper.find('[data-route="library-edit"]').exists()).toBe(false);
        fetchLibrary.mockRejectedValueOnce(new Error('offline'));
        await wrapper.vm.load();
        expect(wrapper.get('[role=alert]').text()).toContain('could not be loaded');
        await wrapper.get('[role=alert] button').trigger('click'); await flushPromises();
        expect(wrapper.get('h1').text()).toBe('Neighbourhood library');
    });
    it('provides a selected link fallback if clipboard access fails', async () => {
        const { wrapper } = screen();
        vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
        await wrapper.get('.library-sharing .library-about-button').trigger('click'); await flushPromises();
        expect(wrapper.get('[role=status]').text()).toContain('selected');
        expect(wrapper.get('#library-share-link').element.value).toContain('/libraries/library-one');
        vi.unstubAllGlobals();
    });
});
describe('Library About presentation', () => {
    it('uses safe external destinations', () => {
        for (const raw of ['javascript:alert(1)', '//evil.test', 'data:text/html,hello', 'https://user:pass@example.test']) expect(websiteUrl(raw)).toBeNull();
        expect(websiteUrl('library.example.test')).toBe('https://library.example.test/');
        expect(mapUrl({ lat: 0, lon: 0 })).toContain('0%2C0');
        expect(mapUrl({ lat: '', lon: '' })).toBeNull();
        expect(mapUrl({ lat: 91, lon: 0 })).toBeNull();
    });
    it('formats wall-clock hours, off days and founding dates without browser-timezone conversion', () => {
        expect(clockTime('09:30:00', 'en')).toMatch(/9:30/);
        expect(clockTime('29:30:00', 'en')).toBeNull();
        expect(foundedDate('2010-01-01T00:00:00Z', 'en')).toContain('1');
        expect(foundedDate('invalid', 'en')).toBeNull();
        expect(addressText(null)).toBe('');
    });
});
