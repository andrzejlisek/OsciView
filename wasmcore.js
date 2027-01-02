const debugTimeData = {};

function debugTime(n, t)
{
    const arr = debugTimeData[n] || (debugTimeData[n] = []);
    arr.push(t);
    if (arr.length > 10)
        arr.shift();               // zostaje tylko 10 ostatnich pomiarów
    return "[" + Math.min(...arr).toFixed(2) + "," + t.toFixed(2) + "," + Math.max(...arr).toFixed(2) + "]";
}









let wasmAppBlocked = true;
let wasmAppBlockedStatus = " ";

function wasmActionBlock(block)
{
    wasmAppBlocked = block;
    if (!block)
    {
        wasmAppBlockedStatus = "";
    }
}

function wasmActionAllowed(idPanel, idName)
{
    if ((idPanel == "System") && (idName == "Full")) return true;
    if ((idPanel == "System") && (idName == "Deci+")) return true;
    if ((idPanel == "System") && (idName == "Deci-")) return true;
    if ((idPanel == "System") && (idName == "Vol+")) return true;
    if ((idPanel == "System") && (idName == "Vol-")) return true;
    if ((idPanel == "System") && (idName == "PLM")) return true;
    
    if (wasmAppBlocked)
    {
        return false;
    }
    else
    {
        return true;
    }
}

let wasmCtrlPlayState = 0;

function wasmCtrlPlay(samplerate, reverse)
{
    if (reverse)
    {
        wasmCtrlPlayState = 2;
        if (vectrexPlayback)
        {
            wasmModule._audioControlPlay(3);
        }
        else
        {
            wasmModule._audioControlPlay(1);
        }
    }
    else
    {
        wasmCtrlPlayState = 1;
        if (vectrexPlayback)
        {
            wasmModule._audioControlPlay(2);
        }
        else
        {
            wasmModule._audioControlPlay(0);
        }
    }
}

function wasmCtrlStop()
{
    wasmCtrlPlayState = 0;
    wasmModule._audioControlStop();

    wasmModule._repaint(wasmScreenPtr);
    
    if (wasmCompatible)
    {
        if ((wasmScreenImageData == null) || (wasmScreenImageData.data.length == 0) || (wasmScreenImageData.data.buffer.byteLength == 0))
        {
            wasmScreenImageData = new ImageData(new Uint8ClampedArray(wasmModule.HEAPU8.buffer, wasmScreenPtr, wasmScreenLen), wasmTickWidth, wasmTickHeight);
        }
    }
    
    wasmPresent();
}

function wasmCtrlSeekBar(oldPos, newPos)
{
    wasmModule._audioControlSeek(0, newPos);
}


function wasmCtrlSeekBtn(seekType)
{
    wasmModule._audioControlSeek(seekType, 0);
}

function wasmSystem(sysDecimate, sysAudioBuffer, sysVolume, sysPlaylistMode, sysBank)
{
    wasmModule._setSystem(sysDecimate, sysAudioBuffer, sysVolume, sysPlaylistMode, sysBank);
}

function wasmOsci(op, n)
{
    const len = wasmModule.lengthBytesUTF8(op) + 1;
    const ptr = wasmModule._malloc(len);
    wasmModule.stringToUTF8(op, ptr, len);
    try
    {
        const txt = wasmModule.UTF8ToString(wasmModule._osci(ptr, n));
        return txt;
    }
    finally
    {
        wasmModule._free(ptr);
    }
}


let wasmModule = null;



function wasmInitLoadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Nie udało się załadować ' + src));
    document.head.appendChild(s);
  });
}

async function wasmInit(callback) {

  if (wasmModule) {
    if (callback) callback();
      resolve();
    return;
  }

  wasmInitLoadScript('wasmengine.js')
    .then(() => createWasmModule({
      print:    (t) => console.log('[C++]', t),
      printErr: (t) => console.warn('[C++ err]', t),
      onAbort: (what) => console.error('WebAssembly abort:', what)
    }))
    .then((instance) => {
      wasmModule = instance;
      if (callback) callback();
    })
    .catch((err) => {
    });
}


const wasmCalcHashTables = (() => {
    const t1 = new Uint32Array(256); // IEEE 802.3 (odbity 0x04C11DB7)
    const t2 = new Uint32Array(256); // Castagnoli (odbity 0x1EDC6F41)
    for (let n = 0; n < 256; n++) {
        let c1 = n;
        let c2 = n;
        for (let k = 0; k < 8; k++) {
            c1 = (c1 & 1) ? (0xEDB88320 ^ (c1 >>> 1)) : (c1 >>> 1); // 0x1_04C11DB7
            c2 = (c2 & 1) ? (0x82F63B78 ^ (c2 >>> 1)) : (c2 >>> 1); // 0x1_1EDC6F41
        }
        t1[n] = c1 >>> 0;
        t2[n] = c2 >>> 0;
    }
    return [t1, t2];
})();

function wasmCalcHash(itemFileData)
{
    if (itemFileData)
    {
        const bytes = itemFileData instanceof ArrayBuffer ? new Uint8Array(itemFileData) : new Uint8Array(itemFileData.buffer, itemFileData.byteOffset, itemFileData.byteLength);

        const [table1, table2] = wasmCalcHashTables;
        let crc1 = 0xFFFFFFFF;
        let crc2 = 0xFFFFFFFF;
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            crc1 = table1[(crc1 ^ b) & 0xFF] ^ (crc1 >>> 8);
            crc2 = table2[(crc2 ^ b) & 0xFF] ^ (crc2 >>> 8);
        }
        return bytes.length + "_" + ((crc1 ^ 0xFFFFFFFF) >>> 0) + "_" + ((crc2 ^ 0xFFFFFFFF) >>> 0);
    }
    else
    {
        return "0_0_0";
    }
}

async function wasmCalcHashBlob(blob, chunkBytes = 4 * 1024 * 1024)
{
    if (!blob) return "0_0_0";

    const [table1, table2] = wasmCalcHashTables;
    let crc1 = 0xFFFFFFFF;
    let crc2 = 0xFFFFFFFF;

    for (let off = 0; off < blob.size; off += chunkBytes) {
        const bytes = new Uint8Array(await blobToArrayBuffer(blob.slice(off, off + chunkBytes)));
        for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            crc1 = table1[(crc1 ^ b) & 0xFF] ^ (crc1 >>> 8);
            crc2 = table2[(crc2 ^ b) & 0xFF] ^ (crc2 >>> 8);
        }
    }
    return blob.size + "_" + ((crc1 ^ 0xFFFFFFFF) >>> 0) + "_" + ((crc2 ^ 0xFFFFFFFF) >>> 0);
}

function wasmCalcHashSamples(itemFileHash, itemSamplerate, itemSpeedFactor, itemResampleAlg, itemResampleBuf)
{
    return itemFileHash + "_" + itemSamplerate + "_" + itemSpeedFactor + "_" + itemResampleAlg + "_" + itemResampleBuf;
}


function wasmSetStatusPanel(panelId)
{
    const panelIdL = wasmModule.lengthBytesUTF8(panelId) + 1;
    const panelIdP = wasmModule._malloc(panelIdL);
    wasmModule.stringToUTF8(panelId, panelIdP, panelIdL);
    wasmModule._setPanel(panelIdP);
    wasmModule._free(panelIdP);
}


let wasmCurrentAudL = null;
let wasmCurrentAudR = null;
let wasmCurrentAudLen = 0;

async function wasmSetStatusPlaylistAdd(itemIndex, itemCount, itemName)
{
    wasmAppBlockedStatus = "Adding: " + itemIndex + "/" + itemCount + ". " + itemName;
}

async function wasmSetStatusPlaylist(itemIndex, itemCount, itemName, itemSamplerate, itemSpeedFactor, itemResampleAlg, itemResampleBuf, itemAttrib, itemFileLength, itemFileHash, itemFileAudioRead, itemFileAudioL, itemFileAudioR, itemSampleratePlayback)
{
    if (!itemFileHash) itemFileHash = "" + itemFileHash + "";
    if (!itemName) itemName = "" + itemName + "";
    const workHash = wasmCalcHashSamples(itemFileHash, itemSamplerate, itemSpeedFactor, itemResampleAlg, itemResampleBuf);

    if (itemFileAudioRead)
    {
        wasmCurrentAudL = itemFileAudioL;
        wasmCurrentAudR = itemFileAudioR;
        wasmCurrentAudLen = ((itemFileAudioL) && (itemFileAudioR)) ? Math.min(itemFileAudioL.length, itemFileAudioR.length) : 0;
    }
    else
    {
        wasmCurrentAudL = null;
        wasmCurrentAudR = null;
        wasmCurrentAudLen = itemFileLength;
    }

    const itemNameL = wasmModule.lengthBytesUTF8(itemName) + 1;
    const itemNameP = wasmModule._malloc(itemNameL);
    const workHashL = wasmModule.lengthBytesUTF8(workHash) + 1;
    const workHashP = wasmModule._malloc(workHashL);
    const isLiveAudio = (workHash[2] === '_') || (workHash[2] === '?') || (vectrexIsGame(itemName));
    wasmModule.stringToUTF8(workHash, workHashP, workHashL);
    wasmModule.stringToUTF8(itemName, itemNameP, itemNameL);
    wasmAudioChunkSize = wasmModule._setPlaylist(ListBank, itemIndex, itemCount, itemNameP, itemSamplerate, itemSpeedFactor, itemAttrib, workHashP, wasmCurrentAudLen, itemSampleratePlayback, isLiveAudio);
    wasmModule._free(workHashP);
    wasmModule._free(itemNameP);
}

function wasmGetStatus()
{
    if (wasmAppBlocked && (wasmAppBlockedStatus.length > 0))
    {
        return "9999," + wasmAppBlockedStatus;
    }
    if (wasmModule)
    {
        return wasmModule.UTF8ToString(wasmModule._status());
    }
    else
    {
        return "9999,X";
    }
}

let wasmScreenPtr = null;
let wasmScreenLen = 0;
let wasmScreenImageData = null;

function wasmResize(screenCtx, width, height) {
  if (!wasmModule || !wasmModule._malloc) return;

  wasmTickWidth = width;
  wasmTickHeight = height;

  if (wasmScreenPtr)
  {
      wasmModule._free(wasmScreenPtr);
  }
  wasmScreenLen = width * height * 4;
  wasmScreenPtr = wasmModule._malloc(wasmScreenLen); // TU JEST PROBLEM

  wasmModule._resize(width, height, wasmScreenPtr);

  wasmModule._repaint(wasmScreenPtr);
  
  wasmScreenImageData = new ImageData(new Uint8ClampedArray(wasmModule.HEAPU8.buffer, wasmScreenPtr, wasmScreenLen), wasmTickWidth, wasmTickHeight);

  wasmPresentResize();
  wasmPresent();
}

let wasmTickTestPhase = 0;
let wasmTickTestFactor = 0.05;
let wasmTickTestDelta = 0.000001;

let wasmTickWidth = 0;
let wasmTickHeight = 0;

wasmTickPtrS = 0;
wasmTickPtrL = null;
wasmTickPtrR = null;
wasmTickPtrL0 = null;
wasmTickPtrR0 = null;
wasmTickPtrChunkL = null;
wasmTickPtrChunkR = null;
wasmTickPtrChunkL0 = null;
wasmTickPtrChunkR0 = null;

let wasmAudioChunkSize = 0;

function wasmTick(screenCtx, duration, channelL, channelR) {

    if (wasmTickWidth < 1) return false;
    if (wasmTickHeight < 1) return false;

    if (wasmTickPtrS != duration)
    {
        if (wasmTickPtrL)
        {
            wasmModule._free(wasmTickPtrL);
            wasmModule._free(wasmTickPtrR);
        }
        wasmTickPtrL = wasmModule._malloc(duration * 4);
        wasmTickPtrR = wasmModule._malloc(duration * 4);
        wasmTickPtrS = duration;
        wasmTickPtrL0 = wasmTickPtrL >>> 2;
        wasmTickPtrR0 = wasmTickPtrR >>> 2;
    }

    let heap = wasmModule.HEAPF32;
    heap.set(channelL.subarray(0, duration), wasmTickPtrL0);
    heap.set(channelR.subarray(0, duration), wasmTickPtrR0);
    
    if (vectrexPlayback)
    {
        gameControlRead();
        wasmModule._vectrexPad(0, actionKeysState[ 0], actionKeysState[ 1], actionKeysState[ 2], actionKeysState[ 3]);
        wasmModule._vectrexPad(1, actionKeysState[ 4], actionKeysState[ 5], actionKeysState[ 6], actionKeysState[ 7]);
        wasmModule._vectrexPad(2, actionKeysState[ 8], actionKeysState[ 9], actionKeysState[10], actionKeysState[11]);
        wasmModule._vectrexPad(3, actionKeysState[12], actionKeysState[13], actionKeysState[14], actionKeysState[15]);
    }

    let temp = wasmModule._tick(duration, wasmTickPtrL, wasmTickPtrR);

    while (temp > 0)
    {
        if (wasmTickPtrChunkL == null)
        {
            wasmTickPtrChunkL = wasmModule._malloc(wasmAudioChunkSize * 4);
            wasmTickPtrChunkR = wasmModule._malloc(wasmAudioChunkSize * 4);
            wasmTickPtrChunkL0 = wasmTickPtrChunkL >>> 2;
            wasmTickPtrChunkR0 = wasmTickPtrChunkR >>> 2;
        }
        heap = wasmModule.HEAPF32;

        let AudioPositionOffset = wasmModule._audioLoadData(-1, wasmTickPtrChunkL, wasmTickPtrChunkR);

        const fileChunkBegin = (temp - 1) * wasmAudioChunkSize - AudioPositionOffset;
        const fileChunkEnd = fileChunkBegin + wasmAudioChunkSize;
        
        heap.fill(0, wasmTickPtrChunkL0 + 0, wasmTickPtrChunkL0 + wasmAudioChunkSize);
        heap.fill(0, wasmTickPtrChunkR0 + 0, wasmTickPtrChunkR0 + wasmAudioChunkSize);

        const srcBegin = Math.max(fileChunkBegin, 0);
        const srcEnd   = Math.min(fileChunkEnd, wasmCurrentAudLen);

        if (srcEnd > srcBegin)
        {
            const dstShift = srcBegin - fileChunkBegin;

            heap.set(wasmCurrentAudL.subarray(srcBegin, srcEnd), wasmTickPtrChunkL0 + dstShift);
            heap.set(wasmCurrentAudR.subarray(srcBegin, srcEnd), wasmTickPtrChunkR0 + dstShift);
        }
        
        wasmModule._audioLoadData(temp, wasmTickPtrChunkL, wasmTickPtrChunkR);
        temp = wasmModule._tick(duration, wasmTickPtrL, wasmTickPtrR);
    }
    
    wasmModule._repaint(wasmScreenPtr);
    
    if (wasmCompatible)
    {
        if ((wasmScreenImageData == null) || (wasmScreenImageData.data.length == 0) || (wasmScreenImageData.data.buffer.byteLength == 0))
        {
            wasmScreenImageData = new ImageData(new Uint8ClampedArray(wasmModule.HEAPU8.buffer, wasmScreenPtr, wasmScreenLen), wasmTickWidth, wasmTickHeight);
        }
    }
    
    wasmPresent();

    heap = wasmModule.HEAPF32;
    channelL.set(heap.subarray(wasmTickPtrL0, wasmTickPtrL0 + duration));
    channelR.set(heap.subarray(wasmTickPtrR0, wasmTickPtrR0 + duration));
   
    if (temp == 0) return true;
    return false;
}

