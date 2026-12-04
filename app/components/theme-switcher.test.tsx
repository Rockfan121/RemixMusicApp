import { renderToStaticMarkup } from "react-dom/server";
import {
	getTheme,
	setTheme,
	ThemeSwitcherSafeHTML,
	ThemeSwitcherScript,
} from "@/components/theme-switcher";

function bootstrapScript(): string {
	const html = renderToStaticMarkup(<ThemeSwitcherScript />);
	const doc = new DOMParser().parseFromString(html, "text/html");
	return doc.querySelector("script")?.textContent ?? "";
}

function runBootstrap() {
	// Same code the browser runs before first paint.
	new Function(bootstrapScript())();
}

beforeEach(() => {
	localStorage.clear();
	document.documentElement.removeAttribute("data-theme");
});

describe("theme bootstrap script", () => {
	it.each(["light", "dark", "dkviolet", "sky"])(
		"applies the stored theme %s",
		(theme) => {
			localStorage.setItem("theme", theme);

			runBootstrap();

			expect(document.documentElement.getAttribute("data-theme")).toBe(theme);
		},
	);

	it.each([
		"evil",
		"system",
		"",
		"light ",
		"LIGHT",
		'"><script>alert(1)</script>',
		"dark\r\nX: y",
		"__proto__",
		"toString",
	])("ignores the unknown stored theme %j", (theme) => {
		localStorage.setItem("theme", theme);

		runBootstrap();

		expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
	});

	it("does nothing when no theme is stored", () => {
		runBootstrap();

		expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
	});
});

describe("getTheme / setTheme", () => {
	it.each(["evil", "<img>", "", "constructor"])(
		"falls back to system for the stored value %j",
		(value) => {
			localStorage.setItem("theme", value);

			expect(getTheme()).toBe("system");
		},
	);

	it("does not store or apply an unknown theme", () => {
		setTheme("evil");

		expect(localStorage.getItem("theme")).toBeNull();
		expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
	});

	it("stores and applies a valid theme", () => {
		setTheme("sky");

		expect(localStorage.getItem("theme")).toBe("sky");
		expect(document.documentElement.getAttribute("data-theme")).toBe("sky");
	});
});

describe("ThemeSwitcherSafeHTML", () => {
	it("ignores an invalid data-theme already on the document", () => {
		document.documentElement.setAttribute("data-theme", "evil");

		const html = renderToStaticMarkup(
			<ThemeSwitcherSafeHTML lang="en">x</ThemeSwitcherSafeHTML>,
		);

		expect(html).not.toContain("data-theme");
	});

	it("keeps a valid data-theme already on the document", () => {
		document.documentElement.setAttribute("data-theme", "dark");

		const html = renderToStaticMarkup(
			<ThemeSwitcherSafeHTML lang="en">x</ThemeSwitcherSafeHTML>,
		);

		expect(html).toContain('data-theme="dark"');
	});
});
