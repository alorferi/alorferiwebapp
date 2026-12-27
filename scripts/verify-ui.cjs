const fs = require("fs");
const path = require("path");
const cp = require("child_process");
const assert = require("assert/strict");

const os = require("os");
const base = process.argv[2] || "http://127.0.0.1:8080";
const output = process.argv[3] || path.join(os.tmpdir(), "alorferi-ui-results.json");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "alorferi-chrome-"));
const chromeBin =
    process.env.CHROME_BIN ||
    [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/usr/bin/google-chrome",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ].find((p) => fs.existsSync(p));
if (!chromeBin) throw new Error("Install Chrome or set CHROME_BIN.");
const chrome = cp.spawn(
    chromeBin,
    [
        "--headless=new",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-sync",
        "--remote-debugging-port=0",
        "--remote-debugging-address=127.0.0.1",
        "--user-data-dir=" + profile,
        "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] }
);
let chromeErrors = "";
chrome.stderr.on("data", (x) => (chromeErrors += x));
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
let socket;
const results = [];
const errors = [];
const warnings = [];
const requests = [];
const redirects = [];
const courseImageRequests = [];
let canceledInterceptions = 0;
const company = {
    about: "https://about.alorferi.com/",
    careers: "https://about.alorferi.com/careers",
    contact: "https://about.alorferi.com/contact",
    products: "https://about.alorferi.com/products",
    googlePlay: "https://play.google.com/store/apps/details?id=com.provatsoft.alorferi",
};
let scenario = { login: "ok", profile: "ok", registration: "ok" };
let requestStart = 0;
const heldProfiles = [];
const heldPostPages = [];
const heldSocial = [];
const fixturePassword = "Reader-Test-Only-92";
const user = {
    surname: "Fixture",
    nickname: "",
    gender: "o",
    dob: "1990-01-01",
    id: 987654,
    first_name: "Recovery",
    last_name: "Fixture",
    name: "Recovery Fixture",
    username: "recovery-fixture",
    photo_url: null,
    cover_photo_url: null,
};
const fixtureLibrary = {
    id: 765432,
    can_post_to_wall: true,
    name: "Cleanup Fixture Library",
    unique_name: "cleanup-fixture-library",
    about: "A library kept working after unused-file cleanup.",
    email: "library@example.test",
    phone: "",
    mobile: "",
    post_code: "",
    founded_at: "2020-01-01",
    govt_reg_no: "",
    total_books: 1,
    total_members: 1,
    total_regular_news_papers: 0,
    total_regular_magazines: 0,
    opening_time_at: "09:00",
    closing_time_at: "17:00",
    logo_url: null,
    address: { house: "", village: "Fixture Village", police_station: null, district: null, post_code: null },
};
const fixtureReader = { ...user, id: 987655, first_name: "Cleanup", surname: "Reader", name: "Cleanup Reader" };
const fixtureMember = {
    id: 4567,
    library_id: fixtureLibrary.id,
    user_id: user.id,
    first_name: "Cleanup",
    surname: "Member",
    nickname: "",
    photo_url: null,
    member_code: "MEMBER-CLEANUP-1",
    total_reading_books: 0,
    total_has_read_books: 1,
    roles: [],
};
const fixtureCourse = {
    id: 12345,
    title: "Fixture Training",
    slug: "fixture-training",
    image_url: "/fixture-course.png",
    pre_title: "Learn together",
    post_title: "A training course",
    color_background: "#f8f9fa",
    color_title: "#343a40",
    color_subtitle: "#6c757d",
    discount: 0,
    starts_at: "2030-01-01",
    days_and_time: "Saturday 10:00",
    actual_fee: 0,
    list_fee: 0,
    duration: 1,
};
const courseImageSources = [
    "/course-fixtures/relative.png",
    "course-fixtures/relative-no-slash.png",
    "https://media.example.test/course-fixtures/absolute.png",
    null,
    "/course-fixtures/missing.png",
];
const paginated = (data) => ({
    data,
    links: null,
    meta: {
        current_page: 1,
        last_page: 1,
        per_page: 10,
        total: data.length,
        from: data.length ? 1 : null,
        to: data.length,
    },
});
function postPage(source, page, origin, short = false) {
    const owner = Number(source.split("/")[3]) || 10;
    const ids = short ? [[1], [1, 2], [3]][page - 1] : [[1, 2], [2, 3], [4]][page - 1];
    const data = ids.map((n) => ({
        attributes: {
            id: owner * 10 + n,
            user,
            title: source + " post " + n,
            body: short ? "A short discussion." : "Paging fixture discussion.\n".repeat(18),
            postable_type: "App\\Models\\User",
            postable: user,
            created_at: "2026-01-01T10:00:00Z",
            image_url: null,
            comments_data: paginated([]),
            likes_data: paginated([]),
            my_like: null,
        },
    }));
    return {
        data,
        links: { next: page === 1 ? origin + source + "?page=2" : page === 2 ? "?page=3" : null },
        meta: { current_page: page, last_page: 3, per_page: 2, total: short ? 3 : 4 },
    };
}
async function main() {
    let port;
    for (let i = 0; i < 100; i++) {
        try {
            port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0];
            break;
        } catch { /* Retry until Chrome or the page is ready. */ }
        if (chrome.exitCode !== null) throw new Error("Chrome exited: " + chromeErrors.slice(-1500));
        await delay(100);
    }
    if (!port) throw new Error("Chrome debugging port unavailable: " + chromeErrors.slice(-1500));
    const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    const target = targets.find((x) => x.type === "page");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        socket.onopen = resolve;
        socket.onerror = reject;
    });
    let sequence = 0;
    let loadCount = 0;
    const pending = new Map();
    function send(method, params = {}) {
        const id = ++sequence;
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                pending.delete(id);
                reject(new Error("CDP timeout: " + method));
            }, 30000);
            pending.set(id, { resolve, reject, timeout });
            socket.send(JSON.stringify({ id, method, params }));
        });
    }
    async function replyApi(requestId, status, body) {
        try {
            await send("Fetch.fulfillRequest", {
                requestId,
                responseCode: status,
                responseHeaders: [
                    { name: "Content-Type", value: "application/json" },
                    { name: "Access-Control-Allow-Origin", value: new URL(base).origin },
                    {
                        name: "Access-Control-Allow-Headers",
                        value: "authorization,content-type,ot-code,x-requested-with",
                    },
                    { name: "Access-Control-Allow-Methods", value: "GET,POST,PUT,PATCH,DELETE,OPTIONS" },
                ],
                body: status === 204 ? "" : Buffer.from(JSON.stringify(body)).toString("base64"),
            });
        } catch (e) {
            if (!e.message.includes("Invalid InterceptionId.")) throw e;
        }
    }
    socket.onmessage = async (event) => {
        const message = JSON.parse(event.data);
        if (message.method === "Page.loadEventFired") loadCount++;
        if (message.id) {
            const p = pending.get(message.id);
            if (!p) return;
            clearTimeout(p.timeout);
            pending.delete(message.id);
            if (message.error) p.reject(new Error(JSON.stringify(message.error)));
            else p.resolve(message.result);
            return;
        }
        if (message.method === "Runtime.exceptionThrown")
            errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
        if (message.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(message.params.type)) {
            warnings.push(message.params.args.map((a) => a.value || a.description).join(" "));
        }
        if (message.method === "Fetch.requestPaused") {
            const { requestId, request, resourceType } = message.params;
            if (request.method === 'GET' && new URL(request.url).pathname === '/api/libraries/' + fixtureLibrary.id + '/activity-posts') {
                if (scenario.libraryHome?.failRemaining > 0) {
                    scenario.libraryHome.failRemaining--;
                    return await replyApi(requestId, 503, { message: 'Activity fixture failed.' });
                }
                const posts = [1, 2, 3].map(index => {
                    const post = postPage('/api/posts', 1, new URL(request.url).origin, true).data[0];
                    Object.assign(post.attributes, {
                        id: 7654320 + index,
                        title: ['Library announcement', 'A reader visit', 'Library event at this place'][index - 1],
                        body: 'Library Home activity fixture.',
                        postable_type: index === 2 ? 'App\\Models\\User' : 'App\\Models\\Library',
                        postable_id: index === 2 ? user.id : fixtureLibrary.id,
                        postable: index === 2 ? user : fixtureLibrary,
                        location_library: index === 1 ? null : fixtureLibrary
                    });
                    return post;
                });
                return await replyApi(requestId, 200, { data: posts, links: { next: null }, meta: { current_page: 1, last_page: 1, total: 3 } });
            }
            if (scenario.commentReactions) {
                const target = new URL(request.url), state = scenario.commentReactions;
                const types = { '&#x1F44D;': 'like', '&#x2764;': 'love', '&#x1F917;': 'care', '&#x1F62E;': 'wow' };
                const selected = () => state.code ? { id: 'comment-mine', emoji_html_code: state.code, reaction_type: types[state.code], user } : null;
                const other = { type: 'Like', attributes: { id: 'comment-other', emoji_html_code: '&#xe022;', reaction_type: 'love', user: fixtureReader } };
                if (request.method === 'GET' && target.pathname === '/api/posts') {
                    const post = postPage('/api/posts', 1, target.origin, true).data[0];
                    post.attributes.comments_data = { meta: { total: 2 }, data: [1, 2].map(index => ({ type: 'Comment', attributes: {
                        id: 'comment-' + index, body: index === 1 ? 'A reader’s thoughtful comment. পাঠাগারের বই নিয়ে একটি সুন্দর আলোচনা।' : 'Another reader joins the discussion.',
                        created_at: '2026-12-24T00:00:00Z', user: fixtureReader, my_like: index === 1 ? selected() : null,
                        likes_data: { data: [other], meta: { total: index === 1 ? (state.code ? 6 : 5) : 1 } }
                    } })) };
                    return await replyApi(requestId, 200, { data: [post], links: { next: null }, meta: { total: 1 } });
                }
                if (/^\/api\/comments\/comment-1\/likes(?:\/comment-mine)?$/.test(target.pathname) && ['POST', 'DELETE'].includes(request.method)) {
                    if (state.failRemaining > 0) { state.failRemaining--; return await replyApi(requestId, 503, { message: 'Comment reaction failed.' }); }
                    state.code = request.method === 'DELETE' ? null : JSON.parse(request.postData).emoji_html_code;
                    state.writes++;
                    return await replyApi(requestId, 200, { data: selected() ? { type: 'Like', attributes: selected() } : null, meta: { total: state.code ? 6 : 5 } });
                }
                if (request.method === 'GET' && target.pathname === '/api/comments/comment-1/likes') {
                    state.reads++;
                    return await replyApi(requestId, 200, { data: [other, ...(selected() ? [{ type: 'Like', attributes: selected() }] : [])], links: { next: null }, meta: { total: state.code ? 6 : 5 } });
                }
            }
            if (scenario.reactions) {
                const target = new URL(request.url);
                const state = scenario.reactions;
                const types = { '&#x1F44D;': 'like', '&#x2764;': 'love', '&#x1F917;': 'care', '&#x1F62E;': 'wow' };
                const selected = () => state.code ? { id: 899777, emoji_html_code: state.code, reaction_type: types[state.code], user } : null;
                if (request.method === 'GET' && target.pathname === '/api/posts') {
                    const post = postPage('/api/posts', 1, target.origin, true).data[0];
                    Object.assign(post.attributes, { id: 899701, title: 'Reactions demo', body: 'Choose Like, Love, Care or Wow.', my_like: selected(),
                        likes_data: { data: [{ attributes: { id: 899778, emoji_html_code: '&#x2764;', reaction_type: 'love', user: fixtureReader } }], meta: { total: state.code ? 24 : 23 } } });
                    return await replyApi(requestId, 200, { data: [post], links: { next: null }, meta: { current_page: 1, last_page: 1, total: 1 } });
                }
                if (/^\/api\/posts\/899701\/likes(?:\/899777)?$/.test(target.pathname) && ['POST', 'DELETE'].includes(request.method)) {
                    if (state.failRemaining > 0) { state.failRemaining--; return await replyApi(requestId, 503, { message: 'Reaction fixture failed.' }); }
                    const data = request.postData ? JSON.parse(request.postData) : {};
                    state.code = request.method === 'DELETE' ? null : data.emoji_html_code;
                    state.writes = (state.writes || 0) + 1;
                    return await replyApi(requestId, 200, { data: selected() ? { attributes: selected() } : null, meta: { total: state.code ? 24 : 23 } });
                }
            }
            if (scenario.libraryPosting) {
                const target = new URL(request.url);
                if (request.method === 'POST' && target.pathname === '/api/post-library-locations/search') {
                    const input = JSON.parse(request.postData || '{}');
                    (scenario.locationSearchCalls ||= []).push({ input, query: target.search });
                    if (scenario.locationSearchFail > 0) { scenario.locationSearchFail--; return await replyApi(requestId, 503, { message: 'Search fixture failed.' }); }
                    const nearby = input.latitude != null;
                    const options = [
                        { ...fixtureLibrary, id: 765433, name: scenario.longLocationName ? 'অনেক দীর্ঘ নামের একটি পাঠাগার — Location Fixture Library with a long public library name' : 'Location Fixture Library', distance_m: nearby ? 1200 : null },
                        ...(nearby ? [{ ...fixtureLibrary, id: 765434, name: 'Further Library', distance_m: 18000 }, { ...fixtureLibrary, id: 765435, name: 'Distant Library', distance_m: 40000 }] : [])
                    ].filter(item => (!nearby || item.distance_m <= (input.radius_km || 10) * 1000) && (!input.term || item.name.toLowerCase().includes(input.term.toLowerCase())));
                    const image_url = target.origin + '/missing-library-fixture-image.png';
                    return await replyApi(requestId, 200, {
                        preferred_library: input.preferred_library_id ? { attributes: { ...fixtureLibrary, image_url } } : null,
                        data: options.map(attributes => ({ attributes: { ...attributes, image_url } })), meta: { current_page: 1, last_page: 1, total: options.length }
                    });
                }
                if (request.method === 'GET' && target.pathname === '/api/libraries/' + fixtureLibrary.id + '/tagged-posts') {
                    const post = postPage('/api/posts', 1, target.origin, true).data[0];
                    Object.assign(post.attributes, { body: 'A reader tagged this library.', location_library: fixtureLibrary });
                    return await replyApi(requestId, 200, { data: [post], links: { next: null }, meta: { current_page: 1, last_page: 1, total: 1 } });
                }
                const locations = target.pathname === '/api/public/libraries';
                if (request.method === 'GET' && locations) {
                    const item = { ...fixtureLibrary, id: 765433, name: 'Location Fixture Library' };
                    const term = target.searchParams.get('term') || '';
                    return await replyApi(requestId, 200, { data: (!term || item.name.toLowerCase().includes(term.toLowerCase())) ? [{ attributes: item }] : [], meta: { current_page: 1, last_page: 1 } });
                }
            }

            try {
                if (
                    (["XHR", "Fetch"].includes(resourceType) || request.method === "OPTIONS") &&
                    request.url.includes("/api/")
                ) {
                    const pathname = new URL(request.url).pathname;
                    const header = (name) =>
                        Object.entries(request.headers).find(([key]) => key.toLowerCase() === name)?.[1];
                    const data =
                        request.postData &&
                        request.method !== "OPTIONS" &&
                        (header("content-type") || "").includes("application/json")
                            ? JSON.parse(request.postData)
                            : null;
                    requests.push({
                        path: pathname,
                        query: new URL(request.url).search,
                        method: request.method,
                        data: data ? { ...data, password: data.password ? "[redacted]" : undefined } : null,
                        code: header("ot-code"),
                        authorization: header("authorization"),
                    });
                    if (request.method === "OPTIONS") return await replyApi(requestId, 204, null);
                    if (scenario.librariesHub) {
                        const url = new URL(request.url), state = scenario.librariesHub;
                        const mine = pathname === '/api/users/' + user.id + '/libraries' || pathname === '/api/users/' + user.id + '/libraries/nearby';
                        const nearby = request.method === 'POST' && (mine || pathname === '/api/public/libraries/nearby');
                        const readerPage = pathname === '/api/public/reader-page';
                        const target = readerPage ? new URL(url.searchParams.get('path') || '/', base) : url;
                        if (mine || nearby || readerPage && target.pathname === '/libraries') {
                            if (state.failNext && (!readerPage || (target.searchParams.get('tab') !== 'my' && target.searchParams.get('nearby') !== '1'))) {
                                state.failNext = false;
                                return await replyApi(requestId, 503, { message: 'Directory fixture offline' });
                            }
                            const term = nearby ? data.term || '' : target.searchParams.get('term') || '', page = Number(nearby ? data.page || 1 : target.searchParams.get('page') || 1);
                            const protectedTab = readerPage && (target.searchParams.get('tab') === 'my' || target.searchParams.get('nearby') === '1');
                            const rows = term === 'nomatch' || mine && state.emptyMy ? [] : (nearby ? [1, 2, 3, 4].slice(0, data.radius_km === 50 ? 4 : data.radius_km === 25 ? 3 : 2) : page === 1 ? Array.from({ length: 15 }, (_, index) => index + 1) : [3]).map(index => ({ type: 'Library', attributes: {
                                ...fixtureLibrary, id: index === 1 ? fixtureLibrary.id : (mine ? 'my-' : 'all-') + index,
                                name: (nearby ? (mine ? 'My nearby' : 'Nearby') : mine ? 'My' : 'Public') + ' Library ' + index, ...(nearby ? { distance_m: index * 900 } : {}), public_username: index === 1 ? 'cleanup-fixture-library' : null,
                                image_url: base + '/src/assets/images/defaults/alorferi_logo_brand.png', public_contacts: { address: 'Dhaka' }
                            } }));
                            const directory = { data: rows, meta: { current_page: page, last_page: nearby ? 1 : rows.length ? 2 : 1, total: nearby ? rows.length : rows.length ? 16 : 0 } };
                            if (mine || nearby) return await replyApi(requestId, 200, directory);
                            return await replyApi(requestId, 200, {
                                status: 200, metadata: { title: 'Libraries | Alor Feri', description: 'Libraries', canonical: protectedTab ? null : 'https://alorferi.com/libraries', robots: protectedTab ? 'noindex,follow' : 'index,follow', schema: [], image: '/favicon.ico' },
                                bootstrap: protectedTab ? { kind: 'protected' } : { kind: 'directory', directory }
                            });
                        }
                    }
                    if (scenario.bookSuggestions) {
                        const state = scenario.bookSuggestions;
                        const books = [
                            { id: 'suggestion-one', title: 'পথের পাঁচালী', authors: ['বিভূতিভূষণ বন্দ্যোপাধ্যায়'], cover_url: '/book-suggestion-missing.png' },
                            { id: 'suggestion-two', title: 'Gitanjali — a reader’s collection of poems and stories', authors: ['Rabindranath Tagore'], cover_url: null },
                            { id: 'suggestion-three', title: 'আরও একটি বই', authors: ['Another author'], cover_url: null }
                        ];
                        if (pathname === '/api/reader-books/catalog' && request.method === 'GET') {
                            if (state.failNext) { state.failNext = false; return await replyApi(requestId, 503, { message: 'Catalog fixture unavailable' }); }
                            const params = new URL(request.url).searchParams, page = Number(params.get('page') || 1);
                            const rows = params.get('term') === 'nomatch' ? [] : page === 1 ? books.slice(0, 2) : books.slice(2);
                            return await replyApi(requestId, 200, { data: rows, current_page: page, last_page: rows.length ? 2 : 1 });
                        }
                        if (pathname === '/api/users/' + user.id + '/bookshelf' && request.method === 'GET')
                            return await replyApi(requestId, 200, { data: state.saved ? [state.saved] : [], current_page: 1, last_page: 1 });
                        if (pathname === '/api/users/' + user.id + '/bookshelf/suggestion-one') {
                            if (request.method === 'GET') return await replyApi(requestId, 404, { message: 'Not on shelf' });
                            if (request.method === 'PUT') {
                                state.saved = { id: 'saved-suggestion', book: books[0], ...data };
                                return await replyApi(requestId, 200, { data: state.saved });
                            }
                        }
                    }
                    if (scenario.readerProfile && pathname === '/api/users/username-availability')
                        return await replyApi(requestId, 200, {data: {username: new URL(request.url).searchParams.get('username'), available: true}});
                    if (scenario.readerProfile && pathname === '/api/searches/babulmirdha')
                        return await replyApi(requestId, 200, {data: {type: 'User', attributes: user}});
                    if (pathname === "/api/public/reader-page") {
                        const uri = new URL(request.url).searchParams.get("path") || "/";
                        const target = new URL(uri, base);
                        const library = ["/old-library", "/cleanup-fixture-library", "/libraries/" + fixtureLibrary.id].includes(target.pathname);
                        const reader = ["/test.reader", "/users/" + fixtureReader.id].includes(target.pathname);
                        const activities = [
                            { type: "post", title: "Library news", excerpt: "A library event", at: "2026-12-14T08:00:00Z" },
                            { type: "book", title: "Book one", authors: ["Author"], at: "2026-12-13T08:00:00Z" },
                            { type: "book", title: "Book two", at: "2026-12-11T08:00:00Z" }
                        ];
                        const attributes = {
                            id: library ? fixtureLibrary.id : fixtureReader.id, name: library ? fixtureLibrary.name : fixtureReader.name,
                            ...(scenario.aliases && { public_username: library ? "cleanup-fixture-library" : "test.reader" }),
                            ...(!library && scenario.readerProfile && { intro: "বাংলা বই ও পাঠকের গল্প। Reading together.", cover_url: "/favicon.ico" }),
                            image_url: "/favicon.ico", canonical_url: "https://alorferi.com" + target.pathname,
                            ...(library ? { total_books: 103, tagline: "Read together", public_contacts: scenario.noPublicContacts ? {} : {
                                mobile: "+8801700000000", address: "Dhaka", email: "hello@example.org", website: "https://example.org",
                                hours: { opens: "09:00:00", closes: "18:00:00", timezone: "Asia/Dhaka", off_days: 32 }
                            } } : {})
                        };
                        const directory = target.pathname === "/libraries";
                        const found = library || reader || directory || target.pathname === "/";
                        const directoryFailure = directory && scenario.directoryError;
                        const term = target.searchParams.get("term") || "";
                        const item = { type: "Library", attributes: { ...fixtureLibrary, name: fixtureLibrary.name, total_books: 103,
                            public_username: "cleanup-fixture-library", image_url: "/favicon.ico", public_contacts: {}, canonical_url: "https://alorferi.com/cleanup-fixture-library" } };
                        return await replyApi(requestId, directoryFailure ? 503 : found ? 200 : 404, {
                            status: directoryFailure ? 503 : found ? 200 : 404,
                            metadata: { title: (library || reader ? attributes.name : directory ? "পাঠাগার খুঁজুন" : "আলোর ফেরী") + " | Alor Feri",
                                description: "Discover libraries", canonical: found ? "https://alorferi.com" + target.pathname + (directory ? target.search : "") : null,
                                robots: found && !term ? "index,follow" : "noindex,follow", image: "/favicon.ico", schema: [] },
                            bootstrap: library || reader ? { kind: "profile", profile: { type: library ? "Library" : "User", attributes }, activities } :
                                directory ? { kind: "directory", directory: { ...paginated(!term || fixtureLibrary.name.toLowerCase().includes(term.toLowerCase()) ? [item] : []), ...(scenario.directoryPages ? { meta: { current_page: Number(target.searchParams.get("page")) || 1, last_page: 2, total: 25 } } : {}), term } } : { kind: found ? "home" : "error" }
                        });
                    }
                    if (pathname === "/api/public/libraries/" + fixtureLibrary.id + "/activities") {
                        return await replyApi(requestId, 200, { data: [
                            { type: "post", title: "Library news", excerpt: "A library event", at: "2026-12-14T08:00:00Z" },
                            { type: "book", title: "Book one", authors: ["Author"], at: "2026-12-13T08:00:00Z" },
                            { type: "book", title: "Book two", at: "2026-12-11T08:00:00Z" }
                        ] });
                    }
                    if (pathname === "/api/public/libraries/" + fixtureLibrary.id + "/membership-plans") {
                        return await replyApi(requestId, 200, {
                            data: [{ id: "reader", name: "Reader", terms_key: "terms" }],
                            policy: { id: "policy", title: "Membership", version: 1, policy_text: "Terms", rules_text: "Rules" }
                        });
                    }
                    if (pathname.startsWith("/api/public/")) {
                        const library = ["/api/public/profiles/old-library", "/api/public/profiles/cleanup-fixture-library", "/api/public/libraries/" + fixtureLibrary.id].includes(pathname);
                        const reader = ["/api/public/profiles/test.reader", "/api/public/users/" + fixtureReader.id].includes(pathname);
                        if (!library && !reader) return await replyApi(requestId, 404, { message: "Profile unavailable" });
                        const { id, name } = library ? fixtureLibrary : fixtureReader;
                        return await replyApi(requestId, 200, { data: {
                            type: library ? "Library" : "User",
                            attributes: { id, name, ...(scenario.aliases && { public_username: library ? "cleanup-fixture-library" : "test.reader" }), image_url: "/favicon.ico", ...(library ? { total_books: 103, tagline: "Read together", public_contacts: scenario.noPublicContacts ? {} : {
                                    mobile: "+8801700000000", address: "Dhaka", email: "hello@example.org", website: "https://example.org",
                                    hours: { opens: "09:00:00", closes: "18:00:00", timezone: "Asia/Dhaka", off_days: 32 }
                                } } : {}) }
                        } });
                    }
                    if (request.method === "GET" && pathname === "/api/searches/cleanup-fixture-library")
                        return await replyApi(requestId, 200, { data: { type: "Library", attributes: { ...fixtureLibrary, ...(scenario.aliases && { public_username: "cleanup-fixture-library" }) } } });
                    if (pathname === "/api/searches/test.reader" && new URL(request.url).searchParams.get("include_users") === "1")
                        return await replyApi(requestId, 200, { data: { type: "User", attributes: fixtureReader } });
                    if (scenario.verify && pathname === "/api/auth/me")
                        return await replyApi(requestId, 200, { data: { attributes: { ...user, email: "reader@example.test", requires_email_verification: true } } });
                    if (scenario.verify && pathname === "/api/auth/email-verification/send")
                        return await replyApi(requestId, 200, { data: { challenge_id: "fixture", resend_after_in_seconds: 60, otc_expired_after_in_seconds: 120 } });
                    if (scenario.verify && pathname === "/api/auth/email-verification/verify") {
                        scenario.verify = false;
                        return await replyApi(requestId, 200, { data: { attributes: user } });
                    }
                    if (scenario.social) {
                        const config = scenario.social,
                            url = new URL(request.url);
                        if (
                            config.formLoadFailRemaining > 0 &&
                            request.method === "GET" &&
                            pathname === "/api/libraries/" + fixtureLibrary.id
                        ) {
                            config.formLoadFailRemaining--;
                            return await replyApi(requestId, 503, { message: "Fixture load failed." });
                        }
                        if (
                            config.forms &&
                            ((request.method === "POST" && pathname === "/api/libraries") ||
                                (request.method === "PUT" && pathname === "/api/libraries/" + fixtureLibrary.id) ||
                                (request.method === "POST" && pathname === "/api/users/" + user.id))
                        ) {
                            if (config.formFailRemaining > 0) {
                                config.formFailRemaining--;
                                return await replyApi(requestId, 503, { message: "Fixture save failed." });
                            }
                            const record = pathname.includes("/api/users/")
                                ? { ...user, ...data }
                                : { ...fixtureLibrary, ...data };
                            if (scenario.readerProfile && pathname === '/api/users/' + user.id && Object.hasOwn(data, 'username')) {
                                record.public_username = data.username;
                                record.profile_url = 'https://alorferi.com/' + (data.username || 'users/' + user.id);
                                Object.assign(user, record);
                            }
                            const body = { data: { attributes: record } };
                            if (config.holdForm) {
                                heldSocial.push({ requestId, body });
                                return;
                            }
                            return await replyApi(requestId, 200, body);
                        }
                        if (request.method === "GET" && config.holdDetail === pathname) {
                            heldSocial.push({
                                requestId,
                                body: {
                                    data: { attributes: pathname.includes("/users/") ? fixtureReader : fixtureLibrary },
                                },
                            });
                            return;
                        }
                        if (
                            request.method === "GET" &&
                            /^\/api\/users\/\d+$/.test(pathname) &&
                            pathname !== "/api/users/" + fixtureReader.id
                        )
                            return await replyApi(requestId, 200, {
                                data: {
                                    attributes: {
                                        ...fixtureReader,
                                        id: Number(pathname.split("/").pop()),
                                        first_name: "Next",
                                        surname: "Reader",
                                    },
                                },
                            });
                        if (
                            request.method === "GET" &&
                            /^\/api\/libraries\/\d+$/.test(pathname) &&
                            pathname !== "/api/libraries/" + fixtureLibrary.id
                        )
                            return await replyApi(requestId, 200, {
                                data: {
                                    attributes: {
                                        ...fixtureLibrary,
                                        id: Number(pathname.split("/").pop()),
                                        name: "Next Library",
                                    },
                                },
                            });
                        if (
                            request.method === "GET" &&
                            config.discoveryError &&
                            ["/api/users", "/api/libraries"].includes(pathname)
                        )
                            return await replyApi(requestId, 503, { message: "Discovery fixture failure" });
                        if (request.method === "GET" && config.manyReaders && pathname === "/api/users") {
                            const page = Number(url.searchParams.get("page") || 1),
                                reader =
                                    page === 1
                                        ? fixtureReader
                                        : { ...fixtureReader, id: fixtureReader.id + 1, first_name: "Another" };
                            return await replyApi(requestId, 200, {
                                ...paginated([{ attributes: reader }]),
                                meta: { current_page: page, last_page: 2, per_page: 1, total: 2 },
                            });
                        }
                        if (request.method === "GET" && /^\/api\/users\/\d+\/libraries$/.test(pathname)) {
                            const body = paginated(config.libraryPanelEmpty ? [] : [{ attributes: fixtureLibrary }]);
                            if (config.holdLibraryPanel) {
                                heldSocial.push({ requestId, body, kind: "library-panel" });
                                return;
                            }
                            return await replyApi(requestId, 200, body);
                        }
                        if (request.method === "GET" && config.manyOrders && pathname === "/api/my-course-orders") {
                            const page = Number(url.searchParams.get("page") || 1);
                            return await replyApi(requestId, 200, {
                                ...paginated([{ ...fixtureCourse, id: fixtureCourse.id + page - 1 }]),
                                meta: { current_page: page, last_page: 2, per_page: 1, total: 2 },
                            });
                        }
                        if (/^\/api\/(users|libraries)\/\d+\/following-by-me$/.test(pathname)) {
                            const key = pathname.replace("/following-by-me", "");
                            return await replyApi(requestId, 200, {
                                data: { attributes: (config.followed || []).includes(key) ? { id: 991, user } : null },
                            });
                        }
                        if (/^\/api\/(users|libraries)\/\d+\/(unfollow|follow)$/.test(pathname)) {
                            if (config.followFailRemaining > 0) {
                                config.followFailRemaining--;
                                return await replyApi(requestId, 503, { message: "Follow fixture failure" });
                            }
                            const key = pathname.replace(/\/(?:unfollow|follow)$/, "");
                            config.followed = config.followed || [];
                            if (request.method === "DELETE") config.followed = config.followed.filter((k) => k !== key);
                            else config.followed.push(key);
                            const body = { data: { attributes: { id: 991, user } } };
                            if (config.holdFollow) {
                                heldSocial.push({ requestId, body });
                                return;
                            }
                            return await replyApi(requestId, 200, body);
                        }
                        if (
                            request.method === "POST" &&
                            /^\/api\/posts\/\d+\/likes$/.test(pathname) &&
                            config.holdLike
                        ) {
                            heldSocial.push({ requestId, body: { data: { attributes: { id: 899002, user } } } });
                            return;
                        }
                        if (request.method === "POST" && pathname === "/api/my-course-orders") {
                            if (config.applicationFailRemaining > 0) {
                                config.applicationFailRemaining--;
                                return await replyApi(requestId, 503, { message: "Fixture application failed." });
                            }
                            if (config.holdApplication) {
                                heldSocial.push({ requestId, body: { message: "Fixture application accepted." } });
                                return;
                            }
                        }
                    }
                    if (
                        scenario.postPages &&
                        request.method === "POST" &&
                        /^\/api\/users\/\d+\/posts(?:\/\d+)?$/.test(pathname)
                    ) {
                        const post = postPage("/api/posts", 1, new URL(request.url).origin, true).data[0];
                        const editing = /\/posts\/\d+$/.test(pathname);
                        post.attributes.id = editing ? Number(pathname.split("/").pop()) : 899001;
                        post.attributes.title = editing ? "Edited paging discussion" : "Created paging discussion";
                        post.attributes.body = post.attributes.title;
                        return await replyApi(requestId, 200, { data: post });
                    }
                    if (
                        scenario.postPages &&
                        request.method === "DELETE" &&
                        /^\/api\/users\/\d+\/posts\/\d+$/.test(pathname)
                    )
                        return await replyApi(requestId, 204, null);
                    if (
                        scenario.postPages &&
                        request.method === "POST" &&
                        /^\/api\/posts\/\d+\/(?:likes|comments)$/.test(pathname)
                    ) {
                        return await replyApi(requestId, 200, {
                            data: {
                                attributes: {
                                    id: 899002,
                                    user,
                                    body: (data && data.body) || "Paging comment",
                                    created_at: "2026-01-01T10:00:00Z",
                                },
                            },
                        });
                    }
                    if (
                        scenario.postPages &&
                        request.method === "GET" &&
                        /^\/api\/(?:posts|users\/\d+\/posts|libraries\/\d+\/posts)$/.test(pathname)
                    ) {
                        const page = Number(new URL(request.url).searchParams.get("page") || 1);
                        const config = scenario.postPages;
                        const body = postPage(pathname, page, new URL(request.url).origin, config.short);
                        if (config.holdPage === page && (!config.holdSource || config.holdSource === pathname)) {
                            heldPostPages.push({ requestId, body, source: pathname, page });
                            return;
                        }
                        if (config.failPage === page && config.failRemaining > 0) {
                            config.failRemaining--;
                            if (config.network)
                                return await send("Fetch.failRequest", { requestId, errorReason: "ConnectionFailed" });
                            return await replyApi(requestId, 503, { message: "Post page fixture failure" });
                        }
                        return await replyApi(requestId, 200, body);
                    }
                    if (scenario.postPages && pathname.endsWith("/likes/my-like"))
                        return await replyApi(requestId, 200, { data: { attributes: null } });
                    if (pathname.endsWith("/api/auth/login")) {
                        if (scenario.login === "network")
                            return await send("Fetch.failRequest", { requestId, errorReason: "ConnectionFailed" });
                        if (scenario.login === "invalid")
                            return await replyApi(requestId, 401, { error: "invalid_grant" });
                        if (scenario.login === "fields")
                            return await replyApi(requestId, 422, {
                                errors: { username: ["This account could not be found."] },
                            });
                        if (scenario.login === "rate") return await replyApi(requestId, 429, { message: "Slow down" });
                        return await replyApi(requestId, 200, { data: { token: "reader-fixture-token" } });
                    }
                    if (pathname.endsWith("/api/auth/me")) {
                        if (scenario.profile === "hold") {
                            heldProfiles.push(requestId);
                            return;
                        }
                        if (scenario.profile === "fail")
                            return await replyApi(requestId, 503, { message: "Fixture profile unavailable" });
                        return await replyApi(requestId, 200, { data: { attributes: user } });
                    }
                    if (pathname.endsWith("/api/auth/register-with-username")) {
                        if (scenario.registration === "fields")
                            return await replyApi(requestId, 422, {
                                errors: { username: ["This email is already registered."] },
                            });
                        if (scenario.registration === "otc") {
                            if (header("ot-code") === "012345") return await replyApi(requestId, 200, { status: "OK" });
                            return await replyApi(requestId, 200, {
                                status: header("ot-code") ? "OTC_REJECTED" : "OTC_GENERATED",
                                data: { otc_expired_after_in_seconds: header("ot-code") ? 1 : 30 },
                            });
                        }
                        return await replyApi(requestId, 200, { status: "OK" });
                    }
                    if (scenario.course && pathname === "/api/courses") {
                        const courses = scenario.courseImageVariants
                            ? courseImageSources.map((image_url, index) => ({
                                  ...fixtureCourse,
                                  id: fixtureCourse.id + index,
                                  title: "Course image " + index,
                                  image_url,
                              }))
                            : [fixtureCourse];
                        return await replyApi(requestId, 200, paginated(courses));
                    }
                    if (
                        scenario.course &&
                        (pathname === "/api/courses/" + fixtureCourse.id ||
                            pathname === "/api/courses/" + fixtureCourse.slug + "/slug")
                    )
                        return await replyApi(requestId, 200, {
                            data: {
                                ...fixtureCourse,
                                image_url: Object.prototype.hasOwnProperty.call(scenario, "courseImage")
                                    ? scenario.courseImage
                                    : fixtureCourse.image_url,
                            },
                        });
                    if (scenario.course && pathname === "/api/my-course-orders/" + fixtureCourse.id)
                        return await replyApi(requestId, 404, { message: "Not enrolled" });
                    if (scenario.course && pathname === "/api/my-course-orders" && request.method === "POST")
                        return await replyApi(requestId, 200, { message: "Fixture application accepted." });
                    if (pathname === "/api/libraries/" + fixtureLibrary.id)
                        return await replyApi(requestId, 200, { data: { attributes: fixtureLibrary } });
                    if (pathname === "/api/users/" + fixtureReader.id)
                        return await replyApi(requestId, 200, { data: { attributes: fixtureReader } });
                    if (pathname.endsWith("/members/my-membership")) {
                        if (scenario.membership === "visitor" || scenario.membership === "pending")
                            return await replyApi(requestId, 404, {});
                        const member = scenario.membership === "manager"
                            ? { ...fixtureMember, roles: [{ permissions: [{ name: "library_edit" }] }] } : fixtureMember;
                        return await replyApi(requestId, 200, { data: { attributes: member } });
                    }
                    if (pathname.endsWith("/member-requests/my-request") && scenario.membership === "visitor")
                        return await replyApi(requestId, 404, {});
                    if (pathname.endsWith("/member-requests/my-request") && scenario.membership === "pending")
                        return await replyApi(requestId, 200, { data: { attributes: fixtureMember } });
                    if (pathname.endsWith("/books") && scenario.emptySearch && new URL(request.url).searchParams.get("term"))
                        return await replyApi(requestId, 200, paginated([]));
                    if (pathname.endsWith("/books") && scenario.failBooks)
                        return await replyApi(requestId, 503, {});
                    if (pathname.endsWith("/member-requests/my-request") || pathname.endsWith("/following-by-me"))
                        return await replyApi(requestId, 200, { data: { attributes: null } });
                    if (pathname === "/api/libraries/" + fixtureLibrary.id + "/books")
                        return await replyApi(
                            requestId,
                            200,
                            paginated([
                                {
                                    id: 321,
                                    attributes: {
                                        id: 321,
                                        book_code: "BOOK-CLEANUP-1",
                                        shelf_number: null,
                                        box_number: null,
                                        book: {
                                            title: "The Cleanup Reader",
                                            cover_url: "/fixture-cover.png",
                                            authors: [{ name: "Fixture Author" }],
                                        },
                                    },
                                },
                            ])
                        );
                    if (pathname === "/api/libraries/" + fixtureLibrary.id + "/members")
                        return await replyApi(
                            requestId,
                            200,
                            paginated([{ id: fixtureMember.id, attributes: fixtureMember }])
                        );
                    if (pathname === "/api/libraries")
                        return await replyApi(
                            requestId,
                            200,
                            paginated([{ id: fixtureLibrary.id, attributes: fixtureLibrary }])
                        );
                    if (pathname === "/api/users")
                        return await replyApi(
                            requestId,
                            200,
                            paginated([{ id: fixtureReader.id, attributes: fixtureReader }])
                        );
                    return await replyApi(requestId, 200, paginated([]));
                } else if (resourceType === 'Image' && new URL(request.url).pathname === '/missing-library-fixture-image.png') {
                    await send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/png' }], body: '' });
                } else if (resourceType === "Image" && new URL(request.url).pathname === "/libraries/" + fixtureLibrary.id + "/cover-photo") {
                    // Match the empty image response for a library with no uploaded cover.
                    await send("Fetch.fulfillRequest", { requestId, responseCode: 200, body: "" });
                } else if (resourceType === "Image" && new URL(request.url).pathname.startsWith("/course-fixtures/")) {
                    courseImageRequests.push(request.url);
                    const found = ["relative.png", "relative-no-slash.png", "absolute.png", "recovered.png"].includes(
                        new URL(request.url).pathname.split("/").pop()
                    );
                    await send("Fetch.fulfillRequest", {
                        requestId,
                        responseCode: found ? 200 : 404,
                        responseHeaders: [{ name: "Content-Type", value: found ? "image/png" : "text/plain" }],
                        body: found
                            ? "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII="
                            : Buffer.from("Not found").toString("base64"),
                    });
                } else if (resourceType === "Image" && new URL(request.url).origin !== new URL(base).origin) {
                    await send("Fetch.fulfillRequest", {
                        requestId,
                        responseCode: 200,
                        responseHeaders: [{ name: "Content-Type", value: "image/png" }],
                        body: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
                    });
                } else if (
                    resourceType === "Document" &&
                    new URL(request.url).origin === "https://about.alorferi.com"
                ) {
                    redirects.push(request.url);
                    await send("Fetch.fulfillRequest", {
                        requestId,
                        responseCode: 200,
                        responseHeaders: [{ name: "Content-Type", value: "text/html" }],
                        body: Buffer.from(
                            "<!doctype html><title>Company destination fixture</title><h1>Company destination fixture</h1>"
                        ).toString("base64"),
                    });
                } else if (/^https?:/.test(request.url) && new URL(request.url).origin !== new URL(base).origin) {
                    await send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
                } else await send("Fetch.continueRequest", { requestId });
            } catch (e) {
                if (e.message.includes("Invalid InterceptionId.")) canceledInterceptions++;
                else errors.push("Interception: " + e.message);
            }
        }
    };
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
    const evaluate = async (expression) => {
        const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (result.exceptionDetails)
            throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
    };
    async function waitFor(expression, label) {
        for (let i = 0; i < 100; i++) {
            try {
                if (await evaluate("Boolean(" + expression + ")")) return;
            } catch { /* Retry until Chrome or the page is ready. */ }
            await delay(100);
        }
        throw new Error(
            "Timeout waiting for " +
                label +
                ": " +
                JSON.stringify(
                    await evaluate(
                        "({url:location.href,title:document.title,body:document.body?.innerText.slice(0,1500),app:document.querySelector('#app')?.outerHTML.slice(0,500),scripts:[...document.scripts].map(s=>s.src)})"
                    )
                )
        );
    }
    async function check(name, fn) {
        await fn();
        results.push({ name, passed: true });
        console.log("PASS " + name);
    }
    async function checkGooglePlay(container, language) {
        const link = await evaluate(`(() => {
            const a = document.querySelector(${JSON.stringify(container + " .google-play-link")});
            return {href: a.href, target: a.target, rel: a.rel, text: a.textContent.trim(),
                visible: a.getBoundingClientRect().height >= 44, current: a.hasAttribute('aria-current')};
        })()`);
        assert.equal(link.href, company.googlePlay);
        assert.equal(link.target, "_blank");
        assert.match(link.rel, /noopener/);
        assert.equal(link.text, language === "bn" ? "Google Play থেকে ডাউনলোড করুন" : "Get it on Google Play");
        assert(link.visible && !link.current, container + " has a visible Google Play action");
    }
    async function reloadPage() {
        const before = loadCount;
        await send("Page.reload");
        for (let i = 0; i < 100; i++) {
            if (loadCount > before) return;
            await delay(100);
        }
        throw new Error("Page reload did not finish");
    }
    const app = "window.__ALORFERI_TEST__.app";
    const count = (suffix, method = "POST") =>
        requests.slice(requestStart).filter((r) => r.path.endsWith(suffix) && r.method === method).length;
    async function navigate(url) {
        const before = loadCount;
        await send("Page.navigate", { url });
        for (let i = 0; i < 150 && loadCount <= before; i++) await delay(100);
        await waitFor("window.__ALORFERI_TEST__?.app", "Vue mount");
    }
    async function reset(overrides = {}, query = "", savedLanguage = "en") {
        scenario = { login: "ok", profile: "ok", registration: "ok", ...overrides };
        const source = "localStorage.clear();" +
            (savedLanguage ? `localStorage.setItem('lang', ${JSON.stringify(savedLanguage)});` : "");
        const injected = await send("Page.addScriptToEvaluateOnNewDocument", { source });
        await navigate(base + "/" + query);
        await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: injected.identifier });
        await waitFor("document.querySelector('#app').classList.contains('reader-auth-active')", "visitor shell");
        requestStart = requests.length;
    }
    async function resize(width, height = 1000) {
        await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
        await delay(100);
    }
    async function screenshot(name, viewportOnly = false) {
        if (viewportOnly) {
            const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
            fs.writeFileSync(output.replace(/\.json$/, '-' + name + '.png'), Buffer.from(result.data, 'base64'));
            return;
        }
        const { cssContentSize } = await send("Page.getLayoutMetrics");
        const r = await send("Page.captureScreenshot", {
            format: "png",
            captureBeyondViewport: true,
            clip: { x: 0, y: 0, width: cssContentSize.width, height: Math.min(cssContentSize.height, 2500), scale: 1 },
        });
        fs.writeFileSync(output.replace(/\.json$/, "-" + name + ".png"), Buffer.from(r.data, "base64"));
    }
    async function setInputs(values) {
        await evaluate(
            `(() => { for(const [id,value] of Object.entries(${JSON.stringify(
                values
            )})) { const e=document.getElementById(id); e.value=value; e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true})); } })()`
        );
    }
    async function loginValues() {
        await setInputs({ "reader-login-username": "reader@example.test", "reader-login-password": fixturePassword });
    }
    async function signupValues() {
        await openSignup();
        await setInputs({
            "reader-first-name": "Reader",
            "reader-last-name": "Fixture",
            "reader-signup-username": "new-reader@example.test",
            "reader-signup-password": fixturePassword,
            "reader-dob": "1998-06-12",
            "reader-gender": "o",
        });
    }
    const submitLogin = () => evaluate("document.querySelector('.reader-login-card form').requestSubmit()");
    const submitSignup = () => evaluate("document.querySelector('.reader-register-card form').requestSubmit()");
    async function waitFeed() {
        await waitFor(
            "!document.querySelector('.reader-page') && document.querySelector('#navbarDropdown') && document.body.innerText.includes('No discussion found.')",
            "fresh authenticated feed"
        );
        assert.equal(await evaluate(app + ".$testStore.getters.activeUser.id"), user.id);
        assert.equal(await evaluate("document.querySelector('#app').classList.contains('reader-auth-active')"), false);
    }
    async function openSignup() {
        if (await evaluate("!!document.querySelector('.reader-register-card')")) return;
        await evaluate("document.querySelector('.reader-create-button').click()");
        await waitFor(
            "location.pathname === '/register' && document.querySelector('#reader-first-name') && document.querySelector('#app').classList.contains('reader-auth-active')",
            "separate signup page"
        );
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'libraries-gps') {
        for (const language of ['en', 'bn']) {
            await reset({ librariesHub: {} }, '', language);
            await evaluate(app + '.$router.push("/libraries?tab=all")');
            await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'public directory');
            await evaluate("window.qaDirectoryGeoCalls=0;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error){qaDirectoryGeoCalls++;window.qaLocationSuccess=success;window.qaLocationError=error;}}})");
            assert.equal(await evaluate('qaDirectoryGeoCalls'), 0);
            await evaluate("document.querySelector('[data-directory-location]').click();qaLocationSuccess({coords:{latitude:0,longitude:0}})");
            await waitFor("document.querySelector('.library-distance') && document.querySelector('[data-directory-radius]')?.value==='10'", 'nearby directory');
            for (const width of [1366, 390, 320]) await check(`Library GPS ${language} ${width}px`, async () => {
                await resize(width, 900);
                assert(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'));
                assert.equal(await evaluate("document.querySelectorAll('.libraries-grid article').length"), 2);
                assert(await evaluate("document.querySelector('.library-distance').innerText.includes(" + JSON.stringify(language === 'bn' ? '৯০০' : '900') + ")"));
                assert(!await evaluate('/latitude|longitude/.test(location.href)'));
                await screenshot('libraries-gps-' + language + '-' + width, true);
            });
            await check(`Library GPS radius/search/retry/permission/stale callbacks ${language}`, async () => {
                for (const radius of [25, 50]) {
                    await evaluate("(()=>{const selector=document.querySelector('[data-directory-radius]');selector.value='"+radius+"';selector.dispatchEvent(new Event('change',{bubbles:true}));})()");
                    await waitFor("document.querySelectorAll('.libraries-grid article').length==="+(radius===25?3:4), 'expanded nearby radius');
                }
                await setInputs({ 'library-hub-search': 'nomatch' });
                await waitFor("document.querySelector('.libraries-hub .ui-empty-state')", 'nearby empty');
                scenario.librariesHub.failNext = true;
                await setInputs({ 'library-hub-search': 'nearby' });
                await waitFor("document.querySelector('.libraries-hub [role=alert] button')", 'nearby API failure');
                await evaluate("document.querySelector('.libraries-hub [role=alert] button').click()");
                await waitFor("document.querySelectorAll('.libraries-grid article').length===4 && !document.querySelector('.libraries-hub [role=alert]')", 'nearby retry');
                const geoRequests = requests.filter(r => r.path === '/api/public/libraries/nearby' && r.method === 'POST');
                assert(geoRequests.length >= 5 && geoRequests.every(r => r.method === 'POST' && r.query === '' && !r.authorization));
                assert.deepEqual(JSON.parse(JSON.stringify(geoRequests[0].data)), {latitude:0,longitude:0,radius_km:10,term:'',page:1});
                await evaluate("document.querySelector('[data-directory-anywhere]').click()");
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'ordinary name search restored');
                for (const code of [1,2,3]) {
                    await evaluate("document.querySelector('[data-directory-location]').click();qaLocationError({code:"+code+"})");
                    await waitFor("document.querySelector('[data-directory-location-error]')", 'inline location failure');
                    assert(await evaluate("document.querySelector('.libraries-grid').innerText.includes('Public Library 1')"));
                }
                await evaluate("document.querySelector('[data-directory-location]').click();document.querySelector('[data-library-tab=my]').click()");
                await waitFor("document.querySelector('[role=dialog] #reader-login-username')", 'guest My login');
                const before = requests.filter(r=>r.path.endsWith('/libraries/nearby')).length;
                await evaluate("qaLocationSuccess({coords:{latitude:23.7,longitude:90.4}})");
                await delay(100);
                assert.equal(requests.filter(r=>r.path.endsWith('/libraries/nearby')).length, before);
            });
            await check(`Library GPS scoped My search and state restore ${language}`, async () => {
                await loginValues(); await submitLogin();
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My Library 1')", 'authenticated My');
                await evaluate("document.querySelector('[data-directory-location]').click();qaLocationSuccess({coords:{latitude:23.7,longitude:90.4}})");
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My nearby Library 1')", 'My nearby results');
                assert(requests.some(r=>r.path === '/api/users/'+user.id+'/libraries/nearby' && !!r.authorization && r.method==='POST' && r.query===''));
                await evaluate("document.querySelector('[data-library-tab=all]').click()");
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'All retains ordinary search');
                await evaluate("document.querySelector('[data-library-tab=my]').click()");
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My nearby Library 1')", 'My retains nearby');
                assert.equal(await evaluate("document.querySelector('[data-directory-radius]').value"), '10');
            });
        }
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'libraries-hub') {
        const clickScope = scope => evaluate(`document.querySelector('[data-library-tab=${scope}]').click()`);
        for (const language of ['en', 'bn']) {
            await reset({ librariesHub: {} }, '', language);
            await evaluate(app + '.$router.push("/libraries")');
            await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'visitor public directory');
            for (const width of [1366, 390, 320]) await check(`Libraries hub ${language} ${width}px`, async () => {
                await resize(width, 900);
                assert.equal(await evaluate("document.querySelector('[data-library-tab=all]').getAttribute('aria-selected')"), 'true');
                assert.deepEqual(await evaluate("[...document.querySelectorAll('.libraries-tabs button')].map(b=>b.innerText)"), language === 'bn' ? ['আমার পাঠাগার', 'সব পাঠাগার'] : ['My Libraries', 'All Libraries']);
                assert(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));
                assert(await evaluate("[...document.querySelectorAll('.libraries-tabs button')].every(b=>b.getBoundingClientRect().height>=44)"));
                await screenshot('libraries-hub-' + language + '-' + width, true);
            });
            await check(`Libraries hub guest login and signed-in defaults ${language}`, async () => {
                await clickScope('my');
                await waitFor("document.querySelector('[role=dialog] #reader-login-username')", 'My sign-in dialog');
                assert.equal(await evaluate('new URLSearchParams(location.search).get("tab")'), 'my');
                assert(!requests.slice(requestStart).some(r => /api\/users\/[^/]+\/libraries/.test(r.path)), 'guest never requests private libraries');
                await loginValues(); await submitLogin();
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My Library 1')", 'login returns My');
                await evaluate(app + '.$router.push("/")');
                await evaluate(app + '.$router.push("/libraries")');
                await waitFor("document.querySelector('[data-library-tab=my]')?.getAttribute('aria-selected')==='true'", 'signed-in My default');
                await waitFor("document.querySelector('meta[name=robots]')?.content==='noindex,follow'", 'My private metadata');
            });
            await check(`Libraries hub independent search/paging/back/retry ${language}`, async () => {
                await setInputs({ 'library-hub-search': 'mine' });
                await waitFor("new URLSearchParams(location.search).get('term')==='mine' && document.querySelector('.libraries-grid')?.innerText.includes('My Library 1')", 'My search');
                await evaluate("document.querySelector('.social-pagination a:last-child').click()");
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My Library 3')", 'My page two');
                await clickScope('all');
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'All default');
                assert.equal(await evaluate("document.querySelector('#library-hub-search').value"), '');
                await setInputs({ 'library-hub-search': 'public' });
                await waitFor("new URLSearchParams(location.search).get('term')==='public'", 'All search');
                await clickScope('my');
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('My Library 3')", 'restore My page');
                assert.equal(await evaluate("document.querySelector('#library-hub-search').value"), 'mine');
                assert.equal(await evaluate("new URLSearchParams(location.search).get('page')"), '2');
                await clickScope('all');
                await waitFor("document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'return All');
                assert.equal(await evaluate("document.querySelector('#library-hub-search').value"), 'public');
                await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))))');
                await evaluate('window.scrollTo(0, 240)');
                await waitFor('window.scrollY === 240', 'directory scroll');
                await evaluate("document.querySelector('.libraries-grid h2 a').click()");
                await waitFor("document.querySelector('.profile-header')", 'open library');
                await evaluate(app + '.$router.back()');
                await waitFor("document.querySelector('#library-hub-search')?.value==='public'", 'back restores query');
                await waitFor('window.scrollY === 240', 'back restores scroll');
                await setInputs({ 'library-hub-search': 'nomatch' });
                await waitFor("document.querySelector('.libraries-hub .ui-empty-state')", 'filtered empty');
                scenario.librariesHub.failNext = true;
                await setInputs({ 'library-hub-search': 'retry' });
                await waitFor("document.querySelector('.libraries-hub [role=alert]')", 'directory error');
                await evaluate("document.querySelector('.libraries-hub [role=alert] button').click()");
                await waitFor("!document.querySelector('.libraries-hub [role=alert]') && document.querySelector('.libraries-grid')?.innerText.includes('Public Library 1')", 'directory retry');
                await evaluate(app + '.$router.push("/libraries/my-libraries?term=legacy#saved")');
                await waitFor("location.pathname==='/libraries' && document.querySelector('#library-hub-search')?.value==='legacy'", 'legacy redirect');
                assert.equal(await evaluate('location.hash'), '#saved');
                assert.equal(await evaluate("new URLSearchParams(location.search).get('tab')"), 'my');
            });
            await check(`Libraries hub empty membership actions ${language}`, async () => {
                scenario.librariesHub.emptyMy = true;
                await evaluate(app + '.$stores.libraryDirectory.reset()');
                await evaluate(app + '.$router.push("/libraries?tab=my")');
                await waitFor("document.querySelector('.libraries-hub .ui-empty-state a[href=\"/libraries/create\"]')", 'empty My create action');
                await evaluate("document.querySelector('.libraries-hub .ui-empty-state button').click()");
                await waitFor("document.querySelector('[data-library-tab=all]')?.getAttribute('aria-selected')==='true'", 'empty My browse All');
            });
        }
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'book-suggestions') {
        for (const language of ['en', 'bn']) {
            await reset({ bookSuggestions: {} }, '', language);
            await loginValues(); await submitLogin();
            await waitFor(app + '.$stores.auth.isLoggedIn', 'reader sign-in');
            await evaluate(app + '.$router.push("/users/me?tab=books")');
            await waitFor("document.querySelector('.reader-book-select [role=combobox]')", 'book selector');
            const inputId = await evaluate("document.querySelector('[role=combobox]').id");
            for (const width of [1366, 390, 320]) await check(`book suggestions ${language} ${width}px`, async () => {
                await resize(width, 900);
                await evaluate("document.querySelector('[role=combobox]').scrollIntoView({block:'center'})");
                await setInputs({ [inputId]: 'বই' });
                await waitFor("document.querySelectorAll('.reader-book-select [role=option]').length === 2", 'live book suggestions');
                assert(await evaluate("document.querySelector('[role=listbox]').innerText.includes('বিভূতিভূষণ')"));
                const bounds = await evaluate("document.querySelector('.reader-book-select-menu').getBoundingClientRect().toJSON()");
                assert(bounds.left >= 0 && bounds.right <= width + 1, 'dropdown fits viewport');
                assert(await evaluate('document.documentElement.scrollWidth <= innerWidth + 1'));
                await screenshot('book-suggestions-' + language + '-' + width, true);
                await press('Escape');
                await waitFor("!document.querySelector('[role=listbox]')", 'Escape closes suggestions');
            });
            await check(`book suggestion empty/retry/paging/selection ${language}`, async () => {
                await setInputs({ [inputId]: 'nomatch' });
                await waitFor("document.querySelector('.reader-book-select-message')?.innerText.includes(" + JSON.stringify(language === 'bn' ? 'পাওয়া যায়নি' : 'No books matched') + ")", 'no matches');
                scenario.bookSuggestions.failNext = true;
                await setInputs({ [inputId]: 'retry' });
                await waitFor("document.querySelector('.reader-book-select-menu [role=alert]')", 'catalog error');
                await evaluate("document.querySelector('.reader-book-select-menu [role=alert] button').click()");
                await waitFor("document.querySelectorAll('[role=option]').length === 2", 'catalog retry');
                await evaluate("document.querySelector('.reader-book-select-more').click()");
                await waitFor("document.querySelectorAll('[role=option]').length === 3", 'next suggestion page');
                await evaluate("document.querySelector('[role=combobox]').focus()");
                await press('ArrowDown'); await press('Enter');
                await waitFor("document.querySelector('[role=dialog] .reader-book-form select:not(:disabled)')", 'book editor');
                assert.equal(await evaluate("document.querySelector('.reader-visibility input').checked"), false);
                assert.equal(requests.slice(requestStart).filter(r => r.method === 'PUT').length, 0, 'selection is not an automatic save');
                await evaluate("document.querySelector('.reader-book-form').requestSubmit()");
                await waitFor("!document.querySelector('[role=dialog]') && document.querySelector('.reader-book-card h3')?.innerText === 'পথের পাঁচালী'", 'private book saved');
                assert.equal(scenario.bookSuggestions.saved.is_public, false);
                assert.equal(scenario.bookSuggestions.saved.status, 'want_to_read');
                assert(!await evaluate("document.querySelector('[role=listbox]')"), 'return focus keeps dropdown closed');
            });
        }
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'reader-profile') {
    await check("reader profile feature: Posts first with Info beside protected posts at responsive sizes", async () => {
        for (const language of ['bn', 'en']) {
            await reset({ aliases: true, readerProfile: true, postPages: { short: true } }, '', language);
            await navigate(base + '/test.reader');
            await waitFor("document.querySelector('.reader-intro')", 'reader introduction');
            assert.equal(await evaluate("document.querySelector('[data-tab=posts]').getAttribute('aria-current')"), 'page');
            assert.equal(await evaluate("document.querySelector('.profile-handle').innerText"), '@test.reader');
            assert(await evaluate("document.querySelector('.reader-intro').innerText.includes('বাংলা বই')"));
            assert.equal(requests.slice(requestStart).filter(r => /\/api\/users\/.*\/posts/.test(r.path)).length, 0);
            for (const width of [320, 390, 1366]) {
                await resize(width);
                assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
                const columns = await evaluate(`(() => {
                    const info = document.querySelector('.reader-profile-timeline > aside').getBoundingClientRect();
                    const posts = document.querySelector('.reader-profile-timeline > .profile-posts').getBoundingClientRect();
                    return { info: info.toJSON(), posts: posts.toJSON() };
                })()`);
                if (width === 1366) assert(columns.info.right < columns.posts.left && Math.abs(columns.info.top - columns.posts.top) < 2, 'Info left, posts right');
                else assert(columns.info.bottom <= columns.posts.top, 'Info above posts on mobile');
                await screenshot('reader-' + language + '-' + width);
            }
        }
        await evaluate("document.querySelector('[data-tab=posts]').click()");
        await waitFor("document.querySelector('[role=dialog] #reader-login-username')", 'reader post login');
        await loginValues(); await submitLogin();
        await waitFor("location.pathname === '/test.reader' && new URLSearchParams(location.search).get('tab') === 'posts' && document.querySelector('.post-feed .social-post')", 'same reader posts after sign-in');
        assert.equal(requests.slice(requestStart).filter(r => /\/follow$/.test(r.path) && r.method === 'POST').length, 0);
        for (const width of [1366, 390, 320]) {
            await resize(width);
            assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
            assert(await evaluate("!!document.querySelector('.reader-profile-timeline > aside .profile-summary') && !!document.querySelector('.reader-profile-timeline > .profile-posts .post-feed')"));
            await screenshot('reader-signed-in-' + width);
        }
        await evaluate("document.querySelector('[data-tab=about]').click()");
        await waitFor("new URLSearchParams(location.search).get('tab') === 'about' && document.querySelector('.profile-content > .profile-summary')", 'explicit reader Info');
        await evaluate("document.querySelector('[data-tab=posts]').click()");
        await waitFor("!new URLSearchParams(location.search).has('tab') && document.querySelector('.reader-profile-timeline .post-feed')", 'default Posts route restored');
    });
    await check("reader profile feature: username editing preserves legacy identifiers and shows live feedback", async () => {
        await reset({ social: { forms: true }, readerProfile: true });
        await resize(390);
        await loginValues(); await submitLogin();
        await waitFor(app + '.$stores.auth.isLoggedIn', 'owner sign-in');
        await evaluate(app + '.$router.push("/users/edit-me")');
        await waitFor('document.querySelector("#username")', 'username field');
        assert.equal(await evaluate('document.querySelector("#username").value'), '');
        await setInputs({ username: 'babulmirdha' });
        await waitFor('document.querySelector("#username-status").innerText.includes("available")', 'availability feedback');
        assert(await evaluate('document.querySelector("#username-preview").innerText.includes("alorferi.com/babulmirdha")'));
        assert(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
        await screenshot('reader-username-editor-mobile');
        await evaluate('document.querySelector(".edit-actions button[type=submit]").click()');

        for (let i=0; i<50 && !requests.some(r => r.path === '/api/users/' + user.id && r.method === 'POST'); i++) await delay(50);
        assert.equal(requests.filter(r => r.path === '/api/users/' + user.id && r.method === 'POST').pop().data.username, 'babulmirdha');
        await waitFor("location.pathname === '/babulmirdha' && document.querySelector('.profile-handle')?.innerText === '@babulmirdha'", 'saved canonical reader profile');
    });
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({base, mockedBackend: true, results, requests, errors, warnings}, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'comment-reactions') {
        for (const language of ['en', 'bn']) {
            await reset({ commentReactions: { code: null, writes: 0, reads: 0 } }, '', language);
            await evaluate("localStorage.setItem('token',JSON.stringify('reader-fixture-token'))");
            await navigate(base + '/');
            await waitFor("document.querySelector('[data-comment-id=comment-1] .social-reaction-trigger:not(:disabled)')", 'embedded comment reactions');
            const row = "[data-comment-id=comment-1]";
            assert.equal(scenario.commentReactions.reads, 0, 'embedded reactions need no per-comment reads');
            for (const width of [1366, 390, 320]) await check(`comment reactions ${language} ${width}px`, async () => {
                await resize(width, 900);
                await evaluate(`document.querySelector('${row}').scrollIntoView({block:'center'})`);
                await delay(250);
                await evaluate(`document.querySelector('${row} .social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
                await waitFor("document.querySelector('[role=menu]')?.querySelectorAll('button').length === 4", 'comment reaction menu');
                await screenshot(`comment-reactions-${language}-${width}`, true);
                const care = language === 'bn' ? 'যত্ন' : 'Care';
                await evaluate(`document.querySelector('[role=menu] [aria-label="${care}"]').click()`);
                await waitFor(`document.querySelector('${row} .social-reaction-trigger').innerText.includes('${care}')`, 'comment Care saved');
                assert.equal(scenario.commentReactions.code, '&#x1F917;');
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                await evaluate(`document.querySelector('${row} .social-read-more').click()`);
                await waitFor("document.querySelector('[role=dialog]')?.innerText.includes('Cleanup')", 'comment reactor list');
                await press('Escape');
                await waitFor("!document.querySelector('[role=dialog]')", 'reactors closed');
                await evaluate(`document.querySelector('${row} .social-reaction-trigger').click()`);
                await waitFor(`document.querySelector('${row} .social-read-more').innerText.includes('5')`, 'comment reaction removed');
                assert.equal(scenario.commentReactions.code, null);
            });
            await check(`comment failure preserves selection and can retry ${language}`, async () => {
                await evaluate(`document.querySelector('${row} .social-reaction-trigger').click()`);
                await waitFor(`document.querySelector('${row} .social-read-more').innerText.includes('6')`, 'comment Like saved');
                scenario.commentReactions.failRemaining = 1;
                const love = language === 'bn' ? 'ভালোবাসা' : 'Love';
                await evaluate(`document.querySelector('${row} .social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
                await waitFor("document.querySelector('[role=menu]')", 'failed reaction picker');
                await evaluate(`document.querySelector('[role=menu] [aria-label="${love}"]').click()`);
                await waitFor(`document.querySelector('${row} [role=alert]')`, 'comment failure message');
                assert.equal(scenario.commentReactions.code, '&#x1F44D;');
                await evaluate(`document.querySelector('${row} .social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
                await waitFor("document.querySelector('[role=menu]')", 'retry reaction picker');
                await evaluate(`document.querySelector('[role=menu] [aria-label="${love}"]').click()`);
                await waitFor(`document.querySelector('${row} .social-reaction-trigger').innerText.includes('${love}')`, 'comment Love retried');
            });
        }
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'reactions') {
        await reset({ reactions: { code: null, writes: 0 } });
        await evaluate("localStorage.setItem('token',JSON.stringify('reader-fixture-token'))");
        await navigate(base + '/');
        await waitFor("document.querySelector('.social-reaction-trigger:not(:disabled)')", 'ready reaction button');
        await check('desktop hover shows four reactions and switching preserves the total and record', async () => {
            await resize(1366, 900);
            const point = await pointerPosition('.social-reaction-trigger');
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
            await waitFor("document.querySelector('[role=menu]')?.querySelectorAll('button').length === 4", 'hover reaction picker');
            await screenshot('post-reactions-desktop', true);
            await evaluate("document.querySelector('[role=menu] [aria-label=Love]').click()");
            await waitFor("document.querySelector('.social-reaction-trigger').innerText.includes('Love') && document.querySelector('.social-engagement').innerText.includes('24')", 'love saved');
            await evaluate("document.querySelector('.social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
            await waitFor("document.querySelector('[role=menu]')", 'care picker');
            await evaluate("document.querySelector('[role=menu] [aria-label=Care]').click()");
            await waitFor("document.querySelector('.social-reaction-trigger').innerText.includes('Care')", 'care saved');
            assert(await evaluate("document.querySelector('.social-engagement').innerText.includes('24')"));
            scenario.reactions.failRemaining = 1;
            await evaluate("document.querySelector('.social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
            await waitFor("document.querySelector('[role=menu]')", 'wow picker');
            await evaluate("document.querySelector('[role=menu] [aria-label=Wow]').click()");
            await waitFor("document.querySelector('.social-post [role=alert]')", 'failed switch remains retryable');
            assert(await evaluate("document.querySelector('.social-reaction-trigger').innerText.includes('Care')"));
            await evaluate("document.querySelector('.social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
            await waitFor("document.querySelector('[role=menu]')", 'retry picker');
            await evaluate("document.querySelector('[role=menu] [aria-label=Wow]').click()");
            await waitFor("document.querySelector('.social-reaction-trigger').innerText.includes('Wow')", 'wow saved');
            await evaluate("document.querySelector('.social-reaction-trigger').click()");
            await waitFor("document.querySelector('.social-engagement').innerText.includes('23')", 'reaction removed');
            assert.equal(scenario.reactions.code, null);
        });
        await check('mobile long press opens the picker without toggling; keyboard and Bengali labels remain accessible', async () => {
            await resize(320, 844);
            await send('Emulation.setTouchEmulationEnabled', { enabled: true });
            const point = await pointerPosition('.social-reaction-trigger');
            const writes = scenario.reactions.writes;
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, radiusX: 3, radiusY: 3, force: 1 }] });
            await waitFor("document.querySelector('[role=menu]')", 'touch hold picker');
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            assert.equal(scenario.reactions.writes, writes);
            await screenshot('post-reactions-mobile', true);
            await evaluate("document.querySelector('[role=menu] [aria-label=Care]').click()");
            await waitFor("document.querySelector('.social-reaction-trigger').innerText.includes('Care')", 'touch reaction saved');
            assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
            await evaluate("document.querySelector('.social-reaction-trigger').focus()");
            await press('ArrowDown');
            await waitFor("document.activeElement.getAttribute('aria-label') === 'Like'", 'keyboard first reaction');
            await press('End');
            assert.equal(await evaluate("document.activeElement.getAttribute('aria-label')"), 'Wow');
            await press('Enter');
            await waitFor("document.querySelector('.social-reaction-trigger').innerText.includes('Wow')", 'keyboard selection');
            await evaluate(app + ".$stores.language.setActiveLanguage('bn');" + app + ".$i18n.locale='bn'");
            await evaluate("document.querySelector('.social-reaction-trigger').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))");
            await waitFor("document.querySelector('[role=menu] [aria-label=ভালোবাসা]')", 'Bengali reactions');
            await screenshot('post-reactions-mobile-bn', true);
            await press('Escape');
        });
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'library-locations') {
        for (const language of ['en', 'bn']) {
            await reset({}, '', language);
            scenario.libraryPosting = true;
            await evaluate(app + '.$stores.user.setActiveUser(' + JSON.stringify(user) + ')');
            await check('post library stays first and nearby search, radius and failure recovery work (' + language + ')', async () => {
                await mountModal('CreateOrEditPostModal', { postable_type: 'library', postable_id: fixtureLibrary.id });
                await evaluate("Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error){window.qaLocationSuccess=success;window.qaLocationError=error;}}});document.querySelector('[role=dialog] textarea').value='Keep location search draft';document.querySelector('[role=dialog] textarea').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-library-picker=location] > button').click()");
                await waitFor("document.querySelector('[data-preferred-library] button') && document.querySelector('[data-library-picker] li button')", 'pinned library and choices');
                assert.equal(await evaluate("qaHost.$refs.subject.locationLibrary"), null);
                assert.equal(await evaluate("document.querySelector('[data-preferred-library] [data-this-library]').innerText"), language === 'bn' ? '(এই পাঠাগার)' : '(This library)');
                assert(!await evaluate("document.querySelector('[data-preferred-library] h3')"));
                await waitFor("document.querySelector('[data-preferred-library] [data-library-icon]')", 'failed logo has a visible library icon');
                await evaluate("document.querySelector('[data-use-location] input').click();qaLocationSuccess({coords:{latitude:23.7,longitude:90.4}})");
                await waitFor("document.querySelector('[data-radius]')?.value === '10' && !document.querySelector('[data-library-picker] [role=status]')", 'nearby results');
                assert(await evaluate("document.querySelector('[data-use-location] input').checked"));
                assert.equal(scenario.locationSearchCalls.at(-1).query, '');
                assert.equal(scenario.locationSearchCalls.at(-1).input.radius_km, 10);
                for (const width of [1366, 390, 320]) {
                    await resize(width, 844);
                    assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                    assert(await evaluate("document.querySelector('[data-location-results]').firstElementChild.hasAttribute('data-preferred-library')"));
                    assert(await evaluate("getComputedStyle(document.querySelector('[data-preferred-library] button')).backgroundColor === 'rgb(255, 255, 255)'"));
                    await screenshot('library-locations-' + language + '-' + width, true);
                    if (width === 390) {
                        await evaluate("document.querySelector('[data-library-picker] li').scrollIntoView({block:'center'})");
                        await screenshot('library-locations-results-' + language, true);
                        await evaluate("document.querySelector('[data-preferred-library]').scrollIntoView({block:'center'})");
                    }
                }
                for (const radius of [25, 50]) {
                    await evaluate("document.querySelector('[data-radius]').value='" + radius + "';document.querySelector('[data-radius]').dispatchEvent(new Event('change',{bubbles:true}))");
                    await waitFor("document.querySelectorAll('[data-library-picker] li:not([data-preferred-library])').length === " + (radius === 25 ? 2 : 3), 'expanded radius');
                }
                await evaluate("document.querySelector('[data-library-picker] input').value='missing';document.querySelector('[data-library-picker] input').dispatchEvent(new Event('input',{bubbles:true}))");
                await waitFor("!document.querySelector('[data-library-picker] li:not([data-preferred-library])') && !document.querySelector('[data-library-picker] [role=status]')", 'empty nearby search');
                assert(await evaluate("!!document.querySelector('[data-preferred-library] button')"));
                scenario.locationSearchFail = 1;
                await evaluate("document.querySelector('[data-use-location] input').click()");
                await waitFor("document.querySelector('[data-search-error] button')", 'search failure');
                assert(!await evaluate("document.querySelector('[data-use-location] input').checked"));
                await evaluate("document.querySelector('[data-search-error] button').click()");
                await waitFor("!document.querySelector('[data-search-error]') && !document.querySelector('[data-library-picker] [role=status]')", 'search retry');
                await evaluate("document.querySelector('[data-use-location] input').click();qaLocationError({code:1})");
                await waitFor("document.querySelector('[data-location-error]')", 'denied location remains usable');
                assert.equal(await evaluate("document.querySelector('[role=dialog] textarea').value"), 'Keep location search draft');
                await evaluate("document.querySelector('[data-use-location] input').click()");
                await closeModal();
                const requestsBefore = scenario.locationSearchCalls.length;
                await evaluate("qaLocationSuccess({coords:{latitude:23.7,longitude:90.4}})");
                assert.equal(scenario.locationSearchCalls.length, requestsBefore);
                await mountModal('CreateOrEditPostModal', { postable_type: 'library', postable_id: 'other-wall', post: { id: 123, body: 'Existing wall post', postable_type: 'App\\Models\\Library', postable: fixtureLibrary } });
                await evaluate("document.querySelector('[data-library-picker] > button').click()");
                await waitFor("document.querySelector('[data-preferred-library] button')", 'original edit wall suggestion');
                assert.equal(scenario.locationSearchCalls.at(-1).input.preferred_library_id, String(fixtureLibrary.id));
                await evaluate("document.querySelector('[data-preferred-library] button').click()");
                await confirmModal();
                await waitFor("!document.querySelector('[role=dialog]')", 'location edit saved');
                const values = await evaluate("qaCalls.findLast(c=>c.type==='updateUserPost').values");
                assert.equal(values.location_library_id, String(fixtureLibrary.id));
                assert(!Object.hasOwn(values, 'library_id'));
                assert(!Object.hasOwn(values, 'latitude'));
                scenario.longLocationName = true;
                await mountModal('CreateOrEditPostModal', { postable_type: 'User' });
                await evaluate("document.querySelector('[data-library-picker] > button').click()");
                await waitFor("document.querySelector('[data-library-picker] li button')", 'long library name');
                await resize(320, 844);
                assert(await evaluate("document.querySelector('[data-location-results]').scrollWidth <= document.querySelector('[data-location-results]').clientWidth + 1"), 'long names wrap within the result list');
                await closeModal();
                scenario.longLocationName = false;
            });
        }
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'library-home') {
        for (const language of ['en', 'bn']) {
            await reset({}, '', language);
            scenario.libraryPosting = true;
            await evaluate("localStorage.setItem('token',JSON.stringify('reader-fixture-token'))");
            await navigate(base + '/');
            await waitFor("document.querySelector('.social-composer-prompt')", 'feed composer');
            await resize(390, 844);
            assert.equal(await evaluate("document.querySelector('.social-composer-prompt').innerText.trim()"), language === 'bn' ? 'একটি আলোচনা শুরু করুন' : 'Start a discussion');
            assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-composer-prompt')).textAlign"), 'center');
            await screenshot('discussion-composer-feed-' + language);
            await evaluate("document.querySelector('.social-composer-prompt').click()");
            await waitFor("document.querySelector('[role=dialog] textarea')", 'personal post editor');
            await press('Escape');
            await navigate(base + '/libraries/' + fixtureLibrary.id + '?source=qr');
            await check('library Home combines wall/place posts and preserves tabs (' + language + ')', async () => {
                await waitFor("document.querySelector('[data-tab=home][aria-current]') && document.querySelectorAll('.social-post').length === 3", 'combined library Home');
                assert.equal(await evaluate("document.querySelector('.post-feed').dataset.source"), '/api/libraries/' + fixtureLibrary.id + '/activity-posts');
                assert.equal(await evaluate("new Set([...document.querySelectorAll('[data-post-id]')].map(n=>n.dataset.postId)).size"), 3);
                await waitFor("document.querySelectorAll('[data-recent-books] h3').length === 2", 'recently added books');
                assert(await evaluate("Boolean(document.querySelector('.post-feed').compareDocumentPosition(document.querySelector('[data-recent-books]')) & Node.DOCUMENT_POSITION_FOLLOWING)"));
                assert(await evaluate("document.querySelector('.profile-posts').innerText.includes(" + JSON.stringify(language === 'bn' ? 'সাম্প্রতিক পোস্ট' : 'Recent posts') + ")"));
                assert(await evaluate("!!document.querySelector('.social-post-meta time') && !!document.querySelector('.social-post-meta .fa-location-dot')"));
                assert(await evaluate("document.querySelector('.social-post-wall-separator')?.textContent.trim() === '·'"));
                for (const width of [1366, 390, 320]) {
                    await resize(width, 844);
                    assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                    assert(await evaluate("[...document.querySelectorAll('.social-post-header')].every(header => header.querySelector('.social-post-identity').getBoundingClientRect().bottom <= header.querySelector('.social-post-meta').getBoundingClientRect().top + 1)"), 'time and place follow the author/wall row');
                    assert(await evaluate("!!document.querySelector('.profile-posts > .social-composer')"), 'Home composer is in the posts column');
                    assert(await evaluate("document.querySelector('.social-composer').getBoundingClientRect().bottom <= document.querySelector('.profile-posts h2').getBoundingClientRect().top"), 'Home composer precedes Recent posts');
                    if (width === 1366) assert(await evaluate("document.querySelector('.social-composer').getBoundingClientRect().left >= document.querySelector('.profile-summary').getBoundingClientRect().right"), 'Home composer is right of the introduction');
                    assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-composer-prompt')).textAlign"), 'center');
                    assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-composer-prompt')).borderTopColor"), 'rgb(91, 192, 222)');
                    assert(!await evaluate("document.querySelector('.social-composer-hint')"));
                    await screenshot('library-home-' + language + '-' + width);
                }
                for (const [tab, source] of [['posts', 'posts'], ['tagged', 'tagged-posts']]) {
                    await evaluate("document.querySelector('[data-tab=" + tab + "]').click()");
                    await waitFor("document.querySelector('.post-feed')?.dataset.source === '/api/libraries/765432/" + source + "'", tab + ' feed');
                    assert.equal(await evaluate("new URL(location.href).searchParams.get('tab')"), tab);
                }
                await evaluate("document.querySelector('[data-tab=about]').click()");
                await waitFor("document.querySelector('.guest-library')", 'full library info');
                await evaluate("document.querySelector('[data-tab=home]').click()");
                await waitFor("document.querySelectorAll('.social-post').length === 3", 'return to Home');
                assert.equal(await evaluate("new URL(location.href).searchParams.get('tab')"), null);
                assert.equal(await evaluate("new URL(location.href).searchParams.get('source')"), 'qr');
            });
        }
        await check('library Home retries an activity request without duplicate posts', async () => {
            scenario.libraryHome = { failRemaining: 1 };
            await navigate(base + '/libraries/' + fixtureLibrary.id);
            await waitFor("document.querySelector('.post-feed [role=alert]')", 'activity failure');
            await evaluate("document.querySelector('.post-feed-pagination button').click()");
            await waitFor("document.querySelectorAll('.social-post').length === 3", 'activity retry');
            assert.equal(await evaluate("document.querySelectorAll('[data-post-id]').length"), 3);
        });
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({ base, mockedBackend: true, results, errors, warnings }, null, 2));
        return;
    }
    if (process.env.ALORFERI_BROWSER_ONLY === 'library-posts') {
        await reset();
        await evaluate(app + '.$stores.user.setActiveUser(' + JSON.stringify(user) + ')');
        await checkLibraryPosting();
        scenario.libraryPosting = true;
        await evaluate("localStorage.setItem('token',JSON.stringify('reader-fixture-token'))");
        await navigate(base + '/libraries/' + fixtureLibrary.id + '?tab=tagged');
        await check('library tagged tab shows reader posts separately and preserves tab URLs at mobile sizes', async () => {
            await waitFor("document.querySelector('[data-tab=tagged][aria-current]') && document.querySelector('.social-post')", 'tagged posts tab');
            assert(await evaluate("document.querySelector('.social-post').innerText.includes('A reader tagged this library.')"));
            assert.equal(await evaluate("document.querySelector('.post-feed').getAttribute('data-source')"), '/api/libraries/' + fixtureLibrary.id + '/tagged-posts');
            for (const width of [1366, 390, 320]) {
                await resize(width, 844);
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                if (width < 600) assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-tab=tagged]')).whiteSpace"), 'nowrap');
                await screenshot('library-tagged-posts-' + width);
            }
            await evaluate("document.querySelector('[data-tab=posts]').click()");
            await waitFor("document.querySelector('.post-feed')?.getAttribute('data-source') === '/api/libraries/765432/posts'", 'official posts tab');
            assert.equal(await evaluate("new URL(location.href).searchParams.get('tab')"), 'posts');
        });
        assert.deepEqual(errors, [], 'Uncaught browser exceptions');
        assert.deepEqual(warnings, [], 'Unexpected browser warnings');
        fs.writeFileSync(output, JSON.stringify({base, mockedBackend:true, results, errors, warnings}, null, 2));
        return;
    }
    await check("SEO directory stays public with URL search, pagination, metadata and retry", async () => {
        for (const [lang, width] of [["bn", 390], ["en", 1200]]) {
            await reset({ directoryPages: true }, "", lang);
            await resize(width);
            await navigate(base + "/libraries");
            await waitFor("document.querySelector('.social-discovery-card h2 a')", "public library directory");
            assert.equal(await evaluate("location.pathname"), "/libraries");
            assert.equal(await evaluate("document.querySelectorAll('h1').length"), 1);
            assert.equal(await evaluate("document.querySelector('link[rel=canonical]').href"), "https://alorferi.com/libraries");
            assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
            await evaluate("document.querySelector('.social-pagination a[href*=page]').click()");
            await waitFor("location.search === '?page=2' && document.querySelector('link[rel=canonical]')?.href.endsWith('?page=2')", "directory pagination");
            await evaluate("(()=>{const input=document.querySelector('.social-search input');input.value='missing';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.social-search').requestSubmit()})()");
            await waitFor("location.search === '?term=missing' && document.querySelector('.ui-empty-state')", "public search empty state");
            assert.equal(await evaluate("document.querySelector('meta[name=robots]').content"), "noindex,follow");
            await evaluate("(()=>{const input=document.querySelector('.social-search input');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('.social-search').requestSubmit()})()");
            await waitFor("document.querySelector('.social-discovery-card h2 a')", "directory restore");
            await evaluate("document.querySelector('.social-discovery-card h2 a').click()");
            await waitFor("document.querySelector('.guest-profile h1')", "directory profile destination");
            assert.equal(await evaluate("document.querySelectorAll('link[rel=canonical]').length"), 1);
            assert.equal(await evaluate("document.querySelector('link[rel=canonical]').href"), "https://alorferi.com/cleanup-fixture-library");
            await evaluate("window.__ALORFERI_TEST__.app.$router.push('/login')");
            await waitFor("location.pathname === '/login' && document.querySelector('meta[name=robots]')?.content === 'noindex,follow'", "account metadata");
            assert(!await evaluate("!!document.querySelector('link[rel=canonical]')"));
        }
        await reset({ directoryError: true });
        await navigate(base + "/libraries");
        await waitFor("document.querySelector('.ui-empty-state[role=alert] button')", "directory failure");
        scenario.directoryError = false;
        await evaluate("document.querySelector('.ui-empty-state[role=alert] button').click()");
        await waitFor("document.querySelector('.social-discovery-card h2 a')", "directory recovery");
    });
    await check("guest previews are limited, dismissible and responsive on both kinds of URL", async () => {
        await reset({}, "", "bn");
        for (const route of ["/libraries/" + fixtureLibrary.id, "/users/" + fixtureReader.id, "/test.reader", "/cleanup-fixture-library"]) {
            const library = route.includes("librar");
            await resize(library ? 390 : 1200);
            await navigate(base + route);
            await waitFor("document.querySelector('.guest-profile h1')", "public profile");
            assert(await evaluate("!!document.querySelector('.app-navbar .guest-profile-actions')"));
            assert(!await evaluate("document.querySelector('.app-navbar :is(.ui-mobile-toggle, #collapsibleNavbar, .cart_item_count)')"));
            assert.equal(await evaluate("document.querySelector('.guest-profile h1').innerText"), library ? fixtureLibrary.name : fixtureReader.name);
            assert.equal(await evaluate("document.body.innerText.includes('১০৩')"), library);
            assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
            if (route === "/cleanup-fixture-library") await screenshot("preview");
            await evaluate("document.querySelector('.profile-avatar').click()");
            await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "login dialog");
            await press("Escape");
            await waitFor("!document.querySelector('[role=dialog]')", "dismiss login");
            assert.equal(await evaluate("location.pathname"), route);
        }
        assert(requests.slice(requestStart).every(r => r.path.startsWith("/api/public/") && !r.authorization));
        await navigate(base + "/missing-reader");
        await waitFor("document.querySelector('.guest-profile [role=alert]')", "unavailable profile");
        assert(!await evaluate("document.querySelector('.guest-profile h1')"));
    });
    await check("public profile header keeps both auth dialogs and language controls in reach", async () => {
        await reset({}, "", "bn");
        const route = "/cleanup-fixture-library?tab=about";
        await navigate(base + route);
        await waitFor("document.querySelector('.guest-profile h1')", "guest library");
        assert.deepEqual(await evaluate("[...document.querySelectorAll('.app-navbar a')].map(a => a.pathname)"), ["/"]);
        assert(await evaluate("!!document.querySelector('.social-footer a[href=\"" + company.contact + "\"]')"));
        for (const lang of ["bn", "en"]) {
            await evaluate(`document.querySelector('.guest-profile-actions [lang=${lang}]').click()`);
            await waitFor(`document.documentElement.lang === '${lang}'`, "header language");
            assert.deepEqual(await evaluate("[...document.querySelectorAll('.guest-profile-actions > button')].map(b => b.innerText)"),
                lang === "bn" ? ["লগইন", "নিবন্ধন করুন"] : ["Login", "Sign Up"]);
            for (const width of [320, 390, 768, 1366]) {
                await resize(width, 840);
                const controls = await evaluate(`[...document.querySelectorAll('.app-navbar a, .app-navbar button')]
                    .map(el => el.getBoundingClientRect().toJSON())`);
                assert.equal(controls.length, 5);
                assert(controls.every((box, i) => box.height >= 44 && box.bottom <= 64 && box.right <= width &&
                    box.left >= (i ? controls[i - 1].right : 0)), JSON.stringify({ lang, width, controls }));
                if (width === 320 || width === 1366) await screenshot("profile-nav-" + lang + "-" + width);
            }
        }
        await evaluate("document.querySelector('.guest-profile-actions .ui-button-outline-primary').click()");
        await waitFor("document.querySelector('[role=dialog] #reader-first-name')", "header signup");
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "dismiss signup");
        await resize(320, 760);
        await evaluate("document.querySelector('.guest-profile-actions .ui-button-primary').click()");
        await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "header login");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.social-main .profile-tabs [data-tab=about][aria-current]')", "authenticated About");
        assert.equal(await evaluate("location.pathname + location.search"), route);
        assert(!await evaluate("document.querySelector('.guest-profile-actions')"));
    });
    await check("guest contact links and three activity cards stay public while details require login", async () => {
        await reset({}, "", "en");
        await navigate(base + "/cleanup-fixture-library");
        await waitFor("document.querySelectorAll('.guest-card').length === 3", "activity preview");
        assert.equal(await evaluate("document.querySelector('.guest-contact a').getAttribute('href')"), "tel:+8801700000000");
        for (const width of [320, 390, 768, 1366]) {
            await resize(width, 900);
            assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
        }
        for (const selector of [".guest-book", ".guest-engage button"]) {
            await evaluate("document.querySelector('" + selector + "').click()");
            await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "activity login");
            await press("Escape");
            await waitFor("!document.querySelector('[role=dialog]')", "dismiss");
        }
        assert.equal(requests.slice(requestStart).filter(r => r.path.endsWith("/activities") && r.method === "GET").length, 0);
        assert.equal(requests.slice(requestStart).filter(r => r.path.endsWith("/reader-page") && r.method === "GET").length, 1);
    });
    await check("library information, QR and More preserve the library through logout and a second login", async () => {
        await reset({ aliases: true }, "", "bn");
        const path = "/cleanup-fixture-library";
        const url = base + path + "?source=share#library";
        await navigate(url);
        for (const signedIn of [false, true]) {
            await waitFor("document.querySelectorAll('.guest-card').length === 3 && document.querySelector('.guest-contact .library-about-qr')?.naturalWidth > 0", "library overview");
            assert.equal(await evaluate("document.querySelector('.profile-tabs [aria-current]').innerText.trim()"), "তথ্য");
            assert.equal(await evaluate("document.querySelector('#library-share-link').value"), "https://alorferi.com" + path);
            assert.equal(await evaluate("document.body.innerText.includes('সাম্প্রতিক কার্যক্রম')"), false);
            assert.equal(await evaluate("document.querySelectorAll('.library-more').length"), 2);
            assert.equal(await evaluate("document.body.innerText.includes('library@example.test')"), signedIn);
            await evaluate("window.scrollTo(0, 0)");
            for (const width of [320, 1366]) {
                await resize(width, 900);
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
                if (width === 1366 || signedIn) await screenshot("library-info-" + (signedIn ? "signed" : "guest") + "-" + width);
            }
            await evaluate("document.querySelectorAll('.library-more')[1].click()");
            if (!signedIn) {
                await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "More login");
                await loginValues();
                await submitLogin();
            }
            await waitFor("document.querySelector('.post-feed') && location.search.includes('tab=posts')", "all posts");
            if (signedIn) break;
            const postsUrl = await evaluate("location.href");
            assert.equal(postsUrl, base + path + "?source=share&tab=posts#library");
            await evaluate("document.querySelector('#navbarDropdown').click()");
            await evaluate("document.querySelector(" + JSON.stringify(await logoutSelector()) + ").click()");
            await waitFor("document.querySelector('[role=dialog] #reader-login-username') && document.querySelector('.guest-library')", "logout over public info");
            assert.equal(await evaluate("location.href"), postsUrl);
            assert(!await evaluate("document.querySelector('.post-feed') || localStorage.getItem('activeUser')"));
            await evaluate("document.querySelector('.reader-create-button').click()");
            await waitFor("document.querySelector('[role=dialog] #reader-first-name')", "switch to signup");
            await evaluate("document.querySelector('.reader-create-button').click()");
            await waitFor("document.querySelector('#reader-login-username')", "switch back to login");
            await loginValues();
            await submitLogin();
            await waitFor("document.querySelector('.post-feed')", "resume posts");
            assert.equal(await evaluate("location.href"), postsUrl);
            await evaluate("document.querySelector('[data-tab=about]').click()");
            await waitFor("document.querySelector('.guest-library')", "back to info");
            assert.equal(await evaluate("location.href"), url);
        }
        await evaluate("document.querySelector('[data-tab=about]').click()");
        await waitFor("document.querySelector('.library-more')", "more books");
        await evaluate("document.querySelector('.library-more').click()");
        await waitFor("document.querySelector('.profile-directory') && location.search.includes('tab=books')", "book directory");
    });
    await check("logout hides protected content and resumes the same page after dismissal and login", async () => {
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        const url = base + "/users?term=reader#list";
        await navigate(url);
        await waitFor("document.querySelector('.social-layout #social-main')", "protected readers");
        await evaluate("document.querySelector('#navbarDropdown').click()");
        await evaluate("document.querySelector(" + JSON.stringify(await logoutSelector()) + ").click()");
        await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "protected logout");
        await reloadPage();
        await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "protected page after reload");
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "dismiss login");
        assert.equal(await evaluate("location.href"), url);
        assert(!await evaluate("document.querySelector('.social-layout')"));
        await evaluate("document.querySelector('main .ui-button-primary').click()");
        await waitFor("document.querySelector('[role=dialog] #reader-login-username')", "reopen login");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.social-layout #social-main')", "resume readers");
        assert.equal(await evaluate("location.href"), url);
    });
    await check("guest introduction stays beside activity on desktop, stacks on mobile and opens About after login", async () => {
        for (const lang of ["bn", "en"]) {
            await reset({ noPublicContacts: true }, "", lang);
            await navigate(base + "/cleanup-fixture-library");
            await waitFor("document.querySelectorAll('.guest-card').length === 3", "guest activity");
            const intro = await evaluate("document.querySelector('.guest-intro').innerText");
            assert(intro.includes("Read together"));
            assert(intro.includes(lang === "bn" ? "১০৩টি বই" : "103 books"));
            assert(intro.includes(lang === "bn" ? "বিস্তারিত দেখতে লগইন করুন" : "Log in to see details"));
            for (const [width, height] of [[390, 800], [1280, 350], [1280, 900]]) {
                await resize(width, height);
                const [card, feed] = await evaluate(`['.guest-contact', '.guest-activity'].map(selector => {
                    const el = document.querySelector(selector);
                    return { ...el.getBoundingClientRect().toJSON(), position: getComputedStyle(el).position };
                })`);
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
                assert.equal(card.position, width === 1280 && height === 900 ? "sticky" : "static");
                if (width === 390) assert(card.bottom < feed.top);
                else {
                    assert(card.right < feed.left && card.top === feed.top);
                    assert(Math.abs(card.width / (card.width + feed.width) - 0.35) < 0.01);
                }
            }
        }
        await evaluate("document.querySelector('.guest-intro button').click()");
        await waitFor("document.querySelector('#reader-login-username')", "introduction login");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.social-main .profile-tabs [data-tab=about][aria-current]')", "library About");
        assert.equal(await evaluate("location.search"), "?tab=about");
    });
    await check("current username replaces ID and historical links, preserving sections and QR targets", async () => {
        await reset({ aliases: true });
        for (const [source, target] of [["/old-library", "/cleanup-fixture-library"], ["/users/" + fixtureReader.id, "/test.reader"], ["/libraries/" + fixtureLibrary.id, "/cleanup-fixture-library"]]) {
            await navigate(base + source + "?tab=about#section");
            await waitFor("document.querySelector('.profile-share')", "username preview");
            assert.equal(await evaluate("location.href"), base + target + "?tab=about#section");
            await evaluate("document.querySelector('.profile-share').click()");
            await waitFor("document.querySelector('.profile-sharing img')?.naturalWidth > 180", "username QR");
            assert.equal(await evaluate("document.querySelector('#profile-public-link').value"), "https://alorferi.com" + target);
            await press("Escape");
            await waitFor("!document.querySelector('[role=dialog]')", "dismiss QR");
        }
        await evaluate("document.querySelector('.profile-priorities .profile-primary').click()");
        await waitFor("document.querySelector('#reader-login-username')", "login with username");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.directory-row')", "username books");
        assert.equal(await evaluate("location.pathname"), "/cleanup-fixture-library");
        await evaluate("document.querySelector('.profile-share').click()");
        await waitFor("document.querySelector('#profile-public-link')", "signed in share");
        assert.equal(await evaluate("document.querySelector('#profile-public-link').value"), "https://alorferi.com" + "/cleanup-fixture-library");
    });
    await check("dialog login returns to the library without replaying follow", async () => {
        await reset();
        await navigate(base + "/cleanup-fixture-library?from=/courses");
        await waitFor("document.querySelector('.guest-profile article .profile-follow')", "guest follow");
        await evaluate("document.querySelector('.guest-profile article .profile-follow').click()");
        await waitFor("document.querySelector('#reader-login-username')", "embedded login");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.social-identity') && !document.querySelector('[role=dialog]')", "authenticated library");
        assert.equal(await evaluate("location.pathname"), "/cleanup-fixture-library");
        assert(!requests.slice(requestStart).some(r => r.method === "POST" && r.path.includes("follow")));
    });
    await check("guest QR and book search preserve the profile through login and retry", async () => {
        await reset({ membership: "visitor", failBooks: true, emptySearch: true });
        await resize(320, 760);
        await navigate(base + "/cleanup-fixture-library");
        await waitFor("document.querySelector('.profile-share')", "public share");
        await evaluate("document.querySelector('.profile-share').click()");
        await waitFor("document.querySelector('.profile-sharing img')?.naturalWidth > 180", "QR code");
        assert.equal(await evaluate("document.querySelector('#profile-public-link').value"), "https://alorferi.com" + "/libraries/" + fixtureLibrary.id);
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "dismiss QR");
        await evaluate("document.querySelector('.profile-priorities .profile-primary').click()");
        await waitFor("document.querySelector('#reader-login-username')", "login for books");
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.profile-directory [role=alert]')", "failed book request");
        assert(await evaluate("document.activeElement.matches('.profile-directory input')"));
        assert(await evaluate("document.querySelector('.profile-secondary').innerText.trim()==='Join library'"));
        assert(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
        scenario.failBooks = false;
        await evaluate("document.querySelector('.profile-directory button').click()");
        await waitFor("document.querySelector('.directory-row')", "book retry");
        await evaluate("const q=document.querySelector('.profile-directory input');q.value='missing';q.dispatchEvent(new Event('input',{bubbles:true}))");
        await waitFor("document.querySelector('.profile-directory .ui-empty-state')?.innerText.includes('No matches')", "empty results");
        assert(!requests.slice(requestStart).some(r => r.method === "POST" && r.path.includes("member-requests")));
        for (const membership of ["manager", "pending", "member"]) {
            scenario.membership = membership;
            await navigate(base + "/libraries/" + fixtureLibrary.id);
            await waitFor("document.querySelector('.profile-priorities')", "library actions");
            const actions = await evaluate("document.querySelector('.profile-priorities').innerText");
            assert(actions.includes({ manager: "Edit library", pending: "Request sent", member: "Member" }[membership]), actions);
            assert.equal(await evaluate("!!document.querySelector('.profile-change-cover')"), membership === "manager");
        }
        await navigate(base + "/users/me");
        await waitFor("document.querySelector('.profile-change-cover')", "reader edit");
        assert(!await evaluate("document.querySelector('.profile-follow')"));
    });
    await check("embedded signup, OTP and required email verification return to a reader alias", async () => {
        await reset({ registration: "otc", verify: true });
        await resize(375, 720);
        await navigate(base + "/test.reader");
        await waitFor("document.querySelector('.profile-avatar')", "guest reader");
        await evaluate("document.querySelector('.profile-avatar').click()");
        await waitFor("document.querySelector('.reader-create-button')", "switch to signup");
        await evaluate("document.querySelector('.reader-create-button').click()");
        await waitFor("document.querySelector('[role=dialog] #reader-first-name')", "embedded signup");
        await screenshot("signup-dialog");
        await signupValues();
        await submitSignup();
        await waitFor("document.querySelector('#reader-signup-code')", "embedded OTP");
        await setInputs({ "reader-signup-code": "012345" });
        await submitSignup();
        await waitFor("location.pathname === '/verify-email' && document.querySelector('form button:not(:disabled)')", "required email verification");
        assert.equal(count("/api/searches/test.reader", "GET"), 0);
        await evaluate("document.querySelector('form').requestSubmit()");
        await waitFor("document.querySelector('[autocomplete=one-time-code]')", "email code");
        await evaluate("(()=>{const field=document.querySelector('[autocomplete=one-time-code]');field.value='012345';field.dispatchEvent(new Event('input'));field.form.requestSubmit()})()");
        await waitFor("location.pathname === '/test.reader' && document.querySelector('.social-identity')?.innerText.includes('Cleanup Reader')", "authenticated reader");
        assert(!requests.slice(requestStart).some(r => r.path.includes("memberships")));
        await resize(1200);
    });
    if (!process.env.UI_SMOKE_ONLY) {
        await check("first visit defaults to Bangla and remembers an English selection", async () => {
            await reset({}, "", null);
            assert.equal(await evaluate("document.documentElement.lang"), "bn");
            assert.equal(await evaluate(app + ".$i18n.locale"), "bn");
            assert.match(await evaluate("document.querySelector('.reader-story').innerText"), /পাঠাগারভিত্তিক/);
            await evaluate("document.querySelector('.reader-language button[lang=en]').click()");
            await waitFor("document.documentElement.lang === 'en'", "switch to English");
            await reloadPage();
            await waitFor("document.querySelector('.reader-login-card') && document.documentElement.lang === 'en'", "saved English");
            assert.equal(await evaluate(app + ".$i18n.locale"), "en");
        });
        await resize(1440, 900);
        await check("warm library homepage preserves its design and places signup below login", async () => {
            assert.equal(await evaluate("document.documentElement.lang"), "en");
            assert.match(await evaluate("document.querySelector('h1').innerText"), /Where readers/);
            assert.match(
                await evaluate("document.querySelector('.reader-story').innerText"),
                /library-based social network/i
            );
            assert.equal(
                await evaluate("getComputedStyle(document.querySelector('.reader-page')).backgroundColor"),
                "rgb(247, 244, 236)"
            );
            await waitFor(
                "document.querySelector('.reader-illustration')?.naturalWidth > 0 && document.querySelector('.reader-illustration').src.includes('home-readers-bench')",
                "bench illustration loaded"
            );
            assert.match(await evaluate("document.querySelector('.reader-card h2').innerText"), /Welcome back, reader/);
            const placement = await evaluate(
                "(() => {const login=document.querySelector('.reader-submit').getBoundingClientRect(),create=document.querySelector('.reader-create-button').getBoundingClientRect();return {gap:create.y-login.bottom,diff:Math.abs(create.width-login.width),text:document.querySelector('.reader-submit').innerText};})()"
            );
            assert(placement.gap >= 10 && placement.gap <= 16);
            assert(placement.diff < 1);
            assert.match(placement.text, /Log in to your community/);
            assert.equal(await evaluate("getComputedStyle(document.querySelector('#app > nav')).display"), "none");
            assert.equal(await evaluate("getComputedStyle(document.querySelector('.app-footer')).display"), "none");
            assert.equal(
                await evaluate("!!document.querySelector('.reader-page [role=tablist],#reader-first-name')"),
                false
            );
            assert.equal(
                await evaluate("document.querySelector('meta[name=viewport]').content.includes('user-scalable=no')"),
                false
            );
            assert.equal(
                await evaluate("document.querySelector('.reader-create-button').getAttribute('href')"),
                "/register"
            );
            await screenshot("desktop-login");
        });
        await check("responsive separate login/signup pages at 320, 360, 390, 768, 1024 and 1440 pixels", async () => {
            for (const width of [320, 360, 390, 768, 1024, 1440]) {
                await resize(width, width < 800 ? 844 : 900);
                for (const mode of ["login", "signup"]) {
                    if (mode === "login") {
                        if (await evaluate("location.pathname !== '/'"))
                            await evaluate("void " + app + ".$router.push({name:'home'})");
                        await waitFor("document.querySelector('.reader-login-card')", "login layout");
                    } else await openSignup();
                    const layout = await evaluate(
                        `(() => {const card=document.querySelector('.reader-card').getBoundingClientRect(),story=document.querySelector('.reader-story')?.getBoundingClientRect();return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,card:{x:card.x,y:card.y,right:card.right,bottom:card.bottom},story:story&&{x:story.x,bottom:story.bottom}};})()`
                    );
                    assert(layout.overflow <= 1, `${width}/${mode}: horizontal overflow ${layout.overflow}`);
                    assert(layout.card.x >= 0 && layout.card.right <= layout.width + 1);
                    if (mode === "login") {
                        if (width <= 959) assert(layout.card.y >= layout.story.bottom);
                        else assert(layout.story.x < layout.card.x);
                        await waitFor(
                            "document.querySelector('.reader-illustration')?.naturalWidth > 0 && document.querySelector('.reader-illustration').src.includes('home-readers-bench')",
                            "responsive bench illustration"
                        );
                        if (width <= 959)
                            assert(
                                await evaluate(
                                    "document.querySelector('.reader-art').getBoundingClientRect().y >= document.querySelector('.reader-login-card').getBoundingClientRect().bottom"
                                )
                            );
                    }
                }
            }
            await screenshot("desktop-signup");
            await resize(390, 844);
            await screenshot("mobile-signup");
            await evaluate("document.querySelector('.reader-account-link a').click()");
            await waitFor("document.querySelector('.reader-login-card')", "back to login");
            await screenshot("mobile-login");
        });
        await check("public auth: centered hero and matching signup panels in English and Bengali", async () => {
            for (const language of ["en", "bn"]) {
                await evaluate("document.querySelector('.reader-language [lang=" + language + "]').click()");
                await waitFor("document.documentElement.lang === " + JSON.stringify(language), "auth layout language");
                for (const width of [320, 360, 390, 768, 959, 960, 1024, 1366, 1440, 1920]) {
                    await resize(width, width === 1366 ? 768 : width < 960 ? 844 : 900);
                    const layouts = [];
                    for (const route of ["/", "/register"]) {
                        await evaluate("void " + app + ".$router.push(" + JSON.stringify(route) + ")");
                        await waitFor("document.querySelector(" + JSON.stringify(route === "/" ? ".reader-login-card" : ".reader-register-card") + ")", "shared auth page");
                        await waitFor("document.querySelector('.reader-illustration')?.naturalWidth > 0", "shared auth illustration");
                        await evaluate("window.scrollTo(0, 0)");
                        const layout = await evaluate(`(() => {
                            const rect = selector => {
                                const r = document.querySelector(selector).getBoundingClientRect();
                                return {x:r.x,y:r.y,width:r.width,right:r.right,bottom:r.bottom,center:r.x+r.width/2};
                            };
                            return {
                                main:rect('.reader-main'), hero:rect('.reader-story'), title:rect('.reader-hero-title'),
                                description:rect('.reader-description'), values:rect('.reader-values'),
                                art:rect('.reader-illustration'), caption:rect('.reader-art p'),
                                panel:rect('.reader-auth-panel'), card:rect('.reader-card'),
                                brand:rect('.reader-brand'), button:rect('.reader-submit'), secondary:rect('.reader-create-button'),
                                h1:document.querySelectorAll('.reader-page h1').length,
                                heading:document.querySelector('.reader-card-intro').style.textAlign || getComputedStyle(document.querySelector('.reader-card-intro')).textAlign,
                                alignment:getComputedStyle(document.querySelector('.reader-story')).textAlign,
                                overflow:document.documentElement.scrollWidth-innerWidth,
                            };
                        })()`);
                        const label = `${language}/${width}/${route}`;
                        await checkGooglePlay(".reader-auth-panel", language);
                        assert(layout.overflow <= 1, label + " horizontal overflow");
                        assert.equal(layout.h1, 1, label + " one page heading");
                        assert.equal(layout.alignment, "center", label + " centered story");
                        assert.equal(layout.heading, "left", label + " readable form introduction");
                        for (const element of ["title", "description", "values", "art", "caption"])
                            assert(Math.abs(layout[element].center-layout.hero.center) <= 1, label + " centered " + element);
                        assert(Math.abs(layout.button.width-layout.secondary.width) <= 1, label + " full-width secondary action");
                        if (width >= 960) {
                            assert(layout.hero.right <= layout.panel.x + 1, label + " split columns");
                            assert(layout.art.width <= 601 && layout.art.bottom-layout.art.y <= 321, label + " balanced illustration");
                            if (route === "/" && width === 1366) assert(layout.button.bottom < 768, label + " visible login action");
                        } else {
                            assert(layout.card.y >= layout.hero.bottom, label + " form follows introduction");
                            assert(layout.art.y >= layout.card.bottom, label + " art follows form");
                        }
                        layouts.push(layout);
                        if ([390, 1440].includes(width)) await screenshot(`auth-layout-${language}-${route === "/" ? "home" : "signup"}-${width}`);
                    }
                    for (const element of ["panel", "card", "brand"])
                        for (const key of ["x", "width"])
                            assert(Math.abs(layouts[0][element][key]-layouts[1][element][key]) <= 1, `${language}/${width} matching ${element} ${key}`);
                }
            }
            await evaluate("document.querySelector('.reader-language [lang=en]').click()");
            await waitFor("document.documentElement.lang === 'en'", "restore English auth");
        });
        await check("signup navigation, direct refresh, browser back and keyboard controls work", async () => {
            await reset({}, "?from=%2Fcourses");
            await evaluate("document.querySelector('.reader-create-button').focus()");
            await send("Input.dispatchKeyEvent", {
                type: "keyDown",
                key: "Enter",
                code: "Enter",
                windowsVirtualKeyCode: 13,
            });
            await send("Input.dispatchKeyEvent", {
                type: "keyUp",
                key: "Enter",
                code: "Enter",
                windowsVirtualKeyCode: 13,
            });
            await waitFor(
                "location.pathname === '/register' && document.querySelector('#reader-first-name')",
                "keyboard signup navigation"
            );
            assert.equal(await evaluate("new URL(location.href).searchParams.get('from')"), "/courses");
            await reloadPage();
            await waitFor("document.querySelector('.reader-register-card')", "direct signup refresh");
            assert.equal(await evaluate("document.querySelector('#reader-dob').value"), "");
            assert.equal(
                await evaluate(
                    "[...document.querySelectorAll('.reader-page input,.reader-page select')].every(e=>e.labels.length>0)"
                ),
                true
            );
            assert.equal(
                await evaluate("document.querySelector('#reader-signup-password').autocomplete"),
                "new-password"
            );
            assert.equal(await evaluate("document.querySelector('.reader-privacy-note a').target"), "_blank");
            await evaluate("document.querySelector('[aria-controls=reader-signup-password]').click()");
            assert.equal(await evaluate("document.querySelector('#reader-signup-password').type"), "text");
            await evaluate("document.querySelector('.reader-account-link a').click()");
            await waitFor("document.querySelector('.reader-login-card')", "existing account link");
            assert.equal(await evaluate("new URL(location.href).searchParams.get('from')"), "/courses");
            await evaluate("document.querySelector('[aria-controls=reader-login-password]').click()");
            assert.equal(await evaluate("document.querySelector('#reader-login-password').type"), "text");
            await evaluate("history.back()");
            await waitFor(
                "location.pathname === '/register' && document.querySelector('.reader-register-card')",
                "browser back"
            );
        });
        await check("Bengali language is shared between auth pages and survives refresh", async () => {
            await reset();
            const passwordHint = "document.querySelector('#reader-login-password:placeholder-shown')?.placeholder";
            assert.equal(await evaluate(passwordHint), "Enter your password");
            await evaluate("document.querySelector('.reader-language button[lang=bn]').click()");
            await waitFor("document.documentElement.lang === 'bn'", "Bengali homepage");
            assert.equal(await evaluate(passwordHint), "আপনার পাসওয়ার্ড লিখুন");
            assert.match(await evaluate("document.querySelector('.reader-story').innerText"), /পাঠাগারভিত্তিক/);
            await screenshot("mobile-bengali-login");
            await openSignup();
            assert.equal(await evaluate("document.documentElement.lang"), "bn");
            await screenshot("mobile-bengali-signup");
            await reloadPage();
            await waitFor(
                "document.documentElement.lang === 'bn' && document.querySelector('.reader-register-card')",
                "saved Bengali signup"
            );
            for (const url of [company.about, company.careers, company.contact]) {
                const link = await evaluate(
                    `(() => {const a=[...document.querySelectorAll('.reader-footer a')].find(a=>a.href===${JSON.stringify(
                        url
                    )});return a&&{target:a.target,rel:a.rel};})()`
                );
                assert.equal(link.target, "_blank");
                assert.match(link.rel, /noopener/);
            }
        });
        await check("native required fields stop empty login and signup submissions", async () => {
            await reset();
            await submitLogin();
            assert.equal(count("/api/auth/login"), 0);
            assert.equal(await evaluate("document.activeElement.id"), "reader-login-username");
            await signupValues();
            await setInputs({ "reader-signup-username": "" });
            await submitSignup();
            assert.equal(count("/api/auth/register-with-username"), 0);
            assert.equal(await evaluate("document.activeElement.id"), "reader-signup-username");
        });
        await check("invalid credentials show a localized error without losing input", async () => {
            await reset({ login: "invalid" });
            await loginValues();
            await submitLogin();
            await waitFor("document.querySelector('.reader-login-card [role=alert]')", "credential error");
            assert.match(
                await evaluate("document.querySelector('.reader-login-card [role=alert]').innerText"),
                /don’t match/
            );
            assert.equal(await evaluate("document.querySelector('#reader-login-password').value"), fixturePassword);
            await evaluate("document.querySelector('.reader-language button[lang=bn]').click()");
            await waitFor(
                "document.querySelector('.reader-login-card [role=alert]').innerText.includes('মিলছে না')",
                "localized credential error"
            );
        });
        await check("server field errors are associated and focus the invalid input", async () => {
            await reset({ login: "fields" });
            await loginValues();
            await submitLogin();
            await waitFor(
                "document.querySelector('#reader-login-username').getAttribute('aria-invalid') === 'true'",
                "field error"
            );
            assert.equal(await evaluate("document.activeElement.id"), "reader-login-username");
            assert.equal(
                await evaluate(
                    "document.getElementById(document.querySelector('#reader-login-username').getAttribute('aria-describedby')).innerText"
                ),
                "This account could not be found."
            );
        });
        await check("network failures and rate limits recover without crashes", async () => {
            for (const mode of ["network", "rate"]) {
                await reset({ login: mode });
                await loginValues();
                await submitLogin();
                await waitFor("document.querySelector('.reader-login-card [role=alert]')", mode + " error");
                const message = await evaluate("document.querySelector('.reader-login-card [role=alert]').innerText");
                assert.match(message, mode === "network" ? /couldn’t connect/ : /Too many attempts/);
                assert.equal(
                    await evaluate("document.querySelector('.reader-login-card button[type=submit]').disabled"),
                    false
                );
            }
        });
        await check("profile failure leaves visitor UI intact and persists no token", async () => {
            await reset({ profile: "fail" });
            await loginValues();
            await submitLogin();
            await waitFor("document.querySelector('.reader-login-card [role=alert]')", "profile failure");
            assert.match(
                await evaluate("document.querySelector('.reader-login-card [role=alert]').innerText"),
                /couldn’t load your profile/
            );
            assert.equal(await evaluate("localStorage.getItem('token')"), null);
            assert.equal(await evaluate(app + ".$testStore.getters.isLoggedIn"), false);
            assert.equal(await evaluate("!!document.querySelector('.reader-page')"), true);
        });
        await check("fresh login waits for profile, prevents duplicate submits and renders the feed", async () => {
            await reset({ profile: "hold" });
            await loginValues();
            await evaluate(
                "(() => {const f=document.querySelector('.reader-login-card form');f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));})()"
            );
            for (let i = 0; i < 100 && !heldProfiles.length; i++) await delay(50);
            assert(heldProfiles.length);
            assert.equal(count("/api/auth/login"), 1);
            assert.equal(await evaluate(app + ".$testStore.getters.isLoggedIn"), false);
            assert.equal(await evaluate("localStorage.getItem('token')"), null);
            assert.equal(
                await evaluate("document.querySelector('.reader-login-card button[type=submit]').disabled"),
                true
            );
            assert.equal(
                requests.slice(requestStart).find((r) => r.path.endsWith("/api/auth/me") && r.method === "GET")
                    .authorization,
                "Bearer reader-fixture-token"
            );
            await replyApi(heldProfiles.shift(), 200, { data: { attributes: user } });
            await waitFeed();
            scenario.profile = "ok";
            await reloadPage();
            await waitFeed();
            assert(
                !(await evaluate(
                    `Object.values(localStorage).some(value=>value.includes(${JSON.stringify(fixturePassword)}))`
                ))
            );
        });
        await check("signup validation preserves entered details", async () => {
            await reset({ registration: "fields" });
            await signupValues();
            await submitSignup();
            await waitFor(
                "document.querySelector('#reader-signup-username').getAttribute('aria-invalid') === 'true'",
                "signup field error"
            );
            assert.equal(await evaluate("document.activeElement.id"), "reader-signup-username");
            assert.equal(await evaluate("document.querySelector('#reader-first-name').value"), "Reader");
            assert.equal(await evaluate("document.querySelector('#reader-signup-password').value"), fixturePassword);
        });
        await check("new signup uses existing payload and signs in from a fresh profile", async () => {
            await reset();
            await signupValues();
            await submitSignup();
            await waitFeed();
            const registration = requests
                .slice(requestStart)
                .find((r) => r.path.endsWith("/api/auth/register-with-username") && r.method === "POST");
            assert.deepEqual(
                Object.keys(registration.data).sort(),
                ["dob", "first_name", "gender", "password", "surname", "username"].sort()
            );
            assert.equal(registration.data.dob, "1998-06-12");
            assert.equal(registration.data.gender, "o");
            assert.equal(registration.code, "");
            assert.equal(count("/api/auth/login"), 1);
            // Signup loads the profile, then the protected route refreshes email verification.
            assert.equal(count("/api/auth/me", "GET"), 2);
        });
        await check("inline verification supports rejected/expired codes, resend and leading-zero paste", async () => {
            await reset({ registration: "otc" });
            await signupValues();
            await submitSignup();
            await waitFor("document.querySelector('#reader-signup-code')", "verification step");
            assert.equal(await evaluate("document.querySelector('#reader-signup-code').autocomplete"), "one-time-code");
            await setInputs({ "reader-signup-code": "999999" });
            await submitSignup();
            await waitFor(
                "document.querySelector('#reader-signup-code').getAttribute('aria-invalid') === 'true'",
                "rejected code"
            );
            await waitFor(
                "document.querySelector('.reader-code-actions button').disabled === false",
                "expired code resend"
            );
            assert.equal(
                await evaluate("document.querySelector('.reader-register-card button[type=submit]').disabled"),
                true
            );
            await evaluate("document.querySelector('.reader-code-actions button').click()");
            await waitFor(
                "document.querySelector('#reader-signup-code').getAttribute('aria-invalid') !== 'true' && document.querySelector('.reader-code-actions button').disabled",
                "resent code"
            );
            await evaluate(
                "(() => {const data=new DataTransfer();data.setData('text/plain','012 345');document.querySelector('#reader-signup-code').dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));})()"
            );
            assert.equal(await evaluate("document.querySelector('#reader-signup-code').value"), "012345");
            await submitSignup();
            await waitFeed();
            const registration = requests
                .slice(requestStart)
                .filter((r) => r.path.endsWith("/api/auth/register-with-username") && r.method === "POST");
            assert.deepEqual(
                registration.map((r) => r.code),
                ["", "999999", "", "012345"]
            );
        });
        await check("verification edit keeps signup details and language changes keep the challenge", async () => {
            await reset({ registration: "otc" });
            await signupValues();
            await submitSignup();
            await waitFor("document.querySelector('#reader-signup-code')", "verification");
            await evaluate("document.querySelector('.reader-language button[lang=bn]').click()");
            assert(await evaluate("!!document.querySelector('#reader-signup-code')"));
            await evaluate("document.querySelector('.reader-edit-details').click()");
            await waitFor("document.querySelector('#reader-first-name')", "edit details");
            assert.equal(await evaluate("document.querySelector('#reader-first-name').value"), "Reader");
            assert.equal(await evaluate("document.querySelector('#reader-dob').value"), "1998-06-12");
            assert.equal(await evaluate("document.querySelector('#reader-signup-password').value"), fixturePassword);
        });
        await check("created account retries login without duplicate registration", async () => {
            await reset({ profile: "fail" });
            await signupValues();
            await submitSignup();
            await waitFor(
                "document.querySelector('.reader-register-card [role=alert]')",
                "created account profile error"
            );
            assert.equal(count("/api/auth/register-with-username"), 1);
            assert.equal(await evaluate("localStorage.getItem('token')"), null);
            scenario.profile = "ok";
            await submitSignup();
            await waitFeed();
            assert.equal(count("/api/auth/register-with-username"), 1);
            assert.equal(count("/api/auth/login"), 2);
        });
        await check("leaving during login cancels profile hydration and restores the app shell", async () => {
            await reset({ profile: "hold" });
            await loginValues();
            await submitLogin();
            for (let i = 0; i < 100 && !heldProfiles.length; i++) await delay(50);
            assert(heldProfiles.length);
            await evaluate("void " + app + ".$router.push({name:'help'})");
            await waitFor("location.pathname === '/help' && document.querySelector('#bars')", "help route");
            assert.equal(
                await evaluate("document.querySelector('meta[name=viewport]').content.includes('user-scalable=no')"),
                false
            );
            assert.equal(
                await evaluate("document.querySelector('#app').classList.contains('reader-auth-active')"),
                false
            );
            assert.notEqual(await evaluate("getComputedStyle(document.querySelector('#app > nav')).display"), "none");
            await replyApi(heldProfiles.shift(), 200, { data: { attributes: user } });
            assert.equal(await evaluate("localStorage.getItem('token')"), null);
            await evaluate("void " + app + ".$router.push({name:'home'})");
            await waitFor(
                "document.querySelector('#app').classList.contains('reader-auth-active')",
                "restored landing"
            );
        });
        await check(
            "leaving signup during profile hydration cancels authentication without saving credentials",
            async () => {
                await reset({ profile: "hold" });
                await signupValues();
                await submitSignup();
                for (let i = 0; i < 100 && !heldProfiles.length; i++) await delay(50);
                assert(heldProfiles.length);
                await evaluate("document.querySelector('.reader-account-link a').click()");
                await waitFor(
                    "document.querySelector('.reader-login-card') && document.querySelector('#app').classList.contains('reader-auth-active')",
                    "cancel signup to login"
                );
                await replyApi(heldProfiles.shift(), 200, { data: { attributes: user } });
                assert.equal(await evaluate("localStorage.getItem('token')"), null);
                assert.equal(await evaluate("document.querySelector('#reader-login-password').value"), "");
                assert(
                    !(await evaluate(
                        `Object.values(localStorage).some(value=>value.includes(${JSON.stringify(fixturePassword)}))`
                    ))
                );
            }
        );
        await check("signup carries an internal return destination through registration", async () => {
            await reset({}, "?from=%2Fcourses");
            await signupValues();
            await submitSignup();
            await waitFor(
                "location.pathname === '/courses' && " + app + ".$testStore.getters.isLoggedIn",
                "signup return destination"
            );
            await navigate(base + "/register");
            await waitFor(
                "location.pathname === '/' && !document.querySelector('.reader-register-card')",
                "signed-in visitor skips signup"
            );
        });
        await check("valid internal return destinations work and external destinations are rejected", async () => {
            for (const [destination, expected] of [
                ["/courses", "/courses"],
                ["//evil.example", "/"],
            ]) {
                await reset({}, "?from=" + encodeURIComponent(destination));
                await loginValues();
                await submitLogin();
                await waitFor(
                    app + ".$testStore.getters.isLoggedIn && location.pathname === " + JSON.stringify(expected),
                    "safe return destination"
                );
                assert.equal(await evaluate("location.origin"), new URL(base).origin);
            }
        });
    }
    const postSources = [
        { route: "/", source: "/api/posts", action: "fetchPostFeed", payload: {} },
        {
            route: "/libraries/" + fixtureLibrary.id + "?tab=posts",
            source: "/api/libraries/" + fixtureLibrary.id + "/posts",
            action: "fetchLibraryPosts",
            payload: { overhead: { library: fixtureLibrary } },
        },
        {
            route: "/users/" + fixtureReader.id,
            source: "/api/users/" + fixtureReader.id + "/posts",
            action: "fetchUserPosts",
            payload: { user_id: fixtureReader.id },
        },
    ];
    const postIds = () =>
        evaluate("[...document.querySelectorAll('.post-feed [data-post-id]')].map(e=>Number(e.dataset.postId))");
    const pageCount = (source, page) =>
        requests
            .slice(requestStart)
            .filter(
                (r) =>
                    r.method === "GET" &&
                    r.path === source &&
                    Number(new URLSearchParams(r.query).get("page") || 1) === page
            ).length;
    async function spaTo(route, source) {
        await evaluate("window.scrollTo(0,0);void " + app + ".$router.push(" + JSON.stringify(route) + ")");
        await waitFor(
            "document.querySelector('.post-feed')?.dataset.source === " + JSON.stringify(source),
            "post source " + source
        );
    }
    async function pagedLogin(config = {}) {
        await resize(1440, 800);
        await reset({ postPages: config });
        await loginValues();
        await submitLogin();
        await waitFor("document.querySelector('.post-feed') && " + app + ".$testStore.getters.isLoggedIn", "paged login");
    }
    async function waitPosts(length) {
        await waitFor(
            "document.querySelectorAll('.post-feed [data-post-id]').length === " +
                length +
                " && !document.querySelector('.post-feed .ui-spinner')",
            "post count " + length
        );
    }
    async function scrollPosts() {
        await evaluate("document.querySelector('.post-feed-sentinel').scrollIntoView({block:'center'})");
        await delay(150);
    }
    async function releasePostPage() {
        const held = heldPostPages.shift();
        assert(held, "Expected held post page");
        await replyApi(held.requestId, 200, held.body);
        await delay(250);
    }
    await check("post paging: all three feeds append unique posts and stop after the last page", async () => {
        for (const [index, feed] of postSources.entries()) {
            await pagedLogin();
            if (feed.route !== "/") await spaTo(feed.route, feed.source);
            await resize(index === 1 ? 390 : 1440, 800);
            await waitPosts(2);
            const loaded = requests.slice(requestStart).filter(r => r.method === "GET");
            assert(loaded.some(r => r.path === feed.source && new URLSearchParams(r.query).get("include_engagement") === "1"));
            assert(!loaded.some(r => /^\/api\/posts\/[^/]+\/(comments|likes)/.test(r.path)), "No per-post requests on feed load");
            const first = await postIds();
            scenario.postPages.holdPage = 2;
            scenario.postPages.holdSource = feed.source;
            await scrollPosts();
            await waitFor("document.querySelector('.post-feed .ui-spinner')", "next page spinner");
            assert.equal(heldPostPages.length, 1);
            assert.deepEqual(await postIds(), first, "Existing posts remain during loading");
            await evaluate(
                "void Promise.all(Array.from({length:8},()=>" +
                    app +
                    ".$testStore.dispatch(" +
                    JSON.stringify(feed.action) +
                    "," +
                    JSON.stringify(feed.payload) +
                    ")))"
            );
            for (let n = 0; n < 5; n++) await scrollPosts();
            assert.equal(pageCount(feed.source, 2), 1, "One request per pending page");
            scenario.postPages.holdPage = 3;
            await releasePostPage();
            await waitFor("document.querySelectorAll('.post-feed [data-post-id]').length===3", "appended page two");
            assert.deepEqual((await postIds()).slice(0, 2), first);
            await scrollPosts();
            for (let n = 0; n < 100 && !heldPostPages.length; n++) await delay(20);
            assert(heldPostPages.length, "Third page pending");
            scenario.postPages.holdPage = null;
            await releasePostPage();
            await waitPosts(4);
            const ids = await postIds();
            assert.equal(new Set(ids).size, 4);
            assert.deepEqual(ids, [first[0], first[1], first[1] + 1, first[1] + 2]);
            for (let n = 0; n < 3; n++) await scrollPosts();
            await evaluate(
                "void " +
                    app +
                    ".$testStore.dispatch(" +
                    JSON.stringify(feed.action) +
                    "," +
                    JSON.stringify(feed.payload) +
                    ")"
            );
            assert.equal(pageCount(feed.source, 1), 1);
            assert.equal(pageCount(feed.source, 2), 1);
            assert.equal(pageCount(feed.source, 3), 1);
            assert.equal(await evaluate("document.querySelector('.post-feed').getAttribute('aria-busy')"), "false");
            assert.equal(await evaluate("document.querySelectorAll('.post-feed-pagination button').length"), 0);
        }
    });
    await check("post paging: initial and next-page failures retry the same page without losing posts", async () => {
        for (const feed of postSources) {
            const config = { failPage: 1, failRemaining: 1 };
            await pagedLogin(feed.route === "/" ? config : {});
            if (feed.route !== "/") {
                scenario.postPages = config;
                await spaTo(feed.route, feed.source);
            }
            await waitFor("document.querySelector('.post-feed [role=alert]')", "initial post error");
            assert.equal(
                await evaluate("document.querySelectorAll('.post-feed .ui-spinner,.post-feed .ui-empty-state').length"),
                0
            );
            await scrollPosts();
            assert.equal(pageCount(feed.source, 1), 1);
            await evaluate("document.querySelector('.post-feed-pagination button').focus()");
            await press("Enter");
            await waitPosts(2);
            const first = await postIds();
            config.failPage = 2;
            config.failRemaining = 1;
            config.network = true;
            await scrollPosts();
            await waitFor("document.querySelector('.post-feed [role=alert]')", "next post page error");
            assert.deepEqual(await postIds(), first);
            await evaluate(app + ".$testStore.dispatch('setActiveLanguage','bn');" + app + ".$i18n.locale='bn'");
            assert.match(await evaluate("document.querySelector('.post-feed [role=alert]').innerText"), /পোস্ট/);
            await scrollPosts();
            assert.equal(pageCount(feed.source, 2), 1);
            config.holdPage = 3;
            config.holdSource = feed.source;
            await evaluate("document.querySelector('.post-feed-pagination button').focus()");
            await press("Enter");
            await waitFor("document.querySelectorAll('.post-feed [data-post-id]').length===3", "retried second page");
            assert.deepEqual((await postIds()).slice(0, 2), first);
            assert.equal(pageCount(feed.source, 2), 2);
            await scrollPosts();
            for (let n = 0; n < 100 && !heldPostPages.length; n++) await delay(20);
            config.holdPage = null;
            await releasePostPage();
            await waitPosts(4);
        }
    });
    await check(
        "post paging: short pages fill the viewport and keyboard Load more works without observers",
        async () => {
            await pagedLogin({ short: true });
            await resize(1440, 1400);
            await waitPosts(3);
            await waitFor(app + ".$testStore.getters.postsPaging.next === null", "short feed end");
            const script = await send("Page.addScriptToEvaluateOnNewDocument", {
                source: "delete window.IntersectionObserver;",
            });
            try {
                await pagedLogin({ short: true });
                await waitPosts(1);
                await evaluate("document.querySelector('.post-feed-pagination button').focus()");
                await press("Enter");
                await waitPosts(2);
                await evaluate("document.querySelector('.post-feed-pagination button').focus()");
                await press(" ");
                await waitPosts(3);
                assert.equal(pageCount("/api/posts", 2), 1);
                assert.equal(pageCount("/api/posts", 3), 1);
            } finally {
                await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: script.identifier });
            }
        }
    );
    await check("post paging: late responses cannot cross feeds, tabs, owners or logout", async () => {
        await pagedLogin({ holdPage: 1, holdSource: "/api/posts" });
        await waitFor("document.querySelector('.post-feed .ui-spinner')", "held first page");
        await spaTo(postSources[1].route, postSources[1].source);
        await waitPosts(2);
        const libraryIds = await postIds();
        await releasePostPage();
        assert.deepEqual(await postIds(), libraryIds);
        scenario.postPages.holdPage = 2;
        scenario.postPages.holdSource = postSources[1].source;
        await scrollPosts();
        await waitFor("document.querySelector('.post-feed .ui-spinner')", "held library page");
        await spaTo(postSources[2].route, postSources[2].source);
        await waitPosts(2);
        const userIds = await postIds();
        await releasePostPage();
        assert.deepEqual(await postIds(), userIds);
        scenario.postPages.holdSource = postSources[2].source;
        await scrollPosts();
        await waitFor("document.querySelector('.post-feed .ui-spinner')", "held profile page");
        await evaluate(
            "window.scrollTo(0,0);[...document.querySelectorAll('.profile-tabs button')].find(a=>a.innerText.trim()==='About').click()"
        );
        await waitFor("!document.querySelector('.post-feed')", "profile tab closed");
        await evaluate("[...document.querySelectorAll('.profile-tabs button')].find(a=>a.innerText.trim()==='Posts').click()");
        await waitPosts(2);
        await releasePostPage();
        assert.deepEqual(await postIds(), userIds);
        assert.equal(pageCount(postSources[2].source, 1), 2, "Reopened timeline starts at page one");
        await scrollPosts();
        await waitFor("document.querySelector('.post-feed .ui-spinner')", "held previous owner");
        const nextReader = { ...fixtureReader, id: fixtureReader.id + 1 };
        await evaluate("window.scrollTo(0,0);" + app + '.$testStore.commit("setUser",' + JSON.stringify(nextReader) + ")");
        await waitFor(
            "document.querySelector('.post-feed')?.dataset.source === '/api/users/" + nextReader.id + "/posts'",
            "new owner"
        );
        await waitPosts(2);
        const nextIds = await postIds();
        await releasePostPage();
        assert.deepEqual(await postIds(), nextIds);
        scenario.postPages.holdSource = "/api/users/" + nextReader.id + "/posts";
        await scrollPosts();
        await waitFor("document.querySelector('.post-feed .ui-spinner')", "held page at logout");
        await evaluate("document.querySelector('#navbarDropdown').click()");
        const selector = await logoutSelector();
        await evaluate("document.querySelector(" + JSON.stringify(selector) + ").click()");
        await waitFor("document.querySelector('.reader-login-card')", "logout during paging");
        await releasePostPage();
        assert.deepEqual(await evaluate(app + ".$testStore.getters.postsResponse.data"), []);
        assert.equal(await evaluate(app + ".$testStore.getters.postsPaging.source"), null);
    });
    await check("post paging: create, edit, like, comment and delete preserve the loaded pages", async () => {
        await pagedLogin();
        await waitPosts(2);
        await scrollPosts();
        await waitPosts(3);
        await scrollPosts();
        await waitPosts(4);
        const original = await postIds();
        await evaluate("window.scrollTo(0,0);document.querySelector('.social-composer-prompt').click()");
        await waitFor("document.querySelector('[role=dialog] textarea')", "new paged discussion");
        const submitDiscussion = async () => {
            await evaluate(
                "(() => {const t=document.querySelector('[role=dialog] textarea');t.value='Paging discussion change';t.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[role=dialog] footer button:last-child').click();})()"
            );
            await waitFor("!document.querySelector('[role=dialog]')", "discussion saved");
        };
        await submitDiscussion();
        await waitPosts(5);
        assert.deepEqual(await postIds(), [899001, ...original]);
        await evaluate("document.querySelector('[data-post-id=\"899001\"] button').click()");
        await evaluate(
            "[...document.querySelectorAll('[data-post-id=\"899001\"] .ui-menu-item')].find(a=>a.innerText.includes('Edit this post')).click()"
        );
        await waitFor("document.querySelector('[role=dialog] textarea')", "edit paged discussion");
        await submitDiscussion();
        await waitFor(
            "document.querySelector('[data-post-id=\"899001\"]').innerText.includes('Edited paging discussion')",
            "post edited"
        );
        await evaluate(
            "[...document.querySelectorAll('[data-post-id=\"899001\"] button')].find(b=>b.innerText.trim()==='Like').click()"
        );
        await waitFor("document.querySelector('[data-post-id=\"899001\"]').innerText.includes('You')", "post liked");
        await evaluate(
            "(() => {const i=document.querySelector('[data-post-id=\"899001\"] [aria-label=\"Write a comment\"]');i.value='Paging comment';i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();})()"
        );
        await press("Enter");
        await waitFor(
            "document.querySelector('[data-post-id=\"899001\"]').innerText.includes('Paging comment')",
            "comment added"
        );
        assert.deepEqual(await postIds(), [899001, ...original]);
        await evaluate("document.querySelector('[data-post-id=\"899001\"] button').click()");
        await evaluate(
            "[...document.querySelectorAll('[data-post-id=\"899001\"] .ui-menu-item')].find(a=>a.innerText.includes('Delete this post')).click()"
        );
        await waitPosts(4);
        assert.deepEqual(await postIds(), original);
    });
    await check("active awards and achievements pages retain their images and favicon", async () => {
        await reset();
        await resize(1440, 1000);
        for (const [route, minimum] of [
            ["/awards", 2],
            ["/achievements", 3],
        ]) {
            await navigate(base + route);
            await waitFor(
                "[...document.querySelectorAll('#app > .app-content > div:first-child img')].length >= " + minimum,
                "page images " + route
            );
            await waitFor(
                "[...document.images].filter(i=>i.src.startsWith(location.origin)).every(i=>i.complete && i.naturalWidth>0)",
                "loaded local images " + route
            );
            const pageImages = await evaluate(
                "[...document.querySelectorAll('#app > .app-content > div:first-child img')].map(i=>i.src)"
            );
            assert(pageImages.length >= minimum);
        }
        await waitFor(
            "[...document.images].some(i=>i.src.includes('google_play_get_on')&&i.naturalWidth>0)",
            "footer app badge"
        );
        const icon = await evaluate("fetch(document.querySelector('link[rel=icon]').href).then(r=>r.status)");
        assert.equal(icon, 200);
    });
    const tree =
        "window.__ALORFERI_TEST__.components()";
    async function clickTab(prefix) {
        await evaluate(
            `(() => {const a=[...document.querySelectorAll('.ui-tabs .ui-nav-link')].find(a=>a.innerText.trim().startsWith(${JSON.stringify(
                prefix
            )}));if(!a)throw Error('Missing tab');a.click();})()`
        );
    }
    await check("dynamic library tabs, book/member rows and preserved issue-history registration render", async () => {
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        await navigate(base + "/libraries/" + fixtureLibrary.id + "?tab=posts");
        await waitFor(
            "document.body.innerText.includes('Cleanup Fixture Library') && document.body.innerText.includes('No discussion found.')",
            "library timeline"
        );
        assert(
            await evaluate(
                tree + ".some(v=>v.$options.name==='LibraryPager' && v.$options.components.LibraryBookIssuedHistory)"
            )
        );
        await clickTab("Books");
        await waitFor(
            "document.body.innerText.includes('The Cleanup Reader') && document.body.innerText.includes('BOOK-CLEANUP-1')",
            "dynamic book row"
        );
        assert(await evaluate(tree + ".some(v=>v.$options.name==='WrapperListView')"));
        await clickTab("Members");
        await waitFor(
            "document.body.innerText.includes('MEMBER-CLEANUP-1') && document.body.innerText.includes('Cleanup Member')",
            "dynamic member row"
        );
        await clickTab("Info");
        await waitFor(
            "document.body.innerText.includes('A library kept working after unused-file cleanup.')",
            "library about tab"
        );
        await clickTab("Posts");
        await waitFor("document.body.innerText.includes('No discussion found.')", "return library timeline");
    });
    await check("dynamic profile tabs and library/user search list components remain available", async () => {
        await navigate(base + "/users/" + fixtureReader.id);
        await waitFor(
            "document.body.innerText.includes('Cleanup Reader') && document.body.innerText.includes('No available posts.')",
            "profile timeline"
        );
        await clickTab("About");
        await waitFor(tree + ".some(v=>v.$options.name==='UserAbout')", "profile about component");
        await clickTab("Posts");
        await waitFor("document.body.innerText.includes('No available posts.')", "return profile timeline");
        await navigate(base + "/libraries");
        await waitFor("document.body.innerText.includes('Cleanup Fixture Library')", "dynamic library search row");
        assert.equal(await evaluate("document.querySelector('.social-discovery-card h2 a').getAttribute('href')"), "/cleanup-fixture-library");
        await navigate(base + "/users");
        await waitFor("document.body.innerText.includes('Cleanup Reader')", "dynamic user search row");
        assert(await evaluate(tree + ".some(v=>v.$options.name==='UserListItem')"));
    });
    await check("company career/contact/products redirects reach their configured destinations", async () => {
        for (const [route, expected] of [
            ["/careers", company.careers],
            ["/contact-us", company.contact],
            ["/products", company.products],
            ["/products?from=private#private", company.products],
        ]) {
            await send("Page.navigate", { url: base + route });
            await waitFor(
                "location.href === " +
                    JSON.stringify(expected) +
                    " && document.title === 'Company destination fixture'",
                "company destination " + route
            );
        }
    });
    async function press(key, shift = false) {
        await send("Input.dispatchKeyEvent", {
            type: "keyDown",
            key,
            code: key === " " ? "Space" : key,
            ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}),
            modifiers: shift ? 8 : 0,
            windowsVirtualKeyCode: { Escape: 27, Tab: 9, Enter: 13, ArrowDown: 40, ArrowUp: 38, " ": 32 }[key] || 0,
        });
        await send("Input.dispatchKeyEvent", {
            type: "keyUp",
            key,
            code: key === " " ? "Space" : key,
            modifiers: shift ? 8 : 0,
            windowsVirtualKeyCode: { Escape: 27, Tab: 9, Enter: 13, ArrowDown: 40, ArrowUp: 38, " ": 32 }[key] || 0,
        });
    }
    async function pointerPosition(selector) {
        return evaluate(`(() => {
            const target=document.querySelector(${JSON.stringify(selector)});
            target.scrollIntoView({block:'nearest'});
            const r=target.getBoundingClientRect();
            const point={x:r.x+r.width/2,y:r.y+r.height/2};
            if(!target.contains(document.elementFromPoint(point.x,point.y)))throw Error('Pointer target is obscured');
            return point;
        })()`);
    }
    async function mouseClick(selector, afterPress) {
        const point = await pointerPosition(selector);
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
        await send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, ...point });
        if (afterPress) await afterPress();
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, ...point });
    }
    async function touchTap(selector) {
        const point = await pointerPosition(selector);
        await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...point, id: 1 }] });
        await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    }
    async function logoutSelector() {
        const menu = await evaluate("document.querySelector('#navbarDropdown').getAttribute('aria-controls')");
        return "#" + menu + " button.ui-menu-item";
    }
    async function expectLoggedOut() {
        await waitFor(
            "document.querySelector('[role=dialog] .reader-login-card') && location.pathname==='/'",
            "logout dialog on homepage"
        );
        assert.equal(await evaluate(app + ".$testStore.getters.isLoggedIn"), false);
        assert.equal(await evaluate("localStorage.getItem('token')"), null);
        assert.equal(await evaluate("localStorage.getItem('otc_token')"), null);
        assert.equal(await evaluate("location.hash"), "");
        await reloadPage();
        await waitFor("document.querySelector('.reader-login-card')", "visitor homepage after refresh");
        assert.equal(await evaluate(app + ".$testStore.getters.isLoggedIn"), false);
    }
    await check(
        "desktop pointer logout survives focusout before mouseup and stays logged out after refresh",
        async () => {
            await reset();
            await resize(1440, 1000);
            await loginValues();
            await submitLogin();
            await waitFeed();
            await mouseClick("#navbarDropdown");
            await waitFor(
                "document.querySelector('#navbarDropdown').getAttribute('aria-expanded')==='true'",
                "pointer account menu"
            );
            await mouseClick(await logoutSelector(), async () => {
                assert.equal(
                    await evaluate("document.querySelector('#navbarDropdown').getAttribute('aria-expanded')"),
                    "true"
                );
                assert(await evaluate("!!document.querySelector(" + JSON.stringify(await logoutSelector()) + ")"));
            });
            await expectLoggedOut();
        }
    );
    await check("mobile touch logout closes the session and stays logged out after refresh", async () => {
        await reset();
        await resize(390, 844);
        await loginValues();
        await submitLogin();
        await waitFeed();
        await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
        try {
            await touchTap("#navbarDropdown");
            await waitFor(
                "document.querySelector('#navbarDropdown').getAttribute('aria-expanded')==='true'",
                "touch account menu"
            );
            await touchTap(await logoutSelector());
            await expectLoggedOut();
        } finally {
            await send("Emulation.setTouchEmulationEnabled", { enabled: false });
        }
    });
    await check("keyboard menu focus, Tab dismissal and Enter/Space logout remain functional", async () => {
        for (const key of ["Enter", " "]) {
            await reset();
            await resize(1440, 1000);
            await loginValues();
            await submitLogin();
            await waitFeed();
            await evaluate("document.querySelector('#navbarDropdown').focus()");
            await press("ArrowDown");
            await waitFor(
                "document.querySelector('#navbarDropdown').getAttribute('aria-expanded')==='true'",
                "keyboard account menu"
            );
            assert(await evaluate("document.activeElement.href.includes('/users/me')"));
            await press("Tab");
            await press("Tab");
            await press("Tab");
            assert.equal(await evaluate("document.activeElement.tagName"), "BUTTON");
            assert.equal(
                await evaluate("document.querySelector('#navbarDropdown').getAttribute('aria-expanded')"),
                "true"
            );
            await press("Tab");
            await waitFor(
                "document.querySelector('#navbarDropdown').getAttribute('aria-expanded')==='false'",
                "Tab outside closes menu"
            );
            await evaluate("document.querySelector('#navbarDropdown').focus()");
            await press("ArrowUp");
            await waitFor("document.activeElement.matches('button.ui-menu-item')", "keyboard logout button");
            await press(key);
            await expectLoggedOut();
        }
    });
    await check("social redesign: full-width Home keeps login visible on wide and compact desktops", async () => {
        await reset();
        for (const [width, height] of [
            [1366, 768],
            [1440, 900],
            [1920, 1080],
            [390, 844],
        ]) {
            await resize(width, height);
            const layout = await evaluate(
                `(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {main:r('.reader-main').width,brand:r('.reader-brand').x,card:r('.reader-login-card').width,buttonBottom:r('.reader-submit').bottom,overflow:document.documentElement.scrollWidth-innerWidth,viewport:document.documentElement.clientWidth}})()`
            );
            assert(Math.abs(layout.main - layout.viewport) < 1);
            assert(layout.overflow <= 1);
            if (width >= 960) {
                assert(layout.brand >= 24 && layout.brand <= 49);
                assert(layout.card <= 441);
                assert(layout.buttonBottom < height, "Login action visible at " + width);
            }
            await screenshot("redesign-home-" + width);
        }
    });
    await check("social redesign: sidebar, bottom tabs, typing and accessible More drawer work", async () => {
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        scenario.social = {};
        scenario.course = true;
        await resize(1440, 1000);
        assert.equal(
            await evaluate("Math.round(document.querySelector('.social-sidebar').getBoundingClientRect().width)"),
            288
        );
        assert.equal(await evaluate("document.querySelector('.social-sidebar [aria-current=page]').pathname"), "/");
        await checkGooglePlay(".social-sidebar", "en");
        await resize(390, 844);
        assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-bottom-nav')).display"), "grid");
        await mouseClick(".social-bottom-nav button");
        await waitFor("document.querySelector('.ui-drawer-panel')?.contains(document.activeElement)", "drawer focus");
        assert.equal(await evaluate("document.body.style.overflow"), "hidden");
        await press("Tab");
        assert(await evaluate("document.querySelector('.ui-drawer-panel').contains(document.activeElement)"));
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "drawer Escape");
        assert(await evaluate("document.activeElement.matches('.social-bottom-nav button')"));
        await mouseClick(".social-bottom-nav button");
        await evaluate("document.querySelector('[role=dialog] a[href=\"/courses\"]').click()");
        await waitFor(
            "location.pathname==='/courses' && !document.querySelector('[role=dialog]')",
            "drawer navigation"
        );
        assert.equal(await evaluate("document.body.style.overflow"), "");
        await evaluate("void " + app + '.$router.push("/users")');
        await waitFor("document.querySelector('.social-search input')", "reader search");
        await evaluate("document.querySelector('.social-search input').focus()");
        await waitFor(
            "getComputedStyle(document.querySelector('.social-bottom-nav')).display==='none'",
            "typing hides tabs"
        );
        await evaluate("document.activeElement.blur()");
        await waitFor("getComputedStyle(document.querySelector('.social-bottom-nav')).display==='grid'", "tabs return");
        await resize(768, 1000);
        assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-bottom-nav')).display"), "none");
        await mouseClick(".social-menu-toggle");
        await waitFor("document.querySelector('.ui-drawer-panel')", "tablet drawer");
        await checkGooglePlay(".ui-drawer-panel", "en");
        await resize(1024, 1000);
        await waitFor("!document.querySelector('[role=dialog]')", "desktop closes drawer");
        assert.equal(await evaluate("document.body.style.overflow"), "");
        await screenshot("redesign-readers-desktop");
    });
    await check("account navigation: personal links live in the icon menu on desktop and mobile", async () => {
        await reset({ social: {}, course: true });
        await resize(1440, 1000);
        await loginValues();
        await submitLogin();
        await waitFeed();
        const personal = ["/users/me", "/libraries/my-libraries", "/my-courses"];
        assert.deepEqual(
            await evaluate("[...document.querySelectorAll('.social-sidebar .social-nav-item')].map(a=>a.getAttribute('href'))"),
            ["/", "/libraries", "/users", "/courses", company.googlePlay]
        );
        assert(await evaluate("!document.querySelector('.social-sidebar a[href=\"/libraries/create\"]')"));
        await waitFor(
            "document.querySelector('.social-library-context a[href=\"/libraries/create\"]')",
            "library creation remains in context panel"
        );
        for (const [language, width, labels] of [
            ["en", 1440, ["My profile", "My libraries", "My courses", "Logout"]],
            ["bn", 390, ["আমার প্রোফাইল", "আমার লাইব্রেরি", "আমার কোর্স", "প্রস্থান"]],
        ]) {
            await resize(width, width < 600 ? 844 : 1000);
            await evaluate(
                app +
                    '.$testStore.dispatch("setActiveLanguage",' +
                    JSON.stringify(language) +
                    ");" +
                    app +
                    ".$i18n.locale=" +
                    JSON.stringify(language)
            );
            for (const target of personal) {
                await mouseClick("#navbarDropdown");
                await waitFor(
                    "document.querySelectorAll('.social-account-item').length===4 && [...document.querySelectorAll('.social-account-item')].every(e=>e.querySelector('[aria-hidden=true]'))",
                    "account icons"
                );
                assert.deepEqual(
                    await evaluate("[...document.querySelectorAll('.social-account-item')].map(e=>e.innerText.trim())"),
                    labels
                );
                assert.deepEqual(
                    await evaluate("[...document.querySelectorAll('.social-account-item[href]')].map(e=>e.pathname)"),
                    personal
                );
                assert(
                    await evaluate(
                        "[...document.querySelectorAll('.social-account-item')].every(e=>e.getBoundingClientRect().height>=44 && Math.abs(e.querySelector('[aria-hidden=true]').getBoundingClientRect().width-20)<1)"
                    )
                );
                assert(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"));
                if (target === personal[0]) {
                    await evaluate("window.scrollTo(0,0)");
                    await screenshot("account-menu-" + language);
                }
                await evaluate(
                    "document.querySelector(" +
                        JSON.stringify('.social-account-item[href="' + target + '"]') +
                        ").click()"
                );
                await waitFor(
                    "location.pathname===" +
                        JSON.stringify(target) +
                        ' && !document.querySelector(".social-account-item")',
                    "personal destination " + target
                );
            }
        }
        await mouseClick(".social-bottom-nav button");
        await waitFor("document.querySelector('.ui-drawer-panel')", "primary mobile links");
        assert.deepEqual(
            await evaluate("[...document.querySelectorAll('.ui-drawer-panel .social-nav-item')].map(a=>a.getAttribute('href'))"),
            ["/", "/libraries", "/users", "/courses", company.googlePlay]
        );
        await checkGooglePlay(".ui-drawer-panel", "bn");
        await evaluate("document.querySelector('.ui-drawer-panel .google-play-link').addEventListener('click', e => e.preventDefault(), {once:true})");
        await mouseClick(".ui-drawer-panel .google-play-link");
        await waitFor("!document.querySelector('[role=dialog]')", "Google Play closes the navigation drawer");
        await mouseClick(".social-bottom-nav button");
        await waitFor("document.querySelector('.ui-drawer-panel')", "reopen mobile links");
        assert(await evaluate("!document.querySelector('.ui-drawer-panel a[href=\"/libraries/create\"]')"));
        await evaluate("document.querySelector('.ui-drawer-panel a[href=\"/libraries\"]').click()");
        await waitFor(
            "location.pathname==='/libraries' && document.querySelector('#social-main a[href=\"/libraries/create\"]') && !document.querySelector('[role=dialog]')",
            "mobile library creation remains on Libraries page"
        );
    });
    await check(
        "feed layout: edge sidebars and a centered reading column persist through loading, failure and retry",
        async () => {
            await reset({ social: { holdLibraryPanel: true } });
            await resize(1920, 1080);
            await loginValues();
            await submitLogin();
            await waitFeed();
            await waitFor(
                "document.querySelector('.social-library-context')?.getAttribute('aria-busy')==='true'",
                "library panel loading"
            );
            const geometry = () =>
                evaluate(`(()=>{
                    const r=s=>document.querySelector(s).getBoundingClientRect().toJSON();
                    const header=document.querySelector('.social-topbar-inner');
                    return {shell:r('.social-app-content'),header:r('.social-topbar-inner'),topbar:r('.social-topbar'),
                        columns:r('.social-layout'),navigation:r('.social-navigation-slot'),account:r('.social-topbar-actions'),main:r('.social-main'),
                        grid:r('.social-feed-layout'),feed:r('.social-feed-main'),aside:r('.social-feed-aside'),
                        headerLeft:header.getBoundingClientRect().left+parseFloat(getComputedStyle(header).paddingLeft),
                        viewport:document.documentElement.clientWidth,
                        display:getComputedStyle(document.querySelector('.social-feed-aside')).display,
                        overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth};
                })()`);
            function assertEdgeLayout(layout) {
                assert(Math.abs(layout.shell.width - layout.viewport) < 1, "Full-width content shell");
                assert(Math.abs(layout.shell.left) < 1, "No large outer margin");
                assert(
                    Math.abs(layout.header.left) < 1 && Math.abs(layout.header.width - layout.viewport) < 1,
                    "Full-width header"
                );
                assert(Math.abs(layout.headerLeft - layout.columns.left) < 1, "Matching header and content gutters");
                assert(
                    Math.abs(layout.account.right - layout.columns.right) < 1,
                    "Account menu aligns with content right"
                );
                assert(Math.abs(layout.topbar.width - layout.viewport) < 1, "Full-width header background");
                assert(layout.feed.width <= 761, "Readable feed width");
                if (layout.display !== "none") {
                    assert(Math.abs(layout.navigation.width - layout.aside.width) < 1, "Matching sidebar widths");
                    assert(
                        Math.abs((layout.feed.left + layout.feed.right) / 2 - layout.viewport / 2) < 1,
                        "Feed is centered in viewport"
                    );
                    assert(
                        Math.abs(layout.feed.left - layout.navigation.right - (layout.aside.left - layout.feed.right)) <
                            1,
                        "Balanced space around feed"
                    );
                } else {
                    assert(
                        Math.abs(
                            (layout.feed.left + layout.feed.right) / 2 - (layout.main.left + layout.main.right) / 2
                        ) < 1,
                        "Centered single reading column"
                    );
                }
            }
            const loading = await geometry();
            assertEdgeLayout(loading);
            assert(Math.abs(loading.aside.right - loading.main.right) < 1);
            assert(Math.abs(loading.feed.width - 760) < 1);
            assert(Math.abs(loading.feed.top - loading.navigation.top) < 1, "Composer starts alongside navigation");
            assert(Math.abs(loading.aside.top - loading.navigation.top) < 1, "Context starts alongside navigation");
            assert(
                await evaluate(
                    "!!document.querySelector('.social-feed-main > h1.sr-only') && document.querySelectorAll('#social-main .social-footer').length===1 && !!document.querySelector('.social-feed-main > .social-footer')"
                )
            );
            for (let n = 0; n < 50 && !heldSocial.some((x) => x.kind === "library-panel"); n++) await delay(20);
            const held = heldSocial.splice(
                heldSocial.findIndex((x) => x.kind === "library-panel"),
                1
            )[0];
            assert(held);
            scenario.social.holdLibraryPanel = false;
            await replyApi(held.requestId, 503, { message: "Fixture libraries failed." });
            await waitFor("document.querySelector('.social-library-context [role=alert]')", "library panel error");
            const failed = await geometry();
            assertEdgeLayout(failed);
            assert.equal(failed.feed.width, loading.feed.width);
            assert.equal(failed.aside.width, loading.aside.width);
            scenario.social.libraryPanelEmpty = true;
            await evaluate("document.querySelector('.social-library-context button').click()");
            await waitFor(
                "document.querySelector('.social-library-context a[href=\"/libraries/create\"]') && !document.querySelector('.social-library-context [role=alert]')",
                "empty library retry"
            );
            assert.equal(await evaluate("document.querySelectorAll('.social-library-context li').length"), 0);
            const empty = await geometry();
            assertEdgeLayout(empty);
            assert.equal(empty.feed.width, loading.feed.width);
            scenario.social.libraryPanelEmpty = false;
            scenario.postPages = {};
            await evaluate("void " + app + '.$router.push("/users")');
            await waitFor("document.querySelector('.social-search')", "leave feed");
            await evaluate("void " + app + '.$router.push("/")');
            await waitFor(
                "document.querySelector('.social-library-context li') && document.querySelector('.social-post')",
                "library context loaded"
            );
            for (const width of [320, 390, 768, 1024, 1280, 1440, 1680, 1920, 2560]) {
                await resize(width, width < 600 ? 844 : 1000);
                await evaluate("window.scrollTo(0,0)");
                const layout = await geometry();
                assertEdgeLayout(layout);
                assert(layout.overflow <= 1, "Feed overflow at " + width);
                assert(Math.abs(layout.grid.width - layout.main.width) < 1);
                if (width >= 1280) {
                    assert.notEqual(layout.display, "none");
                    assert(Math.abs(layout.aside.right - layout.main.right) < 1);
                    assert(layout.aside.width >= 239 && layout.aside.width <= 361);
                    assert(layout.feed.left - layout.navigation.right >= 23);
                    assert(layout.aside.left - layout.feed.right >= 23);
                } else {
                    assert.equal(layout.display, "none");
                    assert(Math.abs(layout.feed.width - Math.min(layout.main.width, 760)) < 1);
                }
                assert(
                    await evaluate(
                        "[...document.querySelectorAll('.social-post-body')].every(e=>{const max=parseFloat(getComputedStyle(e).maxWidth);return Number.isFinite(max)&&e.getBoundingClientRect().width<=max+1})"
                    )
                );
                if ([390, 1280, 1680, 1920, 2560].includes(width)) {
                    await evaluate("document.activeElement.blur();window.scrollTo(0,0)");
                    await screenshot("social-reading-feed-" + width);
                }
            }
            await resize(1920, 600);
            await evaluate("window.scrollTo(0,260)");
            await delay(100);
            assert(
                await evaluate(
                    "Math.abs(document.querySelector('.social-sidebar').getBoundingClientRect().top-88)<1 && Math.abs(document.querySelector('.social-feed-aside').getBoundingClientRect().top-88)<1"
                ),
                "Both sidebars remain below the header while scrolling"
            );
            await evaluate("window.scrollTo(0,0)");
        }
    );
    await check("social redesign: expanded posts, comment focus and Like retries preserve the feed", async () => {
        await pagedLogin();
        scenario.social = { holdLike: true };
        await waitPosts(2);
        const id = (await postIds())[0],
            prefix = '[data-post-id="' + id + '"]';
        await waitFor(
            "!!document.querySelector(" + JSON.stringify(prefix + " .social-read-more") + ")",
            "post expansion control"
        );
        await evaluate("document.querySelector(" + JSON.stringify(prefix + " .social-read-more") + ").click()");
        assert.equal(
            await evaluate(
                "document.querySelector(" +
                    JSON.stringify(prefix + " .social-read-more") +
                    ').getAttribute("aria-expanded")'
            ),
            "true"
        );
        await evaluate("document.querySelector(" + JSON.stringify(prefix + " .social-read-more") + ").click()");
        await evaluate(
            "document.querySelectorAll(" + JSON.stringify(prefix + " .social-post-actions button") + ")[1].click()"
        );
        assert(
            await evaluate("document.activeElement===document.querySelector(" + JSON.stringify(prefix + " input") + ")")
        );
        await evaluate("document.activeElement.blur()");
        const countBefore = requests.filter(
            (r) => r.method === "POST" && r.path === "/api/posts/" + id + "/likes"
        ).length;
        await evaluate(
            "document.querySelector(" +
                JSON.stringify(prefix + " .social-post-actions button") +
                ").click();document.querySelector(" +
                JSON.stringify(prefix + " .social-post-actions button") +
                ").click()"
        );
        for (let n = 0; n < 50 && !heldSocial.length; n++) await delay(20);
        assert.equal(
            requests.filter((r) => r.method === "POST" && r.path === "/api/posts/" + id + "/likes").length -
                countBefore,
            1
        );
        await replyApi(heldSocial.shift().requestId, 503, { message: "Like fixture failure" });
        await waitFor("document.querySelector(" + JSON.stringify(prefix + " [role=alert]") + ")", "like failure");
        assert.equal(
            await evaluate(
                "document.querySelector(" +
                    JSON.stringify(prefix + " .social-post-actions button") +
                    ').getAttribute("aria-pressed")'
            ),
            "false"
        );
        scenario.social.holdLike = false;
        await evaluate(
            "document.querySelector(" + JSON.stringify(prefix + " .social-post-actions button") + ").click()"
        );
        await waitFor(
            "document.querySelector(" +
                JSON.stringify(prefix + " .social-post-actions button") +
                ').getAttribute("aria-pressed")==="true"',
            "like retry"
        );
        assert.deepEqual((await postIds()).slice(0, 2), [id, id + 1]);
        await screenshot("redesign-post-interactions");
    });
    await check("social redesign: Follow retries and stale owner details remain isolated", async () => {
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        scenario.social = { followFailRemaining: 1 };
        await spaTo("/users/" + fixtureReader.id, "/api/users/" + fixtureReader.id + "/posts");
        await waitFor(
            "document.querySelector('.social-identity-actions .profile-follow')?.disabled===false",
            "follow available"
        );
        await evaluate("document.querySelector('.social-identity-actions .profile-follow').click()");
        await waitFor("document.querySelector('.social-identity-actions [role=alert]')", "follow failure");
        scenario.social.holdFollow = true;
        await evaluate(
            "document.querySelector('.social-identity-actions .profile-follow').click();document.querySelector('.social-identity-actions .profile-follow').click()"
        );
        for (let n = 0; n < 50 && !heldSocial.length; n++) await delay(20);
        assert(await evaluate("document.querySelector('.social-identity-actions .profile-follow').disabled"));
        await replyApi(heldSocial.shift().requestId, 200, { data: { attributes: { id: 991, user } } });
        await waitFor(
            "document.querySelector('.social-identity-actions .profile-follow').textContent.includes('Following')",
            "follow confirmed"
        );
        scenario.social.holdFollow = false;
        await evaluate("document.querySelector('.social-identity-actions .profile-follow').click()");
        await waitFor(
            "document.querySelector('.social-identity-actions .profile-follow').textContent.trim()==='Follow'",
            "unfollow confirmed"
        );
        await evaluate("void " + app + '.$router.push("/")');
        await waitFeed();
        for (const [kind, owner] of [
            ["users", fixtureReader.id],
            ["libraries", fixtureLibrary.id],
        ]) {
            scenario.social.holdDetail = "/api/" + kind + "/" + owner;
            await evaluate("void " + app + ".$router.push(" + JSON.stringify("/" + kind + "/" + owner) + ")");
            for (let n = 0; n < 100 && !heldSocial.length; n++) await delay(20);
            assert(heldSocial.length, "Held detail");
            await evaluate("void " + app + ".$router.push(" + JSON.stringify("/" + kind + "/" + (owner + 1)) + ")");
            await waitFor(
                "document.body.innerText.includes(" +
                    JSON.stringify(kind === "users" ? "Next Reader" : "Next Library") +
                    ")",
                "new owner rendered"
            );
            const held = heldSocial.shift();
            await replyApi(held.requestId, 200, held.body);
            await delay(200);
            assert.equal(
                await evaluate(app + ".$testStore.getters." + (kind === "users" ? "user" : "library") + ".id"),
                owner + 1
            );
            scenario.social.holdDetail = null;
        }
    });
    await check(
        "social redesign: discovery errors, keyboard pagination and course application retries work",
        async () => {
            await reset();
            await loginValues();
            await submitLogin();
            await waitFeed();
            scenario.social = { discoveryError: true, manyReaders: true, manyOrders: true };
            scenario.course = true;
            await evaluate("void " + app + '.$router.push("/users")');
            await waitFor("document.querySelector('#social-main [role=alert]')", "search failure");
            scenario.social.discoveryError = false;
            await evaluate("document.querySelector('#social-main .ui-empty-state button').click()");
            await waitFor(
                "document.body.innerText.includes('Cleanup Reader') && document.querySelector('.social-pagination')",
                "discovery recovery"
            );
            await evaluate("document.querySelector('.social-pagination button[aria-label=\"Next page\"]').focus()");
            await press("Enter");
            await waitFor("document.body.innerText.includes('Another Reader')", "reader page two");
            await resize(320, 844);
            assert(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"), "compact pagination");
            await evaluate("void " + app + '.$router.push("/my-courses")');
            await waitFor(
                "document.querySelector('.social-course-card') && document.querySelector('.social-pagination')",
                "my course orders"
            );
            await evaluate("document.querySelector('.social-pagination button[aria-label=\"Next page\"]').click()");
            await waitFor(
                "document.querySelector('.social-pagination [aria-current=page]').textContent.trim()==='2'",
                "course order page two"
            );
            assert(requests.some((r) => r.path === "/api/my-course-orders" && r.query.includes("page=2")));
            scenario.social.applicationFailRemaining = 1;
            await evaluate("void " + app + '.$router.push("/courses/' + fixtureCourse.id + '/apply")');
            await waitFor("document.querySelector('button[type=submit]')", "course application");
            await evaluate("document.querySelector('button[type=submit]').click()");
            await waitFor("document.querySelector('#social-main [role=alert]')", "application failure");
            scenario.social.holdApplication = true;
            await evaluate(
                "document.querySelector('button[type=submit]').click();document.querySelector('button[type=submit]').click()"
            );
            for (let n = 0; n < 50 && !heldSocial.length; n++) await delay(20);
            const held = heldSocial.shift();
            assert(held);
            await replyApi(held.requestId, 200, held.body);
            await waitFor("document.body.innerText.includes('Fixture application accepted.')", "application retried");
        }
    );
    await check(
        "social redesign: library and profile forms preserve input, prevent duplicates and recover from failures",
        async () => {
            await reset({ social: { forms: true } });
            await resize(1440, 1000);
            await loginValues();
            await submitLogin();
            await waitFeed();
            await evaluate("void " + app + '.$router.push("/libraries/create")');
            await waitFor('document.querySelector("#name")', "create library form");
            await evaluate('document.querySelector(".edit-actions button[type=submit]").click()');
            assert(!requests.some((r) => r.path === "/api/libraries" && r.method === "POST"));
            const fields = {
                name: "Reading Room",
                address: "12 Book Road",
                mobile: "01700000000",
                email: "room@example.test",
                founded_at: "2020-02-03",
                post_code: "0123",
            };
            await setInputs(fields);
            scenario.social.formFailRemaining = 1;
            await evaluate('document.querySelector(".edit-actions button[type=submit]").click()');
            await waitFor('document.querySelector(".edit-page .edit-error-summary[role=alert]")', "library save failure");
            assert.equal(await evaluate('document.querySelector("#name").value'), fields.name);
            assert.equal(await evaluate('document.querySelector("#founded_at").value'), fields.founded_at);
            scenario.social.holdForm = true;
            const before = requests.filter((r) => r.path === "/api/libraries" && r.method === "POST").length;
            await evaluate(
                'document.querySelector(".edit-actions button[type=submit]").click();document.querySelector(".edit-actions button[type=submit]").click()'
            );
            for (let n = 0; n < 50 && !heldSocial.length; n++) await delay(20);
            assert.equal(requests.filter((r) => r.path === "/api/libraries" && r.method === "POST").length, before + 1);
            const create = requests.filter((r) => r.path === "/api/libraries" && r.method === "POST").pop();
            assert.deepEqual(create.data.address, { house: fields.address, post_code: fields.post_code });
            assert.equal(create.data.founded_at, fields.founded_at);
            assert(create.authorization.startsWith("Bearer "));
            let held = heldSocial.shift();
            assert(held);
            scenario.social.holdForm = false;
            await replyApi(held.requestId, 200, held.body);
            await waitFor(
                app +
                    '.$route.path==="/libraries/' +
                    fixtureLibrary.id +
                    '" && document.querySelector(".social-identity")',
                "created library destination"
            );
            scenario.social.formLoadFailRemaining = 1;
            await evaluate("void " + app + '.$router.push("/libraries/' + fixtureLibrary.id + '/edit")');
            await waitFor('document.querySelector(".edit-page .edit-error-summary[role=alert]")', "edit library load failure");
            await evaluate('document.querySelector(".edit-error-summary button").click()');
            await waitFor(
                'document.querySelector("#name")?.value===' + JSON.stringify(fixtureLibrary.name),
                "normalized library attributes"
            );
            await setInputs({ name: "Updated Reading Room" });
            await evaluate('document.querySelector(".edit-actions button[type=submit]").click()');
            await waitFor('document.querySelector(".social-identity")', "edited library destination");
            const update = requests
                .filter((r) => r.path === "/api/libraries/" + fixtureLibrary.id && r.method === "PUT")
                .pop();
            assert.equal(update.data.address.village, fixtureLibrary.address.village);
            assert.equal(update.data.name, "Updated Reading Room");
            assert(!("mobile" in update.data), "contact edits use the verification form");
            await evaluate("void " + app + '.$router.push("/users/edit-me")');
            await waitFor('document.querySelector("#surname")', "edit profile form");
            assert.equal(await evaluate('document.querySelector("#dob").value'), user.dob);
            assert.equal(await evaluate('document.querySelector("input[name=gender]:checked").value'), user.gender);
            await setInputs({ surname: "Booklover" });
            scenario.social.formFailRemaining = 1;
            await evaluate('document.querySelector(".edit-actions button[type=submit]").click()');
            await waitFor('document.querySelector(".edit-page .edit-error-summary[role=alert]")', "profile save failure");
            assert.equal(await evaluate('document.querySelector("#surname").value'), "Booklover");
            scenario.social.holdForm = true;
            await evaluate(
                'document.querySelector(".edit-actions button[type=submit]").click();document.querySelector(".edit-actions button[type=submit]").click()'
            );
            for (let n = 0; n < 50 && !heldSocial.length; n++) await delay(20);
            held = heldSocial.shift();
            assert(held);
            scenario.social.holdForm = false;
            await replyApi(held.requestId, 200, held.body);
            await waitFor(
                app + '.$route.path==="/users/me" && document.querySelector(".social-identity")',
                "saved profile destination"
            );
            assert.equal(requests.filter((r) => r.path === "/api/users/" + user.id && r.method === "POST").length, 2);
        }
    );
    await check("social redesign: enlarged desktop layout reflows and browser zoom remains enabled", async () => {
        await send("Emulation.setDeviceMetricsOverride", {
            width: 683,
            height: 384,
            deviceScaleFactor: 2,
            mobile: false,
        });
        await delay(150);
        assert(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"));
        assert(await evaluate("!document.querySelector('meta[name=viewport]').content.includes('user-scalable=no')"));
        assert.equal(await evaluate("getComputedStyle(document.querySelector('.social-sidebar')).display"), "none");
        await mouseClick(".social-bottom-nav button");
        await waitFor(
            "document.querySelector('.ui-drawer-panel')?.contains(document.activeElement)",
            "enlarged navigation focus"
        );
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "enlarged drawer dismissal");
        await evaluate("window.scrollTo(0,0)");
        await screenshot("redesign-enlarged-layout");
        await resize(1440, 1000);
    });
    await check("Vue menus support mobile collapse, keyboard navigation and outside dismissal", async () => {
        await reset();
        await navigate(base + "/courses");
        await resize(390, 844);
        assert.equal(await evaluate("getComputedStyle(document.querySelector('#collapsibleNavbar')).display"), "none");
        await evaluate("document.querySelector('[aria-controls=collapsibleNavbar]').click()");
        assert.equal(
            await evaluate("document.querySelector('[aria-controls=collapsibleNavbar]').getAttribute('aria-expanded')"),
            "true"
        );
        await evaluate("[...document.querySelectorAll('#collapsibleNavbar a')].find(a=>a.pathname==='/login').click()");
        await waitFor("location.pathname==='/login'", "mobile guest link");
        assert.equal(
            await evaluate("document.querySelector('[aria-controls=collapsibleNavbar]').getAttribute('aria-expanded')"),
            "false"
        );
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        await resize(1440, 1000);
        await evaluate("document.querySelector('#navbarDropdown').focus()");
        await press("ArrowDown");
        await waitFor(
            "document.querySelector('#navbarDropdown').getAttribute('aria-expanded')==='true'",
            "account menu"
        );
        assert(await evaluate("document.activeElement.href.includes('/users/me')"));
        await press("Escape");
        assert.equal(await evaluate("document.activeElement.id"), "navbarDropdown");
        await evaluate("document.querySelector('#navbarDropdown').click();document.body.click()");
        assert.equal(
            await evaluate("document.querySelector('#navbarDropdown').getAttribute('aria-expanded')"),
            "false"
        );
        await screenshot("desktop-feed");
        await resize(390, 844);
        await screenshot("mobile-feed");
        await resize(1440, 1000);
    });
    await check("secure pages share the reader theme across responsive English and Bengali views", async () => {
        const styles = await evaluate(`(() => {
                const style = selector => getComputedStyle(document.querySelector(selector));
                return {background: style('body').backgroundColor, text: style('body').color,
                    card: style('.ui-card').backgroundColor, radius: style('.ui-card').borderRadius,
                    action: style('.social-sidebar .social-nav-item.is-current').color};
            })()`);
        assert.deepEqual(styles, {
            background: "rgb(247, 244, 236)",
            text: "rgb(36, 52, 44)",
            card: "rgb(255, 255, 255)",
            radius: "16px",
            action: "rgb(23, 75, 58)",
        });
        scenario.course = true;
        const routes = [
            "/",
            "/libraries",
            "/libraries/my-libraries",
            "/my-courses",
            "/users/me",
            "/cleanup-fixture-library",
            "/libraries/" + fixtureLibrary.id + "/about",
            "/users",
            "/libraries/" + fixtureLibrary.id,
            "/users/" + fixtureReader.id,
            "/users/edit-me",
            "/libraries/create",
            "/libraries/" + fixtureLibrary.id + "/edit",
            "/courses",
            "/courses/" + fixtureCourse.slug,
            "/courses/" + fixtureCourse.id + "/apply",
        ];
        for (const language of ["en", "bn"]) {
            await evaluate(
                app +
                    ".$testStore.dispatch('setActiveLanguage'," +
                    JSON.stringify(language) +
                    ");" +
                    app +
                    ".$i18n.locale=" +
                    JSON.stringify(language)
            );
            for (const route of routes) {
                await navigate(base + route);
                await waitFor("!document.querySelector('.ui-spinner')", "loaded themed page " + route);
                for (const width of [320, 390, 768, 1024, 1366, 1440, 1920]) {
                    await resize(width, width < 600 ? 844 : 1000);
                    const overflow = await evaluate(`(() => {
                            if (document.documentElement.scrollWidth <= innerWidth + 1) return [];
                            return [...document.querySelectorAll('#app *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1)
                                .slice(0,8).map(e=>({tag:e.tagName,classes:e.className,text:e.innerText.slice(0,70),right:e.getBoundingClientRect().right}));
                        })()`);
                    if (overflow.length) await screenshot("theme-overflow");
                    assert.deepEqual(overflow, [], language + " overflow at " + width + " on " + route);
                }
                if (route === "/courses/" + fixtureCourse.slug) {
                    await waitFor("document.body.innerText.includes('Fixture Training')", "course promotional content");
                    assert.equal(
                        await evaluate("getComputedStyle(document.querySelector('.ui-card-header')).backgroundColor"),
                        "rgb(248, 249, 250)"
                    );
                }
                if (language === "en") {
                    await resize(1440, 1000);
                    await screenshot(
                        "theme-" + (route === "/" ? "feed" : route.slice(1).replaceAll("/", "-")) + "-desktop"
                    );
                    await resize(390, 844);
                    await screenshot(
                        "theme-" + (route === "/" ? "feed" : route.slice(1).replaceAll("/", "-")) + "-mobile"
                    );
                }
            }
        }
        await navigate(base + "/libraries/create");
        await resize(1440, 1000);
        // Headless Chrome can retain activeElement while the document has no focus.
        await send("Emulation.setFocusEmulationEnabled", { enabled: true });
        await evaluate("document.querySelector('.ui-field').focus()");
        await waitFor(
            "getComputedStyle(document.querySelector('.ui-field')).outlineColor.startsWith('rgba(33, 92, 73,') && getComputedStyle(document.querySelector('.ui-field')).outlineWidth === '3px'",
            "green field focus"
        );
        await evaluate("document.querySelector('.ui-field').setAttribute('aria-invalid','true')");
        await waitFor(
            "getComputedStyle(document.querySelector('.ui-field')).borderTopColor === 'rgb(184, 59, 59)'",
            "invalid field stays red"
        );
        await evaluate("document.querySelector('.ui-field').removeAttribute('aria-invalid')");
        assert.equal(await evaluate("getComputedStyle(document.querySelector('.ui-field')).minHeight"), "46px");
        assert.equal(
            await evaluate(
                "getComputedStyle(document.querySelector('.edit-actions .edit-button-primary')).backgroundColor"
            ),
            "rgb(33, 92, 73)"
        );
        const actionPoint = await pointerPosition(".edit-actions .edit-button-primary");
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", ...actionPoint });
        await waitFor(
            "getComputedStyle(document.querySelector('.edit-actions .edit-button-primary')).backgroundColor === 'rgb(22, 67, 50)'",
            "green button hover"
        );
        await evaluate(
            "document.querySelector('.edit-actions .edit-button-primary').disabled=true;document.querySelector('.edit-fieldset').disabled=true"
        );
        assert.equal(
            await evaluate("getComputedStyle(document.querySelector('.edit-actions .edit-button-primary')).cursor"),
            "wait"
        );
        await waitFor(
            "document.querySelector('.ui-field').matches(':disabled') && getComputedStyle(document.querySelector('.edit-fieldset')).opacity === '0.7'",
            "muted disabled field"
        );
        await evaluate(app + ".$testStore.dispatch('setActiveLanguage','en');" + app + ".$i18n.locale='en'");
        await navigate(base + "/");
        assert.equal(await evaluate("document.querySelector('.social-sidebar [aria-current=page]').pathname"), "/");
        await evaluate("document.querySelector('#navbarDropdown').click()");
        assert.equal(
            await evaluate("getComputedStyle(document.querySelector('.ui-dropdown-menu')).borderRadius"),
            "12px"
        );
        await press("Escape");
        await send("Emulation.setFocusEmulationEnabled", { enabled: false });
    });
    async function mountModal(name, props = {}, binding = "show", event = "updateVisibleState") {
        await evaluate(
            `qaMount(${JSON.stringify(name)},${JSON.stringify(props)},${JSON.stringify(binding)},${JSON.stringify(
                event
            )})`
        );
        await waitFor(
            "document.querySelector('[role=dialog][aria-modal=true]') && document.querySelector('[role=dialog][aria-modal=true]').contains(document.activeElement)",
            "modal focus " + name
        );
        assert.equal(await evaluate("document.body.style.overflow"), "hidden");
        assert.equal(
            await evaluate("getComputedStyle(document.querySelector('[role=dialog][aria-modal=true]')).borderRadius"),
            "16px"
        );
        assert.equal(
            await evaluate("getComputedStyle(document.querySelector('[role=dialog][aria-modal=true]')).color"),
            "rgb(36, 52, 44)"
        );
        assert(
            await evaluate(
                "!!document.getElementById(document.querySelector('[role=dialog][aria-modal=true]').getAttribute('aria-labelledby'))"
            )
        );
    }
    async function closeModal() {
        await evaluate("qaHost.open=false");
        await waitFor("!document.querySelector('[role=dialog]')", "dialog closed");
    }
    async function confirmModal() {
        await evaluate("document.querySelector('[role=dialog][aria-modal=true] footer button:last-child').click()");
    }
    const dialogs = [
        [
            "AlertMessageModal",
            {
                alertMessageTitle: "Fixture confirmation",
                alertMessageBody: "Fixture message",
                isSuccessfulMessage: true,
            },
            "showAlertModal",
            "onUpdateVisibleState",
        ],
        ["AskForOtcModal", { durationInSeconds: 30 }, "showOtcModal", "onUpdateVisibleState"],
        ["LoadingModal", {}, "showLoadingModal", "onUpdateVisibleState"],
        ["CreateBlockModal", { user: fixtureReader, blockable_type: "User", blockable_id: fixtureReader.id }],
        ["CreateReportModal", { user: fixtureReader, complainable_type: "User", complainable_id: fixtureReader.id }],
        ["LibraryFollowersModal", { library: fixtureLibrary }],
        ["UserFollowersModal", { user: fixtureReader }],
        ["UserFollowingListModal", { user: fixtureReader }],
        ["UploadLibraryCoverModal", { library: fixtureLibrary }],
        ["UploadLibraryLogoModal", { library: fixtureLibrary }],
        [
            "CreateLibraryMemberRequestModal",
            { library: { ...fixtureLibrary, id: String(fixtureLibrary.id) } },
            "showMemberRequestModal",
            "onUpdateVisibleState",
        ],
        ["CreateOrEditPostModal", { postable_type: "User", postable_id: user.id }],
        ["PostLikesModal", { post: { id: 123 } }],
        ["UploadMyCoverModal", {}],
        ["UploadMyPhotoModal", {}],
    ];
    await check("all 15 dialogs have unique names, trapped focus and reversible scroll locking", async () => {
        for (const [name, props, binding, event] of dialogs) {
            await mountModal(name, props, binding, event);
            if (name === "CreateOrEditPostModal" || name === "UploadMyPhotoModal") {
                await screenshot("theme-dialog-" + name + "-desktop");
                await resize(390, 844);
                await screenshot("theme-dialog-" + name + "-mobile");
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                await resize(1440, 1000);
            }
            await evaluate("document.querySelector('[role=dialog] footer button:last-child')?.focus()");
            await press("Tab");
            assert(await evaluate("document.querySelector('[role=dialog]').contains(document.activeElement)"));
            await evaluate("qaHost.open=false");
            await waitFor("!document.querySelector('[role=dialog]')", "close " + name);
            assert.equal(await evaluate("document.body.style.overflow"), "");
            assert.equal(await evaluate("document.activeElement.id"), "qa-open");
            assert.equal(await evaluate("document.querySelector('#app > nav').hasAttribute('aria-hidden')"), false);
        }
    });
    await check("overlapping dialogs keep unique IDs, topmost focus and scroll locking until all close", async () => {
        await mountModal("UserFollowersModal", { user: fixtureReader });
        await evaluate(
"window.__ALORFERI_TEST__.mountNested()"
        );
        await waitFor(
            "document.querySelectorAll('[role=dialog]').length===2 && document.querySelector('[aria-modal=true]').contains(document.activeElement)",
            "nested dialog focus"
        );
        assert.equal(await evaluate("new Set([...document.querySelectorAll('[role=dialog]')].map(d=>d.id)).size"), 2);
        await press("Escape");
        await waitFor("document.querySelectorAll('[role=dialog]').length===1", "topmost dismissal");
        assert.equal(await evaluate("document.body.style.overflow"), "hidden");
        await evaluate("window.__ALORFERI_TEST__.disposeNested()");
        await closeModal();
        assert.equal(await evaluate("document.body.style.overflow"), "");
        await mountModal("UserFollowersModal", { user: fixtureReader });
        await evaluate("window.__ALORFERI_TEST__.disposeFixture()");
        await waitFor(
            "!document.querySelector('[role=dialog]') && document.body.style.overflow===''",
            "dialog unmount cleanup"
        );
    });
    await check("dialogs honor Escape/backdrop dismissal and persistent loading states", async () => {
        await mountModal("UserFollowersModal", { user: fixtureReader });
        await press("Escape");
        await waitFor("!document.querySelector('[role=dialog]')", "Escape dismissal");
        await mountModal("UserFollowersModal", { user: fixtureReader });
        await evaluate(
            "document.querySelector('[role=dialog]').parentElement.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))"
        );
        await waitFor("!document.querySelector('[role=dialog]')", "backdrop dismissal");
        await mountModal("LoadingModal", {}, "showLoadingModal", "onUpdateVisibleState");
        await press("Escape");
        await evaluate(
            "document.querySelector('[role=dialog]').parentElement.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}))"
        );
        assert(await evaluate("!!document.querySelector('[role=dialog]')"));
        await closeModal();
        await mountModal("LibraryFollowersModal", { library: fixtureLibrary });
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", "read-only OK dismissal");
    });
    await check("post dialog validates, prevents duplicate submission and keeps errors retryable", async () => {
        await mountModal("CreateOrEditPostModal", { postable_type: "User", postable_id: user.id });
        await confirmModal();
        assert.equal(await evaluate("qaCalls.length"), 0);
        await evaluate(
            "(() => {const t=document.querySelector('[role=dialog] textarea');t.value='Fixture discussion';t.dispatchEvent(new Event('input',{bubbles:true}));qaHold=true;})()"
        );
        await confirmModal();
        await waitFor("qaCalls.length===1", "post dispatched");
        await confirmModal();
        assert.equal(await evaluate("qaCalls.length"), 1);
        assert.equal(await evaluate("document.querySelector('[role=dialog]').getAttribute('aria-busy')"), "true");
        await press("Escape");
        assert(await evaluate("!!document.querySelector('[role=dialog]')"));
        await evaluate("qaResolve({data:{data:{attributes:{id:1}}}})");
        await waitFor("!document.querySelector('[role=dialog]')", "post success");
        await mountModal("CreateOrEditPostModal", { postable_type: "User", postable_id: user.id });
        await evaluate(
            "(() => {qaFail=true;const t=document.querySelector('[role=dialog] textarea');t.value='Retry discussion';t.dispatchEvent(new Event('input',{bubbles:true}));})()"
        );
        await confirmModal();
        await waitFor(
            "document.querySelector('[role=dialog] [role=alert]') && document.querySelector('[role=dialog] footer button:last-child').disabled===false",
            "post failure recovery"
        );
        assert.equal(await evaluate("document.querySelector('[role=dialog] textarea').value"), "Retry discussion");
        await evaluate("qaFail=false");
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", "post retry");
    });
    async function checkLibraryPosting() {
      await check("post editor keeps its wall context and puts Place below images", async () => {
        scenario.libraryPosting = true;
        await mountModal('CreateOrEditPostModal', { postable_type: 'User' });
        await waitFor("document.querySelector('[data-library-picker=location] button')", 'place picker');
        assert(!await evaluate("document.querySelector('[data-library-picker=wall]')"));
        assert.equal(await evaluate("document.querySelectorAll('[role=dialog] [data-library-picker]').length"), 1);
        assert(await evaluate("Boolean(document.querySelector('[role=dialog] input[type=file]').compareDocumentPosition(document.querySelector('[data-library-picker=location]')) & Node.DOCUMENT_POSITION_FOLLOWING)"));
        await evaluate("(() => {const input=document.querySelector('[role=dialog] textarea');input.value='Library discussion draft';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-library-picker=location] > button').click();})()");
        await waitFor("document.querySelector('[data-library-picker=location] li button')", 'place choices');
        await evaluate("document.querySelector('[data-library-picker=location] li button').click()");
        assert.equal(await evaluate("document.querySelector('[role=dialog] textarea').value"), 'Library discussion draft');
        assert.equal(await evaluate("qaHost.$refs.subject.locationLibrary.id"), 765433);
        for (const language of ['en', 'bn']) {
            await evaluate(`qaHost.$stores.language.activeLanguage=${JSON.stringify(language)};qaHost.$i18n.locale=${JSON.stringify(language)}`);
            await waitFor(`document.querySelector('[data-library-picker=location] > button').innerText.startsWith(${JSON.stringify(language === 'bn' ? 'স্থান:' : 'Place:')})`, 'translated place label');
            for (const width of [1366, 390, 320]) {
                await resize(width, 844);
                assert(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"));
                await screenshot('post-place-editor-' + language + '-' + width);
            }
        }
        await evaluate("qaFail=true");
        await confirmModal();
        await waitFor("document.querySelector('[role=dialog] [role=alert]')", 'save failure keeps draft');
        assert.equal(await evaluate("document.querySelector('[role=dialog] textarea').value"), 'Library discussion draft');
        await evaluate("qaFail=false");
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", 'personal post saved');
        const values = await evaluate("qaCalls.findLast(c=>c.type==='storeUserPost').values");
        assert(!Object.hasOwn(values, 'library_id'));
        assert.equal(values.location_library_id, '765433');
        await mountModal('CreateOrEditPostModal', { postable_type: 'library', postable_id: fixtureLibrary.id });
        assert(!await evaluate("document.querySelector('[data-library-picker=wall]')"));
        await evaluate("(() => {const input=document.querySelector('[role=dialog] textarea');input.value='Official library wall discussion';input.dispatchEvent(new Event('input',{bubbles:true}));})()");
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", 'wall post saved');
        const wallCreate = await evaluate("qaCalls.findLast(c=>c.type==='storeUserPost').values");
        assert.equal(wallCreate.library_id, String(fixtureLibrary.id));
        await mountModal('CreateOrEditPostModal', { post: { id: 123, title: 'Keep title', body: 'Old discussion', postable_type: 'App\\Models\\Library', postable: fixtureLibrary, location_library: { id: 765433, name: 'Location Fixture Library' } } });
        assert(!await evaluate("document.querySelector('[data-library-picker=wall]')"));
        await evaluate("document.querySelector('[data-library-picker=location] > button').click()");
        await waitFor("document.querySelector('[data-library-picker=location] .ui-button-link')", 'remove place option');
        await evaluate("document.querySelector('[data-library-picker=location] .ui-button-link').click()");
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", 'old post edited in place');
        const edit = await evaluate("qaCalls.findLast(c=>c.type==='updateUserPost').values");
        assert(!Object.hasOwn(edit, 'library_id'));
        assert.equal(edit.location_library_id, '');
        assert.equal(edit.title, 'Keep title');
        delete scenario.libraryPosting;
        await evaluate("qaHost.$i18n.locale='en'");
        await resize(1366);
      });
    }
    await checkLibraryPosting();
    await check("all five image pickers preserve File models, previews and multipart field names", async () => {
        for (const [name, props, field] of [
            ["UploadMyPhotoModal", {}, "photo"],
            ["UploadMyCoverModal", {}, "cover"],
            ["UploadLibraryLogoModal", { library: fixtureLibrary }, "logo"],
            ["UploadLibraryCoverModal", { library: fixtureLibrary }, "cover"],
            ["CreateOrEditPostModal", { postable_type: "User", postable_id: user.id }, "image"],
        ]) {
            await mountModal(name, props);
            await evaluate(
                "(() => {const input=document.querySelector('[role=dialog] input[type=file]'),data=new DataTransfer();data.items.add(new File(['fixture image'],'fixture.png',{type:'image/png'}));input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));const t=document.querySelector('[role=dialog] textarea');if(t){t.value='Image discussion';t.dispatchEvent(new Event('input',{bubbles:true}));}})()"
            );
            await waitFor(
                "document.querySelector('[role=dialog] img[src^=blob], [role=dialog] [style*=blob]')",
                "image preview " + name
            );
            await confirmModal();
            await waitFor("!document.querySelector('[role=dialog]')", "image submitted " + name);
            assert(
                await evaluate(`qaCalls.some(c=>c.keys.includes(${JSON.stringify(field)}))`),
                name + " multipart field"
            );
        }
    });
    await check(
        "file dropping works with native validation and post/report/block actions remain retryable",
        async () => {
            await mountModal("UploadMyPhotoModal", {});
            await evaluate(
                "(() => {const data=new DataTransfer();data.items.add(new File(['image'],'dropped.png',{type:'image/png'}));document.querySelector('[role=dialog] label').dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}))})()"
            );
            await waitFor("qaHost.$refs.subject.imgFile?.name==='dropped.png'", "dropped File model");
            await confirmModal();
            await waitFor("!document.querySelector('[role=dialog]')", "dropped file submission");
            for (const [name, props] of [
                [
                    "CreateReportModal",
                    { user: fixtureReader, complainable_type: "User", complainable_id: fixtureReader.id },
                ],
                ["CreateBlockModal", { user: fixtureReader, blockable_type: "User", blockable_id: fixtureReader.id }],
            ]) {
                await mountModal(name, props);
                if (name === "CreateReportModal") {
                    await confirmModal();
                    assert.equal(await evaluate('qaCalls.filter(c=>c.type==="createReport").length'), 0);
                    await evaluate(
                        "(() => {const s=document.querySelector('[role=dialog] select');s.value='Spam';s.dispatchEvent(new Event('change',{bubbles:true}));const t=document.querySelector('[role=dialog] textarea');t.value='Fixture details';t.dispatchEvent(new Event('input',{bubbles:true}));})()"
                    );
                }
                await evaluate("qaFail=true");
                await confirmModal();
                await waitFor(
                    "document.querySelector('[role=dialog]').innerText.includes('Fixture request failed.')",
                    "retryable " + name
                );
                await evaluate("qaFail=false");
                await confirmModal();
                await waitFor("!document.querySelector('[role=dialog]')", "retried " + name);
            }
            await mountModal("CreateOrEditPostModal", {
                post: { id: 123, title: "Original", body: "Original discussion" },
                postable_type: "User",
                postable_id: user.id,
            });
            assert.equal(
                await evaluate("document.querySelector('[role=dialog] textarea').value"),
                "Original discussion"
            );
            await confirmModal();
            await waitFor("!document.querySelector('[role=dialog]')", "edit post");
            assert(await evaluate("qaCalls.some(c=>c.type==='updateUserPost')"));
        }
    );
    await check("membership consent and request failure keep the dialog open for retry", async () => {
        scenario.membership = "visitor";
        await mountModal(
            "CreateLibraryMemberRequestModal",
            { library: { ...fixtureLibrary, id: String(fixtureLibrary.id) } },
            "showMemberRequestModal",
            "onUpdateVisibleState"
        );
        await waitFor("document.querySelector('[role=dialog] [name=member-plan]')", "membership plan");
        await evaluate(`Object.assign(qaHost.$stores.user.activeUser, {
            email: "reader@example.test", email_verified_at: "2026-12-01"
        })`);
        const submit = "document.querySelector('[role=dialog] [name=member-plan]').form.requestSubmit()";
        const calls = "qaCalls.filter(c => c.type === 'createLibraryMemberRequest').length";
        await evaluate(`(() => {
            const plan = document.querySelector('[role=dialog] [name=member-plan]');
            const address = plan.form.querySelector('textarea');
            address.value = "Dhaka";
            address.dispatchEvent(new Event("input", { bubbles: true }));
            plan.click();
        })()`);
        await evaluate(submit);
        assert.equal(await evaluate(calls), 0);
        await evaluate("document.querySelector('[role=dialog] input[type=checkbox]').click();qaFail=true");
        await evaluate(submit);
        await waitFor("document.querySelector('[role=dialog] [role=alert]')?.innerText.includes('Fixture request failed')", "membership error");
        await evaluate("qaFail=false");
        await evaluate(submit);
        await waitFor("document.querySelector('[role=dialog] [role=status]')?.innerText.includes('waiting for librarian approval')", "membership retry");
        assert.equal(await evaluate(calls), 2);
        await closeModal();
        await mountModal("AskForOtcModal", { durationInSeconds: 30 }, "showOtcModal", "onUpdateVisibleState");
        await evaluate(
            "(() => {const i=document.querySelector('#ot-code-input');i.value='012345';i.dispatchEvent(new Event('input',{bubbles:true}));})()"
        );
        assert.equal(await evaluate("qaHost.$refs.subject.ot_code"), "012345");
        await confirmModal();
        await waitFor("!document.querySelector('[role=dialog]')", "legacy OTP confirmation");
    });
    await check("native comment input still submits once with Enter", async () => {
        await evaluate(`qaMount('CreatePostComment',{post:{id:123}},'show','updateVisibleState')`);
        await waitFor("document.querySelector('[aria-label=\"Write a comment\"]')", "native comment input");
        await evaluate(
            "(() => {const i=document.querySelector('[aria-label=\"Write a comment\"]');i.value='Fixture comment';i.dispatchEvent(new Event('input',{bubbles:true}));i.focus();})()"
        );
        await press("Enter");
        await waitFor("qaCalls.some(c=>c.type==='storePostComment')", "comment dispatched");
        assert.equal(await evaluate("qaCalls.filter(c=>c.type==='storePostComment').length"), 1);
    });
    await evaluate("window.__ALORFERI_TEST__.disposeFixture()");
    await check("course images: guest labels, relative/absolute URLs and missing-image fallbacks work", async () => {
        await reset();
        scenario.course = true;
        scenario.courseImageVariants = true;
        const firstRequest = courseImageRequests.length;
        await navigate(base + "/courses");
        await waitFor(
            "document.querySelectorAll('.course-image').length===5 && [...document.querySelectorAll('.course-image img')].every(i=>i.complete&&i.naturalWidth>0) && document.querySelectorAll('.course-image [role=img]').length===2",
            "course image variants"
        );
        const apiOrigin = await evaluate("new URL(" + app + ".$apiServerBaseUrl).origin");
        const sources = await evaluate("[...document.querySelectorAll('.course-image img')].map(i=>i.src)");
        assert.deepEqual(sources, [
            apiOrigin + "/course-fixtures/relative.png",
            apiOrigin + "/course-fixtures/relative-no-slash.png",
            courseImageSources[2],
        ]);
        assert.deepEqual(
            courseImageRequests.slice(firstRequest).sort(),
            [...sources, apiOrigin + "/course-fixtures/missing.png"].sort()
        );
        assert.match(
            await evaluate("document.querySelectorAll('.course-image [role=img]')[0].textContent"),
            /Course image 3/
        );
        for (const language of ["en", "bn"]) {
            await evaluate(
                app +
                    '.$testStore.dispatch("setActiveLanguage",' +
                    JSON.stringify(language) +
                    ");" +
                    app +
                    ".$i18n.locale=" +
                    JSON.stringify(language)
            );
            assert.equal(
                await evaluate("document.querySelector('.app-navbar a[href=\"/courses\"]').textContent.trim()"),
                language === "en" ? "Courses" : "কোর্সসমূহ"
            );
            for (const width of [320, 390, 768, 1024, 1366, 1440, 1920]) {
                await resize(width, width < 600 ? 844 : 1000);
                assert(
                    await evaluate("document.documentElement.scrollWidth <= innerWidth+1"),
                    "course image overflow " + width + " " + language
                );
            }
        }
        await evaluate("void (window.recoveredCourseElement=document.querySelectorAll('.course-image')[4])");
        await evaluate(`(() => {
            const c=window.__ALORFERI_TEST__.components().find(v=>v.$options.name==='CourseCatalog');
            c.response={...c.response,data:c.response.data.map((item,i)=>i===4?{...item,image_url:'/course-fixtures/recovered.png'}:item)};
        })()`);
        await waitFor(
            "document.querySelectorAll('.course-image')[4].querySelector('img')?.naturalWidth>0",
            "recovered course source"
        );
        assert(await evaluate("window.recoveredCourseElement===document.querySelectorAll('.course-image')[4]"));
        assert.equal(
            courseImageRequests.slice(firstRequest).filter((u) => u.endsWith("/missing.png")).length,
            1,
            "No fallback request loop"
        );
        await screenshot("courses-fallback-desktop");
        await resize(390, 844);
        await screenshot("courses-fallback-mobile");
        scenario.courseImageVariants = false;
    });
    await check("course images: signed-in labels and detail thumbnails recover after missing sources", async () => {
        await reset();
        await loginValues();
        await submitLogin();
        await waitFeed();
        scenario.course = true;
        await resize(1440, 1000);
        for (const source of [
            "/course-fixtures/relative.png",
            courseImageSources[2],
            null,
            "/course-fixtures/missing.png",
        ]) {
            scenario.courseImage = source;
            await navigate(base + "/courses/" + fixtureCourse.slug);
            await waitFor("document.querySelector('.course-image')", "detail image component");
            if (source && !source.endsWith("/missing.png")) {
                await waitFor("document.querySelector('.course-image img')?.naturalWidth>0", "detail thumbnail");
                assert.equal(await evaluate("document.querySelector('.course-image img').alt"), fixtureCourse.title);
            } else {
                await waitFor("document.querySelector('.course-image [role=img]')", "detail fallback");
                assert.match(await evaluate("document.querySelector('.course-image').textContent"), /Fixture Training/);
            }
        }
        await evaluate(
            "(()=>{const store=" +
                app +
                '.$testStore;store.commit("setCourse",{...store.getters.course,image_url:"/course-fixtures/recovered.png"})})()'
        );
        await waitFor("document.querySelector('.course-image img')?.naturalWidth>0", "detail source recovery");
        for (const language of ["en", "bn"]) {
            await evaluate(
                app +
                    '.$testStore.dispatch("setActiveLanguage",' +
                    JSON.stringify(language) +
                    ");" +
                    app +
                    ".$i18n.locale=" +
                    JSON.stringify(language)
            );
            assert.equal(
                await evaluate("document.querySelector('.social-sidebar a[href=\"/courses\"]').textContent.trim()"),
                language === "en" ? "Courses" : "কোর্সসমূহ"
            );
        }
        await evaluate(app + '.$testStore.dispatch("setActiveLanguage","en");' + app + '.$i18n.locale="en"');
        delete scenario.courseImage;
    });
    await check("course cards, cart actions and application forms retain their behavior", async () => {
        scenario.course = true;
        await navigate(base + "/courses");
        await waitFor(
            "[...document.querySelectorAll('button')].some(b=>b.innerText.includes('Add to cart'))",
            "course card"
        );
        await evaluate("[...document.querySelectorAll('button')].find(b=>b.innerText.includes('Add to cart')).click()");
        assert(await evaluate(app + ".$testStore.getters.myCart.some(c=>c.id===12345)"));
        await navigate(base + "/courses/12345/apply");
        await waitFor(
            "document.body.innerText.includes('Apply for this course') && document.querySelector('button[type=submit]')",
            "course form"
        );
        await evaluate("document.querySelector('button[type=submit]').click()");
        await waitFor(
            "document.body.innerText.includes('Fixture application accepted.')",
            "course application success"
        );
        const application = requests.findLast((r) => r.path === "/api/my-course-orders" && r.method === "POST");
        assert.equal(String(application.data.course_id), "12345");
        scenario.course = false;
    });
    await check("existing recovery route and company redirects remain reachable", async () => {
        await reset();
        await evaluate("document.querySelector('.reader-forgot a').click()");
        await waitFor(
            "location.pathname === '/login-with-otc-to-reset-password' && document.querySelector('#loginWithOtcForm')",
            "password recovery"
        );
        assert.equal(await evaluate("document.querySelector('#app').classList.contains('reader-auth-active')"), false);
        await send("Page.navigate", { url: base + "/about?from=private#private" });
        await waitFor(
            "location.href === 'https://about.alorferi.com/' && document.title === 'Company destination fixture'",
            "company redirect"
        );
    });
    assert.deepEqual(errors, [], "Uncaught browser exceptions");
    assert.deepEqual(warnings, [], "Unexpected browser warnings");
    fs.writeFileSync(
        output,
        JSON.stringify(
            { base, mockedBackend: true, results, requests, errors, warnings, redirects, canceledInterceptions },
            null,
            2
        )
    );
}
main()
    .catch((error) => {
        fs.writeFileSync(
            output,
            JSON.stringify(
                { base, mockedBackend: true, results, requests, errors, warnings, failure: error.stack },
                null,
                2
            )
        );
        console.error(error.stack);
        process.exitCode = 1;
    })
    .finally(() => {
        if (socket) socket.close();
        chrome.once("exit", () => {
            fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        });
        chrome.kill("SIGTERM");
    });
