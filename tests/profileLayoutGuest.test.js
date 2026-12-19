import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import ProfileLayout from "@/components/profile/ProfileLayout.vue";

describe("library profile after logout", () => {
    it("keeps the selected tab and URL while hiding authenticated content", async () => {
        const replace = vi.fn().mockResolvedValue();
        const wrapper = mount(ProfileLayout, {
            props: { library: true, guest: true, record: { id: 12, name: "পাঠাগার", total_books: 3 } },
            global: {
                stubs: { ProfileCover: true, ProfileActions: true, LibraryOverview: true },
                mocks: {
                    $t: key => key,
                    $i18n: { locale: "bn" },
                    $route: { path: "/Pathagar", query: { tab: "books", source: "share" }, hash: "#shelf" },
                    $router: { replace },
                    $stores: { pageTitle: { setPageTitle: vi.fn(), profileKind: null } }
                }
            }
        });
        expect(wrapper.get('[data-tab="books"]').attributes("aria-current")).toBe("page");
        expect(wrapper.find(".profile-content").exists()).toBe(false);
        expect(wrapper.find(".profile-invite").exists()).toBe(true);
        expect(replace).not.toHaveBeenCalled();

        await wrapper.get(".profile-invite .profile-primary").trigger("click");
        expect(wrapper.emitted("authenticate")).toEqual([["login", undefined]]);
        await wrapper.get('[data-tab="about"]').trigger("click");
        expect(replace).toHaveBeenCalledWith({
            path: "/Pathagar", query: { tab: undefined, source: "share" }, hash: "#shelf"
        });
        wrapper.unmount();
    });
});
