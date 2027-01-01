/*
 * SaveAsWebPage
 *
 * Saves part of a Tree App (a finished report, for example) as a single HTML file with the app's own styles and
 * working links. iPhones and iPads drop the links when they make a PDF, so this is the way to keep them there.
 * The images go inside the file, because the iPhone's Files app does not load them from the internet.
 *
 *   SaveAsWebPage.save({
 *       element: document.querySelector("#myReport"), // what to save (a copy is made; the page is not changed)
 *       title: "Descendants of ...",
 *       fileName: "Descendants Smith-1",              // without .html
 *       stylesheet: "views/myApp/myApp.css",          // optional: the app's stylesheet, as linked in index.html
 *       keepRule: (rule) => true,                     // optional: which of its CSS rules to include
 *       remove: ".myButtons",                         // optional: selector for things to leave out
 *       css: "a { color: green; }",                   // optional: extra CSS
 *       button: event.target,                         // optional: shows "Saving…" until the file is ready
 *   });
 */
window.SaveAsWebPage = class SaveAsWebPage {
    static BASE_CSS = `* { box-sizing: border-box; }
body { margin: 0; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; overflow-wrap: break-word; }
img { max-width: 100%; height: auto; }
a { color: #0645ad; }`;

    // Larger images than this (width or height, in pixels) are made smaller, to keep the file a sensible size.
    static MAX_IMAGE_SIDE = 1000;
    static IMAGES_AT_ONCE = 6;

    static async save({ fileName, button, ...pageOptions }) {
        if (SaveAsWebPage.isSaving) return;
        SaveAsWebPage.isSaving = true;
        const label = button?.textContent;
        if (button) button.textContent = "Saving\u2026";
        try {
            const page = await SaveAsWebPage.buildPage(pageOptions);
            SaveAsWebPage.download(page, `${fileName}.html`);
        } finally {
            SaveAsWebPage.isSaving = false;
            if (button) button.textContent = label;
        }
    }

    static download(page, fileName) {
        const url = URL.createObjectURL(new Blob([page], { type: "text/html" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        // Safari asks before it downloads, so keep the file available for a while.
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    }

    static async buildPage({ element, title, stylesheet, keepRule, remove, css = "" }) {
        const copy = element.cloneNode(true);
        copy.querySelectorAll(["script", remove].filter(Boolean).join(",")).forEach((el) => el.remove());
        SaveAsWebPage.fixAddresses(copy);
        await SaveAsWebPage.embedImages(copy);

        const titleElement = document.createElement("title");
        titleElement.textContent = title;
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${titleElement.outerHTML}
<style>
${SaveAsWebPage.BASE_CSS}
${stylesheet ? SaveAsWebPage.getCss(stylesheet, keepRule) : ""}
${css}
</style>
</head>
<body>
${copy.outerHTML}
</body>
</html>`;
    }

    // Put each image inside the page as a data: address. One that cannot be fetched keeps its web address.
    static async embedImages(copy) {
        const imagesByAddress = new Map();
        for (const img of copy.querySelectorAll("img[src]")) {
            img.removeAttribute("srcset");
            const address = img.getAttribute("src");
            if (!/^https?:/.test(address)) continue;
            imagesByAddress.set(address, [...(imagesByAddress.get(address) || []), img]);
        }
        const queue = [...imagesByAddress];
        const worker = async () => {
            while (queue.length) {
                const [address, images] = queue.shift();
                try {
                    const data = await SaveAsWebPage.fetchImage(address);
                    images.forEach((img) => img.setAttribute("src", data));
                } catch (error) {
                    console.warn(`SaveAsWebPage: could not include ${address}`, error);
                }
            }
        };
        await Promise.all(Array.from({ length: SaveAsWebPage.IMAGES_AT_ONCE }, worker));
    }

    static async fetchImage(address) {
        const isWikiTree = /(^|\.)wikitree\.com$/.test(new URL(address).hostname);
        const response = await fetch(address, {
            credentials: isWikiTree ? "include" : "same-origin", // some photos need the user's login
            signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!blob.type.startsWith("image/")) throw new Error(`Not an image: ${blob.type}`);
        return SaveAsWebPage.toDataUrl(await SaveAsWebPage.shrinkImage(blob));
    }

    static async shrinkImage(blob) {
        if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) return blob;
        const bitmap = await createImageBitmap(blob);
        const scale = SaveAsWebPage.MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height);
        if (scale >= 1) return blob;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const smaller = await new Promise((resolve) => canvas.toBlob(resolve, blob.type, 0.85));
        return smaller && smaller.size < blob.size ? smaller : blob;
    }

    static toDataUrl(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
        });
    }

    static getCss(stylesheet, keepRule = () => true) {
        const sheet = [...document.styleSheets].find((s) => s.href && new URL(s.href).pathname.endsWith(stylesheet));
        if (!sheet) {
            console.warn(`SaveAsWebPage: ${stylesheet} is not loaded, so the saved page will be unstyled.`);
            return "";
        }
        return [...sheet.cssRules]
            .filter(keepRule)
            .map((rule) => rule.cssText)
            .join("\n");
    }

    // The file is opened from somewhere else, so addresses must be complete. Links to a place on the same page (a table
    // of contents, footnotes) are left alone, unless that place is not in the copy, when they become plain text.
    // "#name=Smith-1&view=..." is a link to a Tree App.
    static fixAddresses(copy) {
        const places = new Set(
            [copy, ...copy.querySelectorAll("[id], a[name]")].flatMap((el) => [el.id, el.getAttribute("name")])
        );
        for (const [selector, attribute] of [
            ["a[href]", "href"],
            ["img[src]", "src"],
        ]) {
            for (const el of copy.querySelectorAll(selector)) {
                const address = el.getAttribute(attribute);
                if (address.startsWith("#") && !/[#&]name=/.test(address)) {
                    if (!places.has(address.slice(1))) el.removeAttribute(attribute);
                    continue;
                }
                try {
                    el.setAttribute(attribute, new URL(address, document.baseURI).href);
                } catch {
                    // Not a valid address: leave it as it is.
                }
            }
        }
    }
};
