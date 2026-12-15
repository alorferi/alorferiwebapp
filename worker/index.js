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

// Optional edge adapter. Production currently uses the PHP adapter, never both.
export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (!["GET", "HEAD"].includes(request.method)) return fetch(request);
        if (url.pathname === "/robots.txt") {
            return new Response(request.method === "HEAD" ? null : "User-agent: *\nAllow: /\nSitemap: https://alorferi.com/sitemap.xml\n", {
                headers: { "Content-Type": "text/plain; charset=UTF-8", "Cache-Control": "no-store" }
            });
        }
        const sitemap = url.pathname === "/sitemap.xml" || /^\/sitemaps\/(pages|libraries-[1-9][0-9]{0,5})\.xml$/.test(url.pathname);
        if (!sitemap && url.pathname !== "/" && url.pathname !== "/libraries" && !previewPath(url.pathname)) return fetch(request);
        const originRequest = new Request(request);
        originRequest.headers.delete("If-None-Match");
        originRequest.headers.delete("If-Modified-Since");
        const origin = sitemap ? null : await fetch(originRequest);
        if (origin && (origin.status !== 200 || !origin.headers.get("Content-Type")?.toLowerCase().includes("text/html"))) return origin;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
            const endpoint = sitemap ? "/api/public" + url.pathname : "/api/public/reader-page?path=" + encodeURIComponent(url.pathname + url.search);
            const response = await fetch(env.API_ORIGIN + endpoint, {
                headers: { Accept: sitemap ? "application/xml" : "application/json" }, signal: controller.signal, redirect: "manual"
            });
            if (sitemap) return new Response(request.method === "HEAD" ? null : await response.text(), {
                status: response.status === 200 ? 200 : response.status === 404 ? 404 : 503,
                headers: { "Content-Type": "application/xml; charset=UTF-8", "Cache-Control": "no-store" }
            });
            if (![200, 404, 503].includes(response.status)) throw new Error("Anonymous page unavailable");
            const page = await response.json();
            if (!page.metadata || !page.bootstrap || typeof page.head !== "string" || typeof page.html !== "string") throw new Error("Invalid page");
            if (page.status === 301 && page.redirect?.startsWith("https://alorferi.com/")) {
                return new Response(null, { status: 301, headers: { Location: page.redirect, "Cache-Control": "no-store" } });
            }
            const bootstrap = JSON.stringify({ uri: url.pathname + url.search, status: page.status, metadata: page.metadata, bootstrap: page.bootstrap })
                .replaceAll("<", "\\u003c").replaceAll(">", "\\u003e").replaceAll("&", "\\u0026");
            const rendered = new globalThis.HTMLRewriter()
                .on("head > title, head > meta[property^='og:'], head > meta[name^='twitter:'], head > meta[name='description'], head > meta[name='robots'], head > link[rel='canonical'], head > script[type='application/ld+json'], noscript, #reader-bootstrap", {
                    element(element) { element.remove(); }
                })
                .on("head", { element(head) { head.append(page.head, { html: true }); } })
                .on("#app-root", { element(root) { root.setInnerContent(page.html, { html: true }); } })
                .on("body", { element(body) { body.append('<script id="reader-bootstrap" type="application/json">' + bootstrap + '</script>', { html: true }); } })
                .transform(origin);
            const headers = new Headers(rendered.headers);
            headers.delete("ETag"); headers.delete("Last-Modified"); headers.delete("Content-Length");
            headers.set("Cache-Control", "no-store");
            if (page.status === 503) headers.set("Retry-After", "60");
            return new Response(request.method === "HEAD" ? null : rendered.body, { status: page.status, headers });
        } catch {
            return new Response(request.method === "HEAD" ? null : '<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Alor Feri</title><h1>সাময়িকভাবে অনুপলব্ধ</h1></html>', {
                status: 503, headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store", "Retry-After": "60" }
            });
        } finally { clearTimeout(timeout); }
    }
};
