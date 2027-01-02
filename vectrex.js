let vectrexSpeedFactor = 8;
let vectrexFileFilter = ".*\\.(vec)";
let vectrexFileBios = "fast.bin";
//let vectrexFileBios = "skip.bin";









const gameControlSeparator = "_";
const gameControlPressedKey = new Set();
const gameControlPressedPad = new Set();

const actionKeysObj = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const actionKeys = [[], [], [], [], [], [], [], [], [], [], [], [], [], [], [], []];
const actionKeysState = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const actionKeysName = ["Up", "Down", "Left", "Right", "Btn1", "Btn2", "Btn3", "Btn4", "Up", "Down", "Left", "Right", "Btn1", "Btn2", "Btn3", "Btn4"];


let vectrexPlayback = false;


addEventListener('keydown', e => { if (vectrexPlayback) { gameControlPressedKey.add("key:" + e.code); e.preventDefault(); } });
addEventListener('keyup',   e => { if (vectrexPlayback) { gameControlPressedKey.delete("key:" + e.code); e.preventDefault(); } });
addEventListener('blur',    () => { gameControlPressedKey.clear(); }); 


function gameControlSetup(n)
{
    for (let i = 0; i < actionKeys.length; i++)
    {
        if (i != n)
        {
            if ((actionKeysState[i] == 2) || (actionKeysState[i] == 3)) actionKeysState[i] = 0;
        }
    }

    if (actionKeysState[n] == 0) {
        actionKeys[n] = [];
        actionKeysState[n] = 2;
    } else if (actionKeysState[n] == 3) {
        actionKeysState[n] = 0;
    }
}






let gameControlSetupLoopWork = false;

function gameControlRead() {

    if (navigator.getGamepads)
    {
    
        gameControlPressedPad.clear();
    
        const pads = [...navigator.getGamepads()].filter(Boolean);
        for (let i = 0; i < pads.length; i++)
        {
            const pad = pads[i];
            for (let ii = 0; ii < pad.axes.length; ii++)
            {
                if (pad.axes[ii] >= 0.5) {
                    gameControlPressedPad.add(   "pad" + pad.index + ":axis" + ii + "posi");
                }
                if (pad.axes[ii] <= -0.5) {
                    gameControlPressedPad.add(   "pad" + pad.index + ":axis" + ii + "nega");
                }
            }
            for (let ii = 0; ii < pad.buttons.length; ii++)
            {
                if (pad.buttons[ii].value >= 0.5) {
                    gameControlPressedPad.add(   "pad" + pad.index + ":button" + ii);
                }
            }
        }
    }

 
    for (let i = 0; i < actionKeys.length; i++)
    {
        switch (actionKeysState[i])
        {
            case 0:
                {
                    let t = 0;
                    const keyList = actionKeys[i];
                    for (let ii = 0; ii < keyList.length; ii++)
                    {
                        if (gameControlPressedKey.has(keyList[ii]) || gameControlPressedPad.has(keyList[ii])) t++;
                    }
                    if (t > 0) actionKeysState[i] = 1;
                }
                break;
            case 1:
                {
                    let t = 0;
                    const keyList = actionKeys[i];
                    for (let ii = 0; ii < keyList.length; ii++)
                    {
                        if (gameControlPressedKey.has(keyList[ii]) || gameControlPressedPad.has(keyList[ii])) t++;
                    }
                    if (t == 0) actionKeysState[i] = 0;
                }
                break;
            case 2:
                if ((gameControlPressedKey.size == 0) && (gameControlPressedPad.size == 0)) actionKeysState[i] = 3;
                break;
            case 3:
                if ((gameControlPressedKey.size == 1) && (gameControlPressedPad.size == 0)) {
                    actionKeysState[i] = 2;
                    const t = gameControlPressedKey.values().next().value;
                    if (actionKeys[i].indexOf(t) < 0)
                    {
                        actionKeys[i].push(t);
                    }
                }
                if ((gameControlPressedKey.size == 0) && (gameControlPressedPad.size == 1)) {
                    actionKeysState[i] = 2;
                    const t = gameControlPressedPad.values().next().value;
                    if (actionKeys[i].indexOf(t) < 0)
                    {
                        actionKeys[i].push(t);
                    }
                }
                break;
        }
    }

}

function gameControlLoop() {
    gameControlRead();
    if (gameControlSetupLoopWork)
    {
        for (let i = 0; i < actionKeys.length; i++)
        {
            vectrexSetupButtonText(i);
        }
        setTimeout(gameControlLoop, 100);
    }
}

function gameControlSetupStart()
{
    gameControlSetupLoopWork = true;
    gameControlLoop();
    vectrexPlayback = true;
}

function gameControlSetupStop()
{
    vectrexPlayback = false;
    gameControlSetupLoopWork = false;
    for (let i = 0; i < actionKeys.length; i++)
    {
        actionKeysState[i] = 0;
    }
}







function vectrexSetupButtonText(n)
{

    const button = actionKeysObj[n];

    switch (actionKeysState[n])
    {
        case 0: button.style.fontWeight = "normal"; button.style.textDecoration = "none";      break;
        case 1: button.style.fontWeight = "bold";   button.style.textDecoration = "none";      break;
        case 2: button.style.fontWeight = "bold";   button.style.textDecoration = "underline"; break;
        case 3: button.style.fontWeight = "normal"; button.style.textDecoration = "underline"; break;
    }


    let info = actionKeysName[n] + ": " + "[" + actionKeys[n].join(gameControlSeparator) + "]";
    if (button.textContent !== info) button.textContent = info;
}

function vectrexSetupButtonClick(n)
{
    gameControlSetup(n);
    for (let i = 0; i < 16; i++)
    {
        vectrexSetupButtonText(i);
    }
}

async function vectrexSetup() {
    return new Promise(resolve => {

        const dialog = document.createElement("dialog");
        let dialog_innerHTML = "<b>Vectrex settings</b><br><br>";

        let btns = ["up", "down", "left", "right", "btn1", "btn2", "btn3", "btn4"];

        dialog_innerHTML += "Game speed factor<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"number\" id=\"dialogFactor\"><br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\">";
        dialog_innerHTML += "<tr>";
        dialog_innerHTML += "<td style=\"padding:0;width:25.0%\"><button class=\"dialog-btn\" id=\"factor1\">1</button></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:25.0%\"><button class=\"dialog-btn\" id=\"factor2\">2</button></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:25.0%\"><button class=\"dialog-btn\" id=\"factor4\">4</button></td>";
        dialog_innerHTML += "<td style=\"padding:0;width:25.0%\"><button class=\"dialog-btn\" id=\"factor8\">8</button></td>";
        dialog_innerHTML += "</tr>";
        dialog_innerHTML += "</table>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "Gamepad 1<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\">";
        for (let i = 0; i < 8; i++)
        {
            dialog_innerHTML += "<tr>";
            dialog_innerHTML += "<td width=\"100%\"><button class=\"dialog-btn\" id=\"dialogPad" + i + "\">X</button></td>";
            dialog_innerHTML += "</tr>";
        }
        dialog_innerHTML += "</table><br>";

        dialog_innerHTML += "Gamepad 2<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\">";
        for (let i = 8; i < 16; i++)
        {
            dialog_innerHTML += "<tr>";
            dialog_innerHTML += "<td width=\"100%\"><button class=\"dialog-btn\" id=\"dialogPad" + i + "\">X</button></td>";
            dialog_innerHTML += "</tr>";
        }
        dialog_innerHTML += "</table><br>";

        dialog_innerHTML += "Vectrex BIOS file<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"text\" id=\"fileBios\"><br>";
        dialog_innerHTML += "<br>";
        
        dialog_innerHTML += "Vectrex file filter<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"text\" id=\"fileFilter\"><br>";
        dialog_innerHTML += "<br>";

        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseOK\">OK</button></td>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseCancel\">Cancel</button></td>";
        dialog_innerHTML += "</tr></table>";

        dialog.innerHTML = dialog_innerHTML;

        for (let i = 0; i < 16; i++)
        {
            actionKeysObj[i] = dialog.querySelector("#dialogPad" + i);
            vectrexSetupButtonText(i);
            dialog.querySelector("#dialogPad" + i).onclick = () => vectrexSetupButtonClick(i);
        }


        dialog.querySelector("#factor1").onclick = () => { dialog.querySelector("#dialogFactor").value = "1"; }
        dialog.querySelector("#factor2").onclick = () => { dialog.querySelector("#dialogFactor").value = "2"; }
        dialog.querySelector("#factor4").onclick = () => { dialog.querySelector("#dialogFactor").value = "4"; }
        dialog.querySelector("#factor8").onclick = () => { dialog.querySelector("#dialogFactor").value = "8"; }


        dialog.querySelector("#dialogFactor").value = vectrexSpeedFactor;


        dialog.querySelector("#fileBios").value = vectrexFileBios;
        dialog.querySelector("#fileFilter").value = vectrexFileFilter;


        dialog.querySelector("#dialogFactor").onfocus = () => {
            gameControlSetupStop();
        };
        dialog.querySelector("#fileBios").onfocus = () => {
            gameControlSetupStop();
        };
        dialog.querySelector("#fileFilter").onfocus = () => {
            gameControlSetupStop();
        };

        dialog.querySelector("#dialogFactor").onblur = () => {
            gameControlSetupStart();
        };
        dialog.querySelector("#fileBios").onblur = () => {
            gameControlSetupStart();
        };
        dialog.querySelector("#fileFilter").onblur = () => {
            gameControlSetupStart();
        };


        dialog.querySelector("#dialogCloseOK").onclick = async () => {
        
            let vectrexFileBios0 = vectrexFileBios;
            vectrexFileBios = dialog.querySelector("#fileBios").value;
            if ((await vectrexGetBios()) == null)
            {
                alert("The " + vectrexFileBios + " file not exists or has not a data");
                vectrexFileBios = vectrexFileBios0;
                return;
            }
        
            vectrexFileBios = dialog.querySelector("#fileBios").value;
            vectrexSpeedFactor = parseInt(dialog.querySelector("#dialogFactor").value);
            vectrexFileFilter = dialog.querySelector("#fileFilter").value;
            dialog.close();
        }

        dialog.querySelector("#dialogCloseCancel").onclick = () => {
            dialog.close();
        }

        dialog.onclose = () => {

            dialog.remove();
            gameControlSetupStop();
            resolve(null);
        };

        document.body.appendChild(dialog);
        gameControlSetupStart();
        dialog.showModal();
    });
}


actionKeys[0] = ["key:KeyW"];
actionKeys[1] = ["key:KeyS"];
actionKeys[2] = ["key:KeyA"];
actionKeys[3] = ["key:KeyD"];
actionKeys[4] = ["key:KeyH"];
actionKeys[5] = ["key:KeyJ"];
actionKeys[6] = ["key:KeyK"];
actionKeys[7] = ["key:KeyL"];


function vectrexIsGame(name)
{
    try
    {
        const isVec = (new RegExp(vectrexFileFilter)).test(name);
        if (isVec)
        {
            return true;
        }
    }
    catch
    {
    }
    return false;
}

async function vectrexGetBios()
{
    const wholeList = await loadPlaylistForBank(-1);
    let biosHash = "";
    for (let i = 0; i < wholeList.length; i++)
    {
        if (wholeList[i].name.toLowerCase() === vectrexFileBios.toLowerCase())
        {
            biosHash = wholeList[i].hash;
        }
    }
    if (biosHash == "") return null;
    let biosData = await getFileBlobByHash(biosHash);
    if (biosData == null) return null;
    let arraybuf = await blobToArrayBuffer(biosData);
    return arraybuf;
}

async function vectrexPlaybackStart(item)
{
    vectrexPlayback = false;
    try
    {
        const isVec = (new RegExp(vectrexFileFilter)).test(item.name);
        if (isVec)
        {
            const blob = await getFileBlobByHash(item.hash);
            
            let arraybuf = await blobToArrayBuffer(blob);

            let temp = wasmModule._malloc(arraybuf.byteLength);
            wasmModule.HEAPU8.set(new Uint8Array(arraybuf), temp);
            wasmModule._gameMemo(temp, arraybuf.byteLength);
            wasmModule._free(temp);


            arraybuf = await vectrexGetBios();
            temp = wasmModule._malloc(arraybuf.byteLength);
            wasmModule.HEAPU8.set(new Uint8Array(arraybuf), temp);
            wasmModule._gameMemo(temp, 0 - arraybuf.byteLength);
            wasmModule._free(temp);

            wasmOsci("?VP", vectrexSpeedFactor);
            wasmOsci("?VS", item.speedFactor);
        
            vectrexPlayback = true;
        }
    }
    catch
    {
        vectrexPlayback = false;
    }
}

function vectrexPlaybackStop()
{
    if (vectrexPlayback)
    {
        vectrexPlayback = false;
    }
}

