export const aboutText = {
    bn: { eyebrow: 'পাঠাগারের পরিচিতি', home: 'হোম', about: 'পরিচিতি', edit: 'সম্পাদনা করুন', verifiedLibrary: 'যাচাইকৃত পাঠাগার', verified: 'যাচাই করা', story: 'এই পাঠাগার সম্পর্কে', noStory: 'পাঠাগারের পরিচিতি এখনো যোগ করা হয়নি।', addStory: 'পরিচিতি যোগ করুন', contact: 'যোগাযোগ', mobile: 'মোবাইল', phone: 'ফোন', email: 'ইমেইল', website: 'ওয়েবসাইট', location: 'ঠিকানা ও অবস্থান', noAddress: 'ঠিকানা দেওয়া হয়নি', map: 'ম্যাপে দেখুন', schedule: 'সময়সূচি', opening: 'খোলার সময়', closing: 'বন্ধের সময়', offDays: 'সাপ্তাহিক বন্ধ', timezone: 'সময় অঞ্চল', visitHint: 'যাওয়ার আগে পাঠাগারের সঙ্গে যোগাযোগ করে সময় নিশ্চিত করতে পারেন।', details: 'অন্যান্য তথ্য', founded: 'প্রতিষ্ঠার তারিখ', registration: 'সরকারি নিবন্ধন নং', postCode: 'পোস্ট কোড', newspapers: 'সংবাদপত্র', books: 'বই', members: 'সদস্য', shelves: 'বইয়ের তাক', empty: 'তথ্য দেওয়া হয়নি', share: 'পাঠাগারটি শেয়ার করুন', scan: 'কিউআর কোড স্ক্যান করে মোবাইলে খুলুন।', qr: 'পাঠাগারের কিউআর কোড বড় করে দেখুন', qrError: 'কিউআর কোড দেখা যাচ্ছে না। নিচের লিংক ব্যবহার করুন।', link: 'পাঠাগারের লিংক', copy: 'লিংক কপি করুন', copied: 'লিংক কপি হয়েছে।', copyFallback: 'লিংকটি নির্বাচন করা হয়েছে। কপি করে নিতে পারেন।', more: 'পুরো পরিচিতি পড়ুন', less: 'সংক্ষিপ্ত করুন', retry: 'আবার চেষ্টা করুন', error: 'পাঠাগারের তথ্য আনা যায়নি। আবার চেষ্টা করুন।', loading: 'পাঠাগারের তথ্য আসছে…', days: ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'] },
    en: { eyebrow: 'LIBRARY PROFILE', home: 'Home', about: 'About', edit: 'Edit library', verifiedLibrary: 'Verified library', verified: 'Verified', story: 'About this library', noStory: 'An introduction has not been added yet.', addStory: 'Add an introduction', contact: 'Get in touch', mobile: 'Mobile', phone: 'Phone', email: 'Email', website: 'Website', location: 'Address & location', noAddress: 'Address not provided', map: 'View on map', schedule: 'Visiting hours', opening: 'Opens at', closing: 'Closes at', offDays: 'Closed on', timezone: 'Time zone', visitHint: 'Contact the library before visiting to confirm its opening hours.', details: 'Library details', founded: 'Founded on', registration: 'Registration number', postCode: 'Post code', newspapers: 'Newspapers', books: 'Books', members: 'Members', shelves: 'Bookshelves', empty: 'Not provided', share: 'Share this library', scan: 'Scan the QR code to open on your phone.', qr: 'View the library QR code at full size', qrError: 'The QR code could not be loaded. Use the link below.', link: 'Library link', copy: 'Copy link', copied: 'Link copied.', copyFallback: 'The link is selected. You can copy it.', more: 'Read the full introduction', less: 'Show less', retry: 'Try again', error: 'The library could not be loaded. Please try again.', loading: 'Loading library information…', days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] }
};

export function websiteUrl(value) {
    const raw = value?.trim();
    if (!raw) return null;
    const candidate = /^https?:\/\//i.test(raw) ? raw : /^[\w-]+(?:\.[\w-]+)+(?:[/:?#]|$)/.test(raw) ? 'https://' + raw : null;
    if (!candidate) return null;
    try { const url = new URL(candidate); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}
export function phoneUrl(value) { return value && /^[+\d\s().-]+(?:#[1-9])?$/.test(value) ? 'tel:' + value.split('#')[0].replace(/[^\d+]/g, '') : null; }
export function emailUrl(value) { return value && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value) ? 'mailto:' + encodeURIComponent(value) : null; }
export function mapUrl(location) {
    if (location?.lat == null || location?.lon == null || location.lat === '' || location.lon === '') return null;
    const lat = Number(location.lat), lon = Number(location.lon);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${lat},${lon}`) : null;
}
export function addressText(address) {
    if (!address) return '';
    const parts = [address.house, address.road, address.village, address.police_station?.name, address.district?.name].filter(value => value != null && String(value).trim());
    return parts.join(', ') + (address.post_code ? ' · ' + address.post_code : '');
}
export function clockTime(value, locale) {
    const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value || '');
    if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
    return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, Number(match[1]), Number(match[2]))));
}
export function foundedDate(value, locale) {
    const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '');
    if (!date) return null;
    const parsed = new Date(Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3])));
    return Number.isNaN(parsed.getTime()) ? null : new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(parsed);
}

export function libraryFacts(record, locale, includeShelves = true) {
    const copy = aboutText[locale] || aboutText.en;
    const number = value => value == null || value === '' ? '—' : new Intl.NumberFormat(locale).format(Number(value));
    return [
        ...(includeShelves ? [{ label: copy.shelves, value: number(record.total_bookshelves) }] : []),
        { label: copy.founded, value: foundedDate(record.founded_at, locale) },
        { label: copy.registration, value: record.govt_reg_no },
        { label: copy.postCode, value: record.address?.post_code },
        { label: copy.newspapers, value: record.total_news_papers == null ? null : number(record.total_news_papers) }
    ];
}
