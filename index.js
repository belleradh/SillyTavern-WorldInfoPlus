// index.js

import { hijackNativeChatLoreButton, syncChatLorebooks, renderChatLoreField, scheduleHideChatLoreFromGlobalUI, cleanupBlankGlobalWorldInfoSelection, 
forceApplyChatLoreButtonStateSoon, syncNativeChatLoreMetadata, normalizeWorldInfoValueList } from './chat-lore.js';

import { injectUIDTools, setupInlineUIDObserver } from './uid-editor.js';

import { debouncedRenderFolders, syncFolderHighlighting, renderFolders, injectMoveToFolderButton } from './lorebook-folders.js';

import { initStickySort } from './sticky-sort.js';


const { extensionSettings, saveSettingsDebounced, eventSource, event_types } = SillyTavern.getContext();
const MODULE_NAME = 'world-info-plus';

/** @type {any} */
const settingsMap = extensionSettings;
const settings = settingsMap[MODULE_NAME];

// Ensure the mapping object exists for users upgrading from older script versions
if (!settings.profileLorebooks) settings.profileLorebooks = {};
if (settings.showUIDs === undefined) settings.showUIDs = true;
if (!settings.chatLorebooks) settings.chatLorebooks = {};
if (!settings.bookSortOrders) settings.bookSortOrders = {};

// ==========================================
// EVENT LISTENERS & INITIALIZATION
// ==========================================

eventSource.on(event_types.APP_READY, () => {
    renderFolders();

    const createFolderBtn = document.createElement("button");
    createFolderBtn.id = "create-world-folder-btn";
    createFolderBtn.className = "menu_button fa-solid fa-folder-plus";
    createFolderBtn.title = "Create new World Info Folder";

    createFolderBtn.addEventListener("click", async () => {
        const { Popup } = SillyTavern.getContext();

        /** @type {string | null} */
        let newFolder = null;

        if (Popup) {
            // @ts-ignore
            newFolder = await Popup.show.input('Create Folder', 'Enter name for new folder:', '', { okButton: 'Create', cancelButton: 'Cancel' });
        } else {
            newFolder = prompt("Enter name for new folder:");
        }

        if (newFolder === null || newFolder.trim() === '') return;
        newFolder = newFolder.trim();

        // Validates nested paths: "Parent/Child" requires "Parent" to exist
        if (newFolder.includes('/')) {
            const parentPath = newFolder.split('/').slice(0, -1).join('/');
            if (!settings.folders[parentPath]) {
                // @ts-ignore
                toastr.warning(`Parent folder "${parentPath}" doesn't exist yet! Create it first, or create "${newFolder.split('/').pop()}" and drag it in.`);
                return;
            }
        }

        if (!settings.folders[newFolder]) {
            settings.folders[newFolder] = [];
            saveSettingsDebounced();
            renderFolders();
        } else {
            // @ts-ignore
            toastr.warning("Folder already exists!");
        }
    });

    const worldSelect = document.getElementById('world_editor_select');
    const targetHeader = document.getElementById('world_info_panel') || (worldSelect ? worldSelect.parentNode : null);

    const collapseFoldersBtn = document.createElement("button");
    collapseFoldersBtn.id = "collapse-world-folder-btn";
    collapseFoldersBtn.className = "menu_button fa-solid fa-compress";
    collapseFoldersBtn.title = "Collapse all World Info Folders";

    collapseFoldersBtn.addEventListener("click", () => {
        // Collapse all details elements and update memory
        document.querySelectorAll('.world-info-folder').forEach(folder => {
            /** @type {HTMLDetailsElement} */ (folder).open = false;
        });
        for (const folderName in settings.folderState) {
            settings.folderState[folderName] = false;
        }
        saveSettingsDebounced();
    });

    if (targetHeader && !document.getElementById('create-world-folder-btn')) {
        // Inject both buttons side-by-side
        targetHeader.prepend(collapseFoldersBtn);
        targetHeader.prepend(createFolderBtn);
    }

    // --- DROPDOWN MUTATION OBSERVER (Prevents Rename Desync) ---
    // Watches the native dropdown for changes so UI instantly redraws without needing F5
    const dropdownObserver = new MutationObserver(() => {
        debouncedRenderFolders();
    });

    if (worldSelect) {
        dropdownObserver.observe(worldSelect, { childList: true });
        // Ensures highlighting updates even if a user uses the native "Pick to Edit" menu
        $('#world_editor_select').on('change', syncFolderHighlighting);
    }

    injectUIDTools();
    injectMoveToFolderButton();
    setupInlineUIDObserver();
    initStickySort();

    renderChatLoreField();
    cleanupBlankGlobalWorldInfoSelection();
    syncNativeChatLoreMetadata();
    hijackNativeChatLoreButton();
    forceApplyChatLoreButtonStateSoon();

    // Watches the Global Select2 dropdown and dynamically hides Chat Lorebooks from it
    const globalSelector = document.getElementById('WIMultiSelector');
    if (globalSelector) {
        const badgeObserver = new MutationObserver(() => scheduleHideChatLoreFromGlobalUI());
        badgeObserver.observe(globalSelector, { childList: true, subtree: true });
    }

});

// Watches the Character Management menu to safely hijack the native button
const charMenuObserver = new MutationObserver(() => {
    hijackNativeChatLoreButton();
});

// The right menu panel natively holds the character management UI
const rightMenu = document.getElementById('rm_char_block') || document.getElementById('character_popup') || document.body;
charMenuObserver.observe(rightMenu, {
    childList: true,
    subtree: true,
});

// Intercepts SillyTavern's native event to automatically swap lorebooks when a chat is opened
eventSource.on(event_types.CHAT_CHANGED, syncChatLorebooks);

eventSource.on(event_types.WORLDINFO_UPDATED, () => renderFolders());
eventSource.on(event_types.WORLDINFO_SETTINGS_UPDATED, () => renderFolders());
