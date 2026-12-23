// sticky-sort.js

import { detectBookRenames } from './lorebook-folders.js';

const { extensionSettings, saveSettingsDebounced } = SillyTavern.getContext();
const MODULE_NAME = 'world-info-plus';

/** @type {any} */
const settingsMap = extensionSettings;
const settings = settingsMap[MODULE_NAME] ||= {
    folders: {},
    folderState: {},
    masterOpen: true,
    profileLorebooks: {},
    chatLorebooks: {},
    bookSortOrders: {},
};

/** @type {string | undefined} */
let fallbackAtBookOpen;

/**
 * Gets the display name of the lorebook currently open in the editor.
 * @returns {string}
 */
function getCurrentBookName() {
    const worldSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('world_editor_select'));
    if (!worldSelect || !worldSelect.value) return '';
    const opt = worldSelect.options[worldSelect.selectedIndex];
    return opt ? String(opt.text || '') : '';
}

/**
 * Gets the currently selected sort option's value, or '' for the transient Search view.
 * @returns {string}
 */
function getCurrentSortValue() {
    // @ts-ignore
    const selected = $('#world_info_sort_order').find(':selected');
    if (!selected || !selected.length) return '';

    if (String(selected.data('rule') || '') === 'search') return '';

    return String(selected.val() || '');
}

/**
 * Silently points the native sort dropdown at a saved value.
 * @param {string} value
 * @returns {boolean} true if the value exists as a real option
 */
function setSortValueSilently(value) {
    const sortSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('world_info_sort_order'));
    if (!sortSelect || !value) return false;

    // Guards against stale saves if ST update removes or renumbers a sort option
    const hasOption = Array.from(sortSelect.options).some(/** @param {HTMLOptionElement} o */ o => String(o.value) === value);
    if (!hasOption) return false;

    if (sortSelect.value !== value) {
        sortSelect.value = value;
    }
    return true;
}

function updatePinButton() {
    const pinBtn = /** @type {HTMLElement | null} */ (document.getElementById('wip-sort-pin-btn'));
    if (!pinBtn) return;

    const bookName = getCurrentBookName();
    const isPinned = Boolean(bookName) && settings.bookSortOrders[bookName] !== undefined;

    pinBtn.style.color = isPinned ? 'var(--SmartThemeQuoteColor, #4caf50)' : '';
    pinBtn.style.opacity = !bookName ? '0.3' : (isPinned ? '1' : '0.5');

    pinBtn.title = !bookName
        ? 'Open a lorebook, then pin a sort order to it'
        : isPinned
            ? `Sort pinned to "${bookName}". Sort changes apply to this lorebook only. Click to unpin.`
            : `Pin the current sort order to "${bookName}". Unpinned lorebooks follow the global sort.`;
}

/**
 * Runs whenever a different book is opened. Pinned books get their saved sort;
 * unpinned books get the global fallback so pinned sorts never leak into them.
 */
function applyStickySort() {
    detectBookRenames();

    const bookName = getCurrentBookName();
    updatePinButton();

    if (!bookName) return;

    fallbackAtBookOpen = settings.globalSortFallback;

    const pinnedValue = settings.bookSortOrders ? settings.bookSortOrders[bookName] : undefined;

    if (pinnedValue !== undefined) {
        if (setSortValueSilently(String(pinnedValue))) return;
        delete settings.bookSortOrders[bookName];
        saveSettingsDebounced();
    }

    if (settings.globalSortFallback !== undefined) {
        if (!setSortValueSilently(String(settings.globalSortFallback))) {
            delete settings.globalSortFallback;
            saveSettingsDebounced();
        }
    }
}

export function initStickySort() {
    const sortSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('world_info_sort_order'));
    if (!sortSelect || !sortSelect.parentNode) return;

    // --- Pin button, injected immediately right of the sort dropdown ---
    if (!document.getElementById('wip-sort-pin-btn')) {
        const pinBtn = document.createElement('div');
        pinBtn.id = 'wip-sort-pin-btn';
        pinBtn.className = 'interactable';
        pinBtn.innerHTML = '<i class="fa-solid fa-thumbtack"></i>';

        pinBtn.style.display = 'inline-block';
        pinBtn.style.marginLeft = '6px';
        pinBtn.style.cursor = 'pointer';
        pinBtn.style.fontSize = '0.9em';

        pinBtn.addEventListener('click', () => {
            const bookName = getCurrentBookName();
            if (!bookName) {
                // @ts-ignore
                toastr.warning('Open a lorebook first, then pin its sort order.');
                return;
            }

            if (settings.bookSortOrders[bookName] !== undefined) {
                delete settings.bookSortOrders[bookName];
                saveSettingsDebounced();
                updatePinButton();
                // @ts-ignore
                toastr.info(`"${bookName}" now follows the global sort order.`, 'Sort Unpinned');
                return;
            }

            const currentSort = getCurrentSortValue();
            if (!currentSort) {
                // @ts-ignore
                toastr.warning('Search is a temporary view — pick a sort order to pin.');
                return;
            }

            settings.bookSortOrders[bookName] = currentSort;
            if (fallbackAtBookOpen !== undefined) {
                settings.globalSortFallback = fallbackAtBookOpen;
            }
            saveSettingsDebounced();
            updatePinButton();
            // @ts-ignore
            toastr.success(`Sort order pinned to "${bookName}".`, 'Sort Pinned');
        });

        sortSelect.parentNode.insertBefore(pinBtn, sortSelect.nextSibling);
    }

    // --- Captures manual sort changes: pinned books update their pin, everything else updates the global. Never fires on silent sets. ---
    // @ts-ignore
    $('#world_info_sort_order').on('change', function () {
        const sortValue = getCurrentSortValue();
        if (!sortValue) return;

        const bookName = getCurrentBookName();

        if (bookName && settings.bookSortOrders[bookName] !== undefined) {
            settings.bookSortOrders[bookName] = sortValue;
        } else {
            settings.globalSortFallback = sortValue;
        }
        saveSettingsDebounced();
        updatePinButton();
    });

    // --- Applies pinned/global sorts whenever a different book is opened ---
    // @ts-ignore
    $('#world_editor_select').on('change', applyStickySort);

    // --- Bootstraps the global fallback from existing native sort ---
    if (settings.globalSortFallback === undefined) {
        const nativeSort = getCurrentSortValue();
        if (nativeSort) {
            settings.globalSortFallback = nativeSort;
            saveSettingsDebounced();
        }
    }

    updatePinButton();
}
