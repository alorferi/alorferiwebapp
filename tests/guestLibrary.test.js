import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import GuestLibrary from "@/components/profile/GuestLibrary.vue";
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
        return mount(GuestLibrary, {
            props: { record: { id: "123", name: "Books", public_contacts, email: "hidden@example.org" } },
            global: { stubs: { Loading: true }, mocks: { $t: key => key, $i18n: { locale: "en" }, $apiServerBaseUrl: "", $axios: { get } } }
        });
    }

    it("renders only allowed contact fields and limits guests to three cards without further API calls", async () => {
        const get = vi.fn().mockResolvedValue({ data: { data: [
            { type: "post", excerpt: "<script>text</script>" }, { type: "book", title: "Novel" }, { type: "book" }, { type: "book", title: "Hidden" }
        ] } });
        const wrapper = screen({ mobile: "+8801700000000", website: "javascript:alert(1)", hours }, get);
        await flushPromises();
        expect(wrapper.findAll("a").map(a => a.attributes("href"))).toEqual(["tel:+8801700000000"]);
        expect(wrapper.text()).not.toContain("hidden@example.org");
        expect(wrapper.find("script").exists()).toBe(false);
        expect(wrapper.findAll("article")).toHaveLength(3);
        await wrapper.get(".guest-book").trigger("click");
        await wrapper.get(".guest-engage button").trigger("click");
        expect(wrapper.emitted("login")).toEqual([["books"], ["posts"]]);
        expect(get).toHaveBeenCalledOnce();
        expect(get).toHaveBeenCalledWith("/api/public/libraries/123/activities", expect.objectContaining({ headers: { Authorization: null } }));
        wrapper.unmount();
    });

    it("retries an activity failure and hides empty sections", async () => {
        const get = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: { data: [] } });
        const wrapper = screen({}, get);
        await flushPromises();
        expect(wrapper.find("aside").exists()).toBe(false);
        await wrapper.get("button").trigger("click");
        await flushPromises();
        expect(wrapper.find("section").exists()).toBe(false);
        wrapper.unmount();
    });
});
