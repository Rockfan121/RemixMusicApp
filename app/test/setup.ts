import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { server } from "@/mocks/server";

// Node >=25 defines its own global `localStorage` getter (undefined without
// --localstorage-file) that shadows jsdom's. Re-expose jsdom's Web Storage.
const jsdomWindow = (globalThis as { jsdom?: { window: Window } }).jsdom
	?.window;
if (jsdomWindow) {
	for (const key of ["localStorage", "sessionStorage"] as const) {
		Object.defineProperty(globalThis, key, {
			configurable: true,
			get: () => jsdomWindow[key],
		});
	}
}

// Start MSW server before all tests, reset handlers after each test,
// and stop the server after all tests have run.
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
	cleanup();
	server.resetHandlers();
});
afterAll(() => server.close());
