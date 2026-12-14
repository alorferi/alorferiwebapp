import { describe, expect, it } from "vitest";
import { canonicalProfile, myProfilePath, profilePath, profileShareUrl } from "../src/profileLinks";

describe("profile destinations", () => {
    it("uses only confirmed public names", () => {
        for (const name of [null, undefined, "name@example.com", "01712345678", "../someone", "x/y"]) {
            const record = { id: "abc", username: "taken", public_username: name };
            expect(profilePath(record)).toBe("/users/abc");
            expect(profilePath(record, true)).toBe("/libraries/abc");
        }
        const record = { id: "abc", public_username: "পাঠক" };
        expect(profileShareUrl(record)).toBe("https://alorferi.com/" + encodeURIComponent("পাঠক"));
        expect(myProfilePath(record)).toBe("/" + encodeURIComponent("পাঠক"));
        expect(profilePath(record, true)).toBe(myProfilePath(record));
    });

    it("retains the selected tab and hash without redirecting a canonical page", () => {
        const record = { id: 12, public_username: "new.name" };
        const route = { path: "/old.name", query: { tab: "members" }, hash: "#here" };
        expect(canonicalProfile(route, record, true)).toEqual({ ...route, path: "/new.name" });
        expect(canonicalProfile({ ...route, name: "library-about" }, record, true).query.tab).toBe("about");
        expect(canonicalProfile({ ...route, path: "/new.name" }, record)).toBeNull();
        expect(canonicalProfile({ ...route, name: "unique-name" }, { ...record, public_username: null }).path).toBe("/users/12");
    });
});
