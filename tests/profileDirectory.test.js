import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import ProfileDirectory from "@/components/profile/ProfileDirectory.vue";

function directory(fetchLibraryBooks) {
    return mount(ProfileDirectory, {
        props: {
            library: { id: "library" },
            itemComponent: { props: ["item"], template: "<span>{{ item.title }}</span>" },
            books: true
        },
        global: { mocks: { $t: key => key, $actions: { fetchLibraryBooks } } }
    });
}

describe("Profile directory", () => {
    afterEach(() => vi.useRealTimers());
    it("cancels superseded searches and discards a late response", async () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const jobs = [];
        const wrapper = directory(payload => new Promise(resolve => jobs.push({ ...payload, resolve })));
        const input = wrapper.get("input");
        await input.setValue("old");
        await input.setValue("  new  ");
        expect(jobs[0].signal.aborted).toBe(true);
        vi.advanceTimersByTime(300);
        expect(jobs).toHaveLength(2);
        expect(jobs[1]).toMatchObject({ term: "new", page: 1, library_id: "library" });
        const page = title => ({ data: { meta: {}, data: [{ attributes: { title, id: 1 } }] } });
        jobs[1].resolve(page("new"));
        await flushPromises();
        jobs[0].resolve(page("old"));
        await flushPromises();
        expect(wrapper.text()).toContain("new");
        expect(wrapper.text()).not.toContain("old");
        await input.setValue("cancel on leave");
        wrapper.unmount();
        vi.advanceTimersByTime(300);
        expect(jobs).toHaveLength(2);
    });
    it("distinguishes denied access from an empty list", async () => {
        const wrapper = directory(() => Promise.reject({ response: { status: 403 } }));
        await flushPromises();
        expect(wrapper.get('[role="alert"]').text()).toBe("profilePage.restricted");
        expect(wrapper.find("button").exists()).toBe(false);
        wrapper.unmount();
    });
});
