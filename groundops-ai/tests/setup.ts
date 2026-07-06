import { vi } from "vitest";
import React from "react";

// next/link → plain anchor
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) =>
    React.createElement("a", { href: typeof href === "string" ? href : String(href), ...rest }, children),
}));

// next/navigation → routing stubs
export const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  usePathname: () => "/dashboard",
  useSearchParams: () => new URLSearchParams(""),
  redirect: vi.fn(),
}));

// jsdom lacks these
window.HTMLElement.prototype.scrollTo = vi.fn();
window.requestAnimationFrame = ((cb: FrameRequestCallback) => setTimeout(cb, 0)) as any;
class RO { observe() {} unobserve() {} disconnect() {} }
(window as any).ResizeObserver = RO;
