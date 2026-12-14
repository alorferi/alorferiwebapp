// Keep static Vue routes ahead of the single-segment username route.
const reserved = new Set([
    "verify-email", "libraries", "users", "login", "achievements", "register", "login-with-otc-to-reset-password",
    "reset-password", "about", "help", "awards", "products", "research", "courses", "my-courses", "advertisers",
    "careers", "pricing", "privacy-policy", "contact-us", "api", "assets", "developers", "favicon.ico",
    "stalls", "robots.txt", "sitemap.xml", "manifest.json", "index.html"
]);

export function previewPath(pathname) {
    let path;
    try {
        path = decodeURIComponent(pathname.replace(/\/$/, ""));
    } catch {
        return null;
    }
    if (/%2f/i.test(pathname)) return null;
    if (/^\/(libraries|users)\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(path)) {
        return "/api/public" + path.toLowerCase();
    }
    const name = path.slice(1);
    if (reserved.has(name.toLowerCase()) || !/^[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]{0,254}$/u.test(name)) return null;
    return "/api/public/profiles/" + encodeURIComponent(name);
}

function escape(value) {
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function metadata(profile, apiOrigin) {
    const data = profile?.attributes;
    const title = data ? data.name + " | Alor Feri" : "Alor Feri";
    const description = data?.tagline || (profile?.type === "User" ? "আলোর ফেরীতে পাঠকের প্রোফাইল" : "আলোর ফেরী • পাঠাগারভিত্তিক সামাজিক যোগাযোগমাধ্যম");
    const image = data?.image_url || apiOrigin + "/images/defaults/logo_large.png";
    const og = {
        title, description, image, type: profile?.type === "User" ? "profile" : "website",
        site_name: "Alor Feri", ...(data && { url: data.canonical_url, "image:width": 512, "image:height": 512 })
    };
    const twitter = { card: "summary", title, description, image };
    return [
        "<title>" + escape(title) + "</title>",
        ...(data ? ['<link rel="canonical" href="' + escape(data.canonical_url) + '">'] : []),
        ...Object.entries(og).map(([key, value]) => '<meta property="og:' + key + '" content="' + escape(value) + '">'),
        ...Object.entries(twitter).map(([key, value]) => '<meta name="twitter:' + key + '" content="' + escape(value) + '">')
    ].join("\n");
}

async function lookup(apiOrigin, path) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
        // Build a fresh anonymous request. Never forward the visitor's headers or query.
        const response = await fetch(apiOrigin + path, {
            headers: { Accept: "application/json" }, signal: controller.signal, redirect: "manual"
        });
        if (!response.ok) return null;
        const { data } = await response.json();
        const profile = data?.attributes;
        if (!["Library", "User"].includes(data?.type) || !profile?.name ||
            !profile.image_url?.startsWith(apiOrigin + "/api/public/") ||
            !profile.canonical_url?.startsWith("https://alorferi.com/")) return null;
        return data;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

export default {
    async fetch(request, env) {
        const path = request.method === "GET" && previewPath(new URL(request.url).pathname);
        if (!path) return fetch(request);

        // The static SPA file's validators do not track profile changes.
        const originRequest = new Request(request);
        originRequest.headers.delete("If-None-Match");
        originRequest.headers.delete("If-Modified-Since");
        const origin = await fetch(originRequest);
        if (origin.status !== 200 || !origin.headers.get("Content-Type")?.toLowerCase().includes("text/html")) return origin;

        const profile = await lookup(env.API_ORIGIN, path);
        const tags = metadata(profile, env.API_ORIGIN);
        const result = new globalThis.HTMLRewriter()
            .on("head > title, head > meta[property^='og:'], head > meta[name^='twitter:'], head > link[rel='canonical']", {
                element(element) { element.remove(); }
            })
            .on("head", { element(head) { head.append(tags, { html: true }); } })
            .transform(origin);
        result.headers.delete("ETag");
        result.headers.delete("Last-Modified");
        result.headers.set("Cache-Control", "no-store");
        return result;
    }
};
