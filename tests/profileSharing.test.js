import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import worker, { metadata, previewPath } from "../worker/index.js";

const id = "4911b1c0-13b2-4bf5-b452-cac734ef55c1";
const origin = "https://dash.alorferi.com";
const site = "https://alorferi.com";

describe("profile link previews", () => {
    it("keeps every static Vue route, assets and nested actions out of the lookup", () => {
        const routes = readFileSync("src/router.js", "utf8");
        for (const [, path] of routes.matchAll(/path: "(\/[^":]*)"/g)) {
            expect(previewPath(path), path).toBeNull();
        }
        for (const path of ["/", "/login/", "/LOGIN", "/favicon.ico", "/assets/main.js", "/%2Fadmin", "/%E0",
            "/api/public/profiles/reader", "/libraries/" + id + "/edit", "/users/me", "/reader@example.org"]) {
            expect(previewPath(path), path).toBeNull();
        }
    });

    it("maps both ID routes and encoded aliases to public endpoints", () => {
        for (const group of ["users", "libraries"]) {
            expect(previewPath("/" + group + "/" + id + "/")).toBe("/api/public/" + group + "/" + id);
        }
        for (const name of ["alorferipathagar", "book.reader", "পাঠক"]) {
            expect(previewPath("/" + encodeURIComponent(name))).toBe("/api/public/profiles/" + encodeURIComponent(name));
        }
    });

    it.each(["Library", "User"])("escapes %s data in the initial document head", type => {
        const group = type === "Library" ? "libraries" : "users";
        const attributes = {
            name: 'পাঠক & "বই" </title><script>bad()</script>',
            tagline: 'Reading "><img src=x>',
            image_url: origin + "/api/public/" + group + "/" + id + "/image",
            canonical_url: site + "/" + group + "/" + id
        };
        const head = new DOMParser().parseFromString(metadata({ type, attributes }, origin), "text/html").head;
        expect(head.querySelector("script, img")).toBeNull();
        expect(head.querySelector("title").textContent).toBe(attributes.name + " | Alor Feri");
        expect(head.querySelector('meta[property="og:title"]').content).toBe(head.querySelector("title").textContent);
        expect(head.querySelector('meta[property="og:image"]').content).toBe(attributes.image_url);
        expect(head.querySelector('meta[property="og:url"]').content).toBe(attributes.canonical_url);
        expect(head.querySelector('meta[property="og:type"]').content).toBe(type === "User" ? "profile" : "website");
        expect(head.querySelector('meta[name="twitter:image"]').content).toBe(attributes.image_url);
        expect(head.querySelector('link[rel="canonical"]').href).toBe(attributes.canonical_url);
    });

    it.each([404, 429, 503, "offline"])("returns a retryable failure on %s without disclosing profile metadata", async status => {
        const fetch = vi.fn().mockResolvedValueOnce(new Response("<html><head></head><body>app</body></html>", {
            headers: { "Content-Type": "text/html", ETag: "static" }
        }));
        if (status === "offline") fetch.mockRejectedValueOnce(new Error("offline"));
        else fetch.mockResolvedValueOnce(new Response("private", { status }));
        let tags = "";
        class Rewriter {
            on(selector, handler) {
                if (selector === "head") handler.element({ append(value) { tags = value; } });
                return this;
            }
            transform(originResponse) { return originResponse; }
        }
        vi.stubGlobal("fetch", fetch);
        vi.stubGlobal("HTMLRewriter", Rewriter);
        try {
            const request = new Request(site + "/private?key=a", { headers: { Cookie: "session", Authorization: "secret" } });
            const response = await worker.fetch(request, { API_ORIGIN: origin });
            expect(response.status).toBe(503);
            expect(await response.text()).not.toContain("private");
            expect(response.headers.get("Cache-Control")).toBe("no-store");
            expect(response.headers.has("ETag")).toBe(false);
            expect(fetch.mock.calls[1][0]).toBe(origin + "/api/public/reader-page?path=" + encodeURIComponent("/private?key=a"));
            expect(fetch.mock.calls[1][1].headers).toEqual({ Accept: "application/json" });
            expect(tags).toBe("");
            expect(tags).not.toMatch(/og:url|private|secret/);
        } finally {
            vi.unstubAllGlobals();
        }
    });
});
