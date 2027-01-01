/*
 * 3D Family Network: suggests WikiTree categories while one is typed, as in the Categories app.
 */

const CATEGORY_SEARCH = "https://www.wikitree.com/index.php";
const MIN_LETTERS = 2;
const TYPING_PAUSE = 400; // milliseconds without typing before asking WikiTree

/** The names of the categories that contain this text, with spaces instead of WikiTree's underscores. */
async function findCategories(text, appId, signal) {
    const query = new URLSearchParams([
        ["action", "ajax"],
        ["rs", "Title::ajaxCategorySearch"],
        ["rsargs[]", text],
        ["rsargs[]", "0"],
        ["appId", appId],
    ]);
    const response = await fetch(`${CATEGORY_SEARCH}?${query}`, { signal });
    if (!response.ok) throw new Error(`WikiTree answered with error ${response.status}.`);
    const names = await response.json();
    return Array.isArray(names) ? names.map((name) => String(name).replaceAll("_", " ")) : [];
}

/**
 * Shows suggestions in a list under a box.
 * @param {HTMLInputElement} input
 * @param {HTMLElement} list an empty, hidden <ul>
 * @param {string} appId
 * @param {() => void} onChoose called when a suggestion has been put in the box
 */
export function suggestCategories(input, list, appId, onChoose) {
    let timer = null;
    let asking = null;
    let active = -1;

    const stop = () => {
        clearTimeout(timer);
        asking?.abort();
        asking = null;
        list.hidden = true;
        active = -1;
        input.setAttribute("aria-expanded", "false");
        input.removeAttribute("aria-activedescendant");
    };
    const choose = (name) => {
        input.value = name;
        stop();
        onChoose();
    };
    const activate = (index) => {
        const items = [...list.children];
        active = (index + items.length) % items.length;
        items.forEach((item, i) => item.setAttribute("aria-selected", String(i === active)));
        items[active].scrollIntoView({ block: "nearest" });
        input.setAttribute("aria-activedescendant", items[active].id);
    };
    const show = (names) => {
        list.replaceChildren(
            ...names.map((name, i) => {
                const item = document.createElement("li");
                item.id = `fn3d-category-${i}`;
                item.role = "option";
                item.textContent = name;
                return item;
            })
        );
        list.scrollTop = 0;
        list.hidden = !names.length;
        input.setAttribute("aria-expanded", String(names.length > 0));
    };

    input.addEventListener("input", () => {
        stop();
        const text = input.value.trim();
        if (text.length < MIN_LETTERS) return;
        timer = setTimeout(async () => {
            const request = (asking = new AbortController());
            try {
                const names = await findCategories(text, appId, request.signal);
                if (asking === request) show(names);
            } catch (error) {
                // The name can still be typed in full without suggestions.
                if (!request.signal.aborted) console.error("No category suggestions:", error);
            }
        }, TYPING_PAUSE);
    });
    input.addEventListener("keydown", (event) => {
        if (list.hidden) {
            // Go, by pressing Enter: suggestions still on their way aren't wanted any more.
            if (event.key === "Enter") stop();
            return;
        }
        if (event.key === "ArrowDown") activate(active + 1);
        else if (event.key === "ArrowUp") activate(active < 0 ? -1 : active - 1);
        else if (event.key === "Enter" && active >= 0) choose(list.children[active].textContent);
        else if (event.key === "Enter" || event.key === "Escape") return stop();
        else return;
        event.preventDefault();
    });
    // Keeps the box focused, so that the list isn't closed before the click arrives, nor while it's being scrolled.
    list.addEventListener("mousedown", (event) => event.preventDefault());
    list.addEventListener("click", (event) => {
        if (event.target.matches("li")) choose(event.target.textContent);
    });
    input.addEventListener("blur", stop);
}
