let Decimate = 2;
let AudioBuffer = 4096;
let AudioVolume = 100; // Volume in percentage, range 0-400%, step 5%
let PlaylistMode = 0; // Playlist mode, values 0, 1, 2 (cyclic)
let ListBank = 0; // Bank selection, values 0-9


let systemColor0 = "#000000";
let systemColor1 = "#ffffff";
let systemColor2 = "#808080";
let systemFileFilterPattern = ".*\\.(wav|flac|mp3|ogg|mp4|m4a|aac|webm)";

function isUnDef(val, def)
{
    if (typeof val === "undefined") return def;
    return val;
}


/**
 * Retrieves global information from wasmOsci from IndexedDB
 * @returns {Promise<string|null>} - Text of global information or null if no save exists
 */
async function getGlobalOsciInfo() {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        const request = objectStore.get(GLOBAL_OSCI_INFO_KEY);
        
        request.onsuccess = function(event) {
            const result = event.target.result;
            if (result) {
                resolve(result.info);
            } else {
                resolve(null);
            }
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Saves global information from wasmOsci to IndexedDB
 * @param {string} info - Text of global information
 * @returns {Promise<void>}
 */
async function saveGlobalOsciInfo(info) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        
        const osciInfoItem = {
            id: GLOBAL_OSCI_INFO_KEY,
            info: info,
            updatedAt: new Date().toISOString()
        };
        
        const request = objectStore.put(osciInfoItem);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Saves System Panel settings to IndexedDB
 * @param {number} decimate - Decimate value
 * @param {number} audioBuffer - AudioBuffer value
 * @param {number} audioVolume - AudioVolume value (volume in %, range 0-200%)
 * @param {number} playlistMode - Playlist mode value (0, 1, 2)
 * @param {number} listBank - Bank selection value (0-9)
 * @returns {Promise<void>}
 */
async function saveSystemSettings() {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        
        const settingsItem = {
            id: SYSTEM_SETTINGS_KEY,
            decimate: Decimate,
            audioBuffer: AudioBuffer,
            audioVolume: AudioVolume,
            playlistMode: PlaylistMode,
            listBank: ListBank,
            color0: systemColor0,
            color1: systemColor1,
            filefilter: systemFileFilterPattern,
            updatedAt: new Date().toISOString()
        };
        
        const request = objectStore.put(settingsItem);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Retrieves saved System Panel settings from IndexedDB
 * Returns object with restored values or null
 * @returns {Promise<object|null>} - Object with (decimate, audioBuffer, audioVolume, playlistMode, listBank) or null
 */
async function restoreSystemSettings() {
    const systemSettings = await new Promise((resolve, reject) => {
        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        const request = objectStore.get(SYSTEM_SETTINGS_KEY);
        
        request.onsuccess = function(event) {
            const result = event.target.result;
            if (result) {
                resolve(structuredClone(result));
            } else {
                resolve(null);
            }
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });

    if (systemSettings) {
        Decimate = isUnDef(systemSettings.decimate, 2);
        AudioBuffer = isUnDef(systemSettings.audioBuffer, 4096);
        AudioVolume = isUnDef(systemSettings.audioVolume, 100);
        PlaylistMode = isUnDef(systemSettings.playlistMode, 0);
        ListBank = isUnDef(systemSettings.listBank, 0);
        systemColor0 = isUnDef(systemSettings.color0, "#000000");
        systemColor1 = isUnDef(systemSettings.color1, "#ffffff");
        systemFileFilterPattern = isUnDef(systemSettings.filefilter, ".*\\.(wav|flac|mp3|ogg|mp4|m4a|aac|webm)");
    }
}


async function systemColorSet()
{
    const color0r = parseInt(systemColor0.substring(1, 3), 16);
    const color0g = parseInt(systemColor0.substring(3, 5), 16);
    const color0b = parseInt(systemColor0.substring(5, 7), 16);

    const color1r = parseInt(systemColor1.substring(1, 3), 16);
    const color1g = parseInt(systemColor1.substring(3, 5), 16);
    const color1b = parseInt(systemColor1.substring(5, 7), 16);

    wasmOsci("C0", color0r * 65536 + color0g * 256 + color0b);
    const colorAve = parseInt(wasmOsci("C1", color1r * 65536 + color1g * 256 + color1b));
    wasmCtrlStop();
    const color2r = (colorAve >> 16) & 255;
    const color2g = (colorAve >> 8) & 255;
    const color2b = (colorAve) & 255;

    systemColor2 = "#" + color2r.toString(16).padStart(2, '0') + color2g.toString(16).padStart(2, '0') + color2b.toString(16).padStart(2, '0');

    document.querySelector('.top-section').style["background-color"] = systemColor0;

    document.querySelector('.status-section').style["background-color"] = systemColor0;
    document.getElementById('status-label').style["color"] = systemColor1;
    document.getElementById('status-indicator').style["background-color"] = systemColor2;

    document.querySelector('.bottom-section').style["background-color"] = systemColor0;

    document.querySelectorAll('.btn').forEach(element => { element.style["border-color"] = systemColor1; });
    document.querySelectorAll('.btn-nav').forEach(element => { element.style["background-color"] = systemColor0; });
    document.querySelectorAll('.btn-nav').forEach(element => { element.style["color"] = systemColor1; });
    document.querySelectorAll('.btn-action').forEach(element => { element.style["background-color"] = systemColor0; });
    document.querySelectorAll('.btn-action').forEach(element => { element.style["color"] = systemColor1; });
    document.querySelectorAll('.btn-switch').forEach(element => { element.style["background-color"] = systemColor2; });
    document.querySelectorAll('.btn-switch').forEach(element => { element.style["color"] = systemColor1; });
}

async function systemSetup() {
    return new Promise(resolve => {
        const dialog = document.createElement("dialog");
        let dialog_innerHTML = "<b>OsciView settings</b><br><br>";

        dialog_innerHTML += "Playlist mode<br>";
        dialog_innerHTML += "<select class=\"dialog-text\" id=\"playlistMode\">";
        dialog_innerHTML += "<option>Loop</option>";
        dialog_innerHTML += "<option>Forward</option>";
        dialog_innerHTML += "<option>Backward</option>";
        dialog_innerHTML += "<option>Stop</option>";
        dialog_innerHTML += "</select><br>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "Black color (R, G, B)<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor0R\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor0G\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor0B\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "</tr><tr>";
        dialog_innerHTML += "<td colspan=\"3\" style=\"padding:0;width:33.3%\"><input class=\"dialog-btn\" type=\"color\" id=\"osciColor0C\"></td>";
        dialog_innerHTML += "</tr></table>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "White color (R, G, B)<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor1R\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor1G\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><input class=\"dialog-text\" type=\"number\" id=\"osciColor1B\" min=\"0\" max=\"255\"></td>";
        dialog_innerHTML += "</tr><tr>";
        dialog_innerHTML += "<td colspan=\"3\" style=\"padding:0;width:33.3%\"><input class=\"dialog-btn\" type=\"color\" id=\"osciColor1C\"></td>";
        dialog_innerHTML += "</tr></table>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "Default file filter<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"text\" id=\"fileFilter\"><br>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseOK\">OK</button></td>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseCancel\">Cancel</button></td>";
        dialog_innerHTML += "</tr></table>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "<button class=\"dialog-btn\" id=\"dialogCloseReset\">Reset</button>";


        dialog.innerHTML = dialog_innerHTML;

        dialog.querySelector("#playlistMode").selectedIndex = PlaylistMode;

        dialog.querySelector("#osciColor0R").value = parseInt(systemColor0.substring(1, 3), 16);
        dialog.querySelector("#osciColor0G").value = parseInt(systemColor0.substring(3, 5), 16);
        dialog.querySelector("#osciColor0B").value = parseInt(systemColor0.substring(5, 7), 16);
        dialog.querySelector("#osciColor0C").value = systemColor0;

        dialog.querySelector("#osciColor1R").value = parseInt(systemColor1.substring(1, 3), 16);
        dialog.querySelector("#osciColor1G").value = parseInt(systemColor1.substring(3, 5), 16);
        dialog.querySelector("#osciColor1B").value = parseInt(systemColor1.substring(5, 7), 16);
        dialog.querySelector("#osciColor1C").value = systemColor1;

        dialog.querySelector("#fileFilter").value = systemFileFilterPattern;

        const colorFunc1 = (n) => {
            const cR = parseInt(dialog.querySelector("#osciColor" + n + "R").value);
            const cG = parseInt(dialog.querySelector("#osciColor" + n + "G").value);
            const cB = parseInt(dialog.querySelector("#osciColor" + n + "B").value);
            const cC = "#" + cR.toString(16).padStart(2, '0') + cG.toString(16).padStart(2, '0') + cB.toString(16).padStart(2, '0');
            dialog.querySelector("#osciColor" + n + "C").value = cC;
        }

        const colorFunc2 = (n) => {
            const cC = dialog.querySelector("#osciColor" + n + "C").value;
            dialog.querySelector("#osciColor" + n + "R").value = parseInt(cC.substring(1, 3), 16);
            dialog.querySelector("#osciColor" + n + "G").value = parseInt(cC.substring(3, 5), 16);
            dialog.querySelector("#osciColor" + n + "B").value = parseInt(cC.substring(5, 7), 16);
        }
        
        dialog.querySelector("#osciColor0R").onchange = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor0G").onchange = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor0B").onchange = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor1R").onchange = () => { colorFunc1("1"); }
        dialog.querySelector("#osciColor1G").onchange = () => { colorFunc1("1"); }
        dialog.querySelector("#osciColor1B").onchange = () => { colorFunc1("1"); }
        dialog.querySelector("#osciColor0R").oninput  = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor0G").oninput  = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor0B").oninput  = () => { colorFunc1("0"); }
        dialog.querySelector("#osciColor1R").oninput  = () => { colorFunc1("1"); }
        dialog.querySelector("#osciColor1G").oninput  = () => { colorFunc1("1"); }
        dialog.querySelector("#osciColor1B").oninput  = () => { colorFunc1("1"); }

        dialog.querySelector("#osciColor0C").onchange = () => { colorFunc2("0"); }
        dialog.querySelector("#osciColor0C").oninput  = () => { colorFunc2("0"); }
        dialog.querySelector("#osciColor1C").onchange = () => { colorFunc2("1"); }
        dialog.querySelector("#osciColor1C").oninput  = () => { colorFunc2("1"); }


        dialog.querySelector("#dialogCloseOK").onclick = async () => {
            PlaylistMode = dialog.querySelector("#playlistMode").selectedIndex;
            const color0tt = [0, 0, 0];
            const color1tt = [0, 0, 0];
            color0tt[0] = parseInt(dialog.querySelector("#osciColor0R").value);
            color0tt[1] = parseInt(dialog.querySelector("#osciColor0G").value);
            color0tt[2] = parseInt(dialog.querySelector("#osciColor0B").value);
            color1tt[0] = parseInt(dialog.querySelector("#osciColor1R").value);
            color1tt[1] = parseInt(dialog.querySelector("#osciColor1G").value);
            color1tt[2] = parseInt(dialog.querySelector("#osciColor1B").value);
            systemColor0 = "#" + color0tt[0].toString(16).padStart(2, '0') + color0tt[1].toString(16).padStart(2, '0') + color0tt[2].toString(16).padStart(2, '0');
            systemColor1 = "#" + color1tt[0].toString(16).padStart(2, '0') + color1tt[1].toString(16).padStart(2, '0') + color1tt[2].toString(16).padStart(2, '0');
            systemColorSet();
            systemFileFilterPattern = dialog.querySelector("#fileFilter").value;
            await saveSystemSettings();
            dialog.close();
        }


        dialog.querySelector("#dialogCloseCancel").onclick = () => {
            dialog.close();
        }

        dialog.querySelector("#dialogCloseReset").onclick = () => {
            if (confirm(MSG_CONFIRM_RESET_DATABASE)) {
                dialog.close();
                const loadingOverlay = document.getElementById('loading-overlay');
                if (loadingOverlay)
                {
                    loadingOverlay.style.opacity = '0';
                    loadingOverlay.style.visibility = 'visible';
                    loadingOverlay.style.opacity = '1';
                    loadingOverlay.style.transition = 'opacity 0.3s ease-out';
                }
                resetPlaylistDatabase().then(() => {
                    location.reload();
                    //const loadingOverlayText = document.getElementById('loading-text');
                    //if (loadingOverlayText) {
                    //    loadingOverlayText.textContent = "REFRESH PAGE";
                    //}
                }).catch(error => {
                });
            }
        }

        dialog.onclose = () => {
            dialog.remove();
            resolve(null);
        };

        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

async function vectrexSetup() {
    return new Promise(resolve => {

        const dialog = document.createElement("dialog");
        let dialog_innerHTML = "<b>Vectrex settings</b><br><br>";

        dialog_innerHTML += "Not implemented yet<br>";

        dialog_innerHTML += "<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseOK\">OK</button></td>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseCancel\">Cancel</button></td>";
        dialog_innerHTML += "</tr></table>";

        dialog.innerHTML = dialog_innerHTML;

        dialog.querySelector("#dialogCloseOK").onclick = async () => {
            dialog.close();
        }

        dialog.querySelector("#dialogCloseCancel").onclick = () => {
            dialog.close();
        }

        dialog.onclose = () => {

            dialog.remove();
            resolve(null);
        };

        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

