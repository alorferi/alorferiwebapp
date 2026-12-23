import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import Option from '@/views/post/PostLibraryLocationOption.vue';

const wrappers = [];
afterEach(() => wrappers.splice(0).forEach(wrapper => wrapper.unmount()));
function option(library, locale = 'en', thisLibrary = false) {
    const wrapper = mount(Option, {
        props: { library, thisLibrary },
        global: { mocks: { $stores: { language: { activeLanguage: locale } }, getApiUrl: path => 'https://api.example.test' + path } }
    });
    wrappers.push(wrapper);
    return wrapper;
}
describe('library location row logo', () => {
    it('loads a complete API image URL without prepending another origin', () => {
        const wrapper = option({ name: 'Library', image_url: 'https://api.example.test/api/public/libraries/id/image' });
        expect(wrapper.get('img').attributes('src')).toBe('https://api.example.test/api/public/libraries/id/image');
    });
    it('resolves relative logos and restores the logo after an earlier load failure', async () => {
        const wrapper = option({ name: 'Library', logo_url: '/logo.png' });
        expect(wrapper.get('img').attributes('src')).toBe('https://api.example.test/logo.png');
        await wrapper.get('img').trigger('error');
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.get('[data-library-icon]').attributes('viewBox')).toBe('0 0 24 24');
        await wrapper.setProps({ library: { name: 'Library', image_url: 'https://cdn.example.test/new.png' } });
        expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.test/new.png');
    });
    it.each(['en', 'bn'])('keeps a visible fallback and a compact context label without a separate heading (%s)', locale => {
        const wrapper = option({ name: 'Library' }, locale, true);
        expect(wrapper.get('[data-library-icon]').exists()).toBe(true);
        expect(wrapper.get('[data-this-library]').text()).toBe(locale === 'bn' ? '(এই পাঠাগার)' : '(This library)');
        expect(wrapper.find('h3').exists()).toBe(false);
    });
});
