import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import LibraryOverview from "@/components/profile/LibraryOverview.vue";
import { isLibraryOpen, weeklyHolidays } from "@/components/profile/guestHours";

const hours = { opens: "09:00:00", closes: "18:00:00", timezone: "Asia/Dhaka", off_days: 32 };
describe("guest library activities", () => {
    it("uses the local day, weekly holiday and exact closing time", () => {
        expect(isLibraryOpen(hours, Date.parse("2026-12-14T03:00Z"))).toBe(true);
        expect(isLibraryOpen(hours, Date.parse("2026-12-14T12:00Z"))).toBe(false);
        expect(isLibraryOpen(hours, Date.parse("2026-12-11T04:00Z"))).toBe(false);
        expect(weeklyHolidays(32, "en")).toBe("Friday");
        expect(isLibraryOpen({ ...hours, opens: null }, Date.now())).toBeNull();
        expect(isLibraryOpen({ ...hours, timezone: "Missing" }, Date.now())).toBeNull();
    });
    it("uses the previous opening day after midnight for overnight hours", () => {
        const overnight = { ...hours, opens: "20:00:00", closes: "02:00:00" };
        expect(isLibraryOpen(overnight, Date.parse("2026-12-10T19:00Z"))).toBe(true);
        expect(isLibraryOpen(overnight, Date.parse("2026-12-11T19:00Z"))).toBe(false);
    });

    function screen(public_contacts, get) {
        return mount(LibraryOverview, {
            props: { record: { id: "123", name: "Books", public_contacts, email: "hidden@example.org", phone: "123456789", total_books: 0 } },
            global: { stubs: { Loading: true }, mocks: { $t: (key, args) => args?.count ?? key, $n: String, $i18n: { locale: "en" }, $apiServerBaseUrl: "", $axios: { get } } }
        });
    }

    it("renders only allowed contact fields and separates books and posts without further API calls", async () => {
        const get = vi.fn().mockResolvedValue({ data: { data: [
            { type: "post", excerpt: "<script>text</script>" }, { type: "book", title: "Novel" }, { type: "book" }, { type: "book", title: "Hidden" }
        ] } });
        const wrapper = screen({ mobile: "+8801700000000", website: "javascript:alert(1)", hours }, get);
        await flushPromises();
        expect(wrapper.findAll("a").map(a => a.attributes("href"))).toEqual(["tel:+8801700000000"]);
        expect(wrapper.find(".guest-intro").exists()).toBe(false);
        expect(wrapper.text()).not.toContain("hidden@example.org");
        expect(wrapper.find("script").exists()).toBe(false);
        expect(wrapper.findAll("article")).toHaveLength(4);
        expect(wrapper.findAll('.guest-activity-group')[0].findAll('article')).toHaveLength(3);
        expect(wrapper.findAll('.guest-activity-group')[1].findAll('article')).toHaveLength(1);
        await wrapper.get(".guest-book").trigger("click");
        await wrapper.get(".guest-engage button").trigger("click");
        expect(wrapper.emitted("select")).toEqual([["books"], ["posts"]]);
        expect(get).toHaveBeenCalledOnce();
        expect(get).toHaveBeenCalledWith("/api/public/libraries/123/activities", expect.objectContaining({ headers: { Authorization: null } }));
        wrapper.unmount();
    });

    it("keeps a public introduction without disclosing unapproved contacts and opens About through login", async () => {
        const wrapper = screen(undefined, vi.fn().mockResolvedValue({ data: { data: [] } }));
        await flushPromises();
        const intro = wrapper.get(".guest-intro");
        expect(intro.get("strong").text()).toBe("0");
        expect(intro.find("p").exists()).toBe(false);
        expect(wrapper.find("aside a").exists()).toBe(false);
        expect(wrapper.html()).not.toMatch(/hidden@example.org|123456789/);
        await intro.get("button").trigger("click");
        expect(wrapper.emitted("select")).toEqual([["about"]]);
        wrapper.unmount();
    });

    it("accepts empty contacts serialized as an array by the initial HTML adapter", async () => {
        const wrapper = screen([], vi.fn().mockResolvedValue({ data: { data: [] } }));
        await flushPromises();
        expect(wrapper.find('.guest-intro').exists()).toBe(true);
        expect(wrapper.find('aside a').exists()).toBe(false);
        expect(wrapper.findAll('.guest-activity-group')).toHaveLength(2);
        wrapper.unmount();
    });

    it("keeps both columns when retrying an activity failure or showing an empty feed", async () => {
        const get = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: { data: [] } });
        const wrapper = screen({}, get);
        await flushPromises();
        expect(wrapper.get(".guest-activity [role=alert]").text()).toBe("social.requestError");
        await wrapper.get(".guest-activity button").trigger("click");
        await flushPromises();
        expect(wrapper.find(".guest-contact").exists()).toBe(true);
        expect(wrapper.findAll(".guest-activity [role=status]").map(item => item.text())).toEqual(["publicLibrary.noBooks", "publicLibrary.noPosts"]);
        wrapper.unmount();
    });

    it("limits each group to three for both API and initial bootstrap data", async () => {
        const cards = Array.from({ length: 5 }, (_, i) => [
            { type: "book", title: "Book " + i }, { type: "post", excerpt: "Post " + i }
        ]).flat();
        const get = vi.fn();
        const wrapper = mount(LibraryOverview, {
            props: { record: { id: "123", name: "Books", public_contacts: {}, public_activities: cards } },
            global: { mocks: { $t: key => key, $i18n: { locale: "en" }, $axios: { get } } }
        });
        await flushPromises();
        expect(wrapper.findAll(".guest-activity-group").map(group => group.findAll("article").length)).toEqual([3, 3]);
        expect(wrapper.text()).not.toMatch(/Book 3|Post 3/);
        expect(get).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("uses the same overview for signed-in details, sharing and both full sections", async () => {
        const record = {
            id: "123", name: "Books", public_username: "library.name", public_activities: [],
            email: "member@example.test", email_verified_at: "2026-12-19",
            address: { village: "Village" }, opening_time_at: "09:00", closing_time_at: "18:00",
            TIMEZONE: "Asia/Dhaka", location: { lat: 23, lon: 90 }
        };
        const wrapper = mount(LibraryOverview, {
            props: { record, signedIn: true },
            global: { mocks: { $t: key => key, $i18n: { locale: "en" } } }
        });
        await flushPromises();
        expect(wrapper.get(".guest-hours").text()).toContain("9:00");
        expect(wrapper.get(".library-about-verified").text()).toContain("Verified");
        expect(wrapper.get(".guest-contact a[href^='mailto:']").attributes("href")).toBe("mailto:member%40example.test");
        expect(wrapper.get(".guest-contact .contact-row + .library-sharing #library-share-link").element.value)
            .toBe("https://alorferi.com/library.name");
        expect(wrapper.findAll(".library-section-heading h2").map(h => h.text()))
            .toEqual(["publicLibrary.recentBooks", "publicLibrary.recentPosts"]);
        for (const more of wrapper.findAll(".library-more")) await more.trigger("click");
        expect(wrapper.emitted("select")).toEqual([["books"], ["posts"]]);
        wrapper.unmount();
    });

    it.each(["made_private_at", "locked_at"])("omits sharing and public activity requests when %s is set", key => {
        const get = vi.fn();
        const wrapper = mount(LibraryOverview, {
            props: { record: { id: "123", name: "Books", [key]: "today" }, signedIn: true },
            global: { mocks: { $t: name => name, $i18n: { locale: "en" }, $axios: { get } } }
        });
        expect(wrapper.find(".library-sharing").exists()).toBe(false);
        expect(get).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("expands the public introduction without login and never renders it as HTML", async () => {
        const about = "বই পড়ি...\nনিজেকে আলোকিত করি। " + "পরিচিতি ".repeat(40) + "<img src=x onerror=alert(1)>";
        const wrapper = mount(LibraryOverview, {
            props: { record: { id: "123", name: "Books", about, public_contacts: { mobile: "01774565931" }, public_activities: [] } },
            global: { mocks: { $t: key => key, $i18n: { locale: "bn" } } }
        });
        await flushPromises();
        const toggle = wrapper.get('.guest-about button');
        expect(toggle.attributes('aria-expanded')).toBe('false');
        expect(wrapper.get('#guest-library-about').text()).toContain('বই পড়ি');
        expect(wrapper.find('#guest-library-about img').exists()).toBe(false);
        expect(wrapper.get('aside a').attributes('href')).toBe('tel:01774565931');
        await toggle.trigger('click');
        expect(toggle.attributes('aria-expanded')).toBe('true');
        expect(wrapper.get('#guest-library-about').classes()).not.toContain('profile-excerpt');
        expect(wrapper.emitted('select')).toBeUndefined();
        wrapper.unmount();
    });
});
