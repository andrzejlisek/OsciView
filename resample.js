// Algorithm 0 is average, algorithms 1 to 6 are different ways of queue removal
let resampleAlgorithm = 0;
let resampleBufferSize = 100;
let resampleWavChunkBytes = 16 * 1024 * 1024;



// resampleAlgorithm==1
function resampleCalcPriorityArea(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const cross = (currX - prevX) * (nextY - prevY) - (currY - prevY) * (nextX - prevX);
    return 0.5 * Math.abs(cross);
}

// resampleAlgorithm==2
function resampleCalcPrioritySED(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const r = gapPrev / (gapPrev + gapNext);                // point position in time between neighbors
    const dx = currX - (prevX + (nextX - prevX) * r);
    const dy = currY - (prevY + (nextY - prevY) * r);
    return Math.sqrt(dx * dx + dy * dy);
}

// resampleAlgorithm==3
function resampleCalcPriorityDistance(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const cx = nextX - prevX, cy = nextY - prevY;
    const c2 = cx * cx + cy * cy;
    const cross = (currX - prevX) * cy - (currY - prevY) * cx;
    if (c2 === 0) {
        // Neighbors overlap (sharp turn): distance to that point.
        const dx = currX - prevX, dy = currY - prevY;
        return Math.sqrt(dx * dx + dy * dy);
    }
    return Math.abs(cross) / Math.sqrt(c2);
}

// resampleAlgorithm==4
function resampleCalcPriorityTurnAngle(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const ax = currX - prevX, ay = currY - prevY;
    const bx = nextX - currX, by = nextY - currY;
    if ((ax === 0 && ay === 0) || (bx === 0 && by === 0)) return 0; // no direction
    const cross = ax * by - ay * bx;
    const dot = ax * bx + ay * by;
    return Math.atan2(Math.abs(cross), dot);
}

// resampleAlgorithm==5
function resampleCalcPriorityDetourRatio(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const ax = currX - prevX, ay = currY - prevY;
    const bx = nextX - currX, by = nextY - currY;
    const cx = nextX - prevX, cy = nextY - prevY;
    const a = Math.sqrt(ax * ax + ay * ay);
    const b = Math.sqrt(bx * bx + by * by);
    const c = Math.sqrt(cx * cx + cy * cy);
    if (c === 0) return (a + b === 0) ? 1 : Infinity; // stationary / sharp turn
    return (a + b) / c;
}

// resampleAlgorithm==6
function resampleCalcPriorityDetourExcess(prevX, prevY, currX, currY, nextX, nextY, gapPrev, gapNext)
{
    const ax = currX - prevX, ay = currY - prevY;
    const bx = nextX - currX, by = nextY - currY;
    const cx = nextX - prevX, cy = nextY - prevY;
    return Math.sqrt(ax * ax + ay * ay) + Math.sqrt(bx * bx + by * by) - Math.sqrt(cx * cx + cy * cy);
}




let resampleProcessArrayOL = null;
let resampleProcessArrayOR = null;
let resampleProcessFactor = 1;
let resampleProcessIndexO = 0;
let resampleProcessFactorCounter = 0;
let resampleProcessBufL = null;
let resampleProcessBufR = null;
let resampleProcessBufP = null;
let resampleProcessBufT = null;
let resampleProcessBufSize = 0;
let resampleCalcPriorityFunc = null;

function resampleCalcPriorityFuncWork(k)
{
    resampleProcessBufP[k] = resampleCalcPriorityFunc(resampleProcessBufL[k-1], resampleProcessBufR[k-1], resampleProcessBufL[k], resampleProcessBufR[k], resampleProcessBufL[k+1], resampleProcessBufR[k+1], resampleProcessBufT[k-1], resampleProcessBufT[k]);
}

function resamplePrepare(arraySize, factor)
{
    if (arraySize <= 0) return false;
    resampleProcessBufSize = (Number.isInteger(resampleBufferSize) && resampleBufferSize >= 3) ? resampleBufferSize : 3;

    resampleProcessArrayOL = new Float32Array(resampleAlgorithm == 0 ? arraySize : (arraySize + resampleProcessBufSize));
    resampleProcessArrayOR = new Float32Array(resampleAlgorithm == 0 ? arraySize : (arraySize + resampleProcessBufSize));
    resampleProcessFactor = factor;
    resampleProcessIndexO = 0;
    resampleProcessFactorCounter = 0;

    if (!(factor >= 1) || !Number.isInteger(factor)) throw new Error("Resampling factor must be an integer >= 1");
    
    if (resampleAlgorithm == 0)
    {
        return true;
    }
    
    resampleProcessBufL = new Float32Array(resampleProcessBufSize);
    resampleProcessBufR = new Float32Array(resampleProcessBufSize);
    resampleProcessBufP = new Float64Array(resampleProcessBufSize);
    resampleProcessBufT = new Uint32Array(resampleProcessBufSize);

    switch (resampleAlgorithm)
    {
        case 1: resampleCalcPriorityFunc = resampleCalcPriorityArea; break;
        case 2: resampleCalcPriorityFunc = resampleCalcPrioritySED; break;
        case 3: resampleCalcPriorityFunc = resampleCalcPriorityDistance; break;
        case 4: resampleCalcPriorityFunc = resampleCalcPriorityTurnAngle; break;
        case 5: resampleCalcPriorityFunc = resampleCalcPriorityDetourRatio; break;
        case 6: resampleCalcPriorityFunc = resampleCalcPriorityDetourExcess; break;
    }
    if (!resampleCalcPriorityFunc) throw new Error("Unknown resampling algorithm: " + resampleAlgorithm);


}


function resampleProcess(arrayIL, arrayIR)
{
    let arraySize = arrayIL.length;
    const arrLen = resampleProcessArrayOL.length;

    // Algorithm 0: simple average of `factor` consecutive samples
    if (resampleAlgorithm == 0)
    {
        const inv = 1 / resampleProcessFactor;
        for (let i = 0; i < arraySize; i++)
        {
            resampleProcessArrayOL[resampleProcessIndexO] += (arrayIL[i] * inv);
            resampleProcessArrayOR[resampleProcessIndexO] += (arrayIR[i] * inv);
            resampleProcessFactorCounter++;
            if (resampleProcessFactorCounter >= resampleProcessFactor)
            {
                resampleProcessFactorCounter = 0;
                resampleProcessIndexO++;
                if (resampleProcessIndexO >= arrLen)
                {
                    return;
                }
            }
        }
        return;
    }

    const bufSize = (Number.isInteger(resampleBufferSize) && resampleBufferSize >= 3) ? resampleBufferSize : 3;
    const lastIdx = bufSize - 1;
    const lastIdx1 = lastIdx - 1;

    for (let i = 0; i < arraySize; i++)
    {
        // Adding sample to the last (free) place of the queue
        resampleProcessBufL[lastIdx] = arrayIL[i];
        resampleProcessBufR[lastIdx] = arrayIR[i];
        resampleProcessBufT[lastIdx] = 1;

        // Previous last sample now has two neighbors, so we can calculate its priority
        resampleCalcPriorityFuncWork(lastIdx1);

        resampleProcessFactorCounter++;
        if (resampleProcessFactorCounter === resampleProcessFactor)
        {
            resampleProcessFactorCounter = 0;

            resampleProcessArrayOL[resampleProcessIndexO] = resampleProcessBufL[0];
            resampleProcessArrayOR[resampleProcessIndexO] = resampleProcessBufR[0];
            resampleProcessIndexO++;

            resampleProcessBufL.copyWithin(0, 1, bufSize);
            resampleProcessBufR.copyWithin(0, 1, bufSize);
            resampleProcessBufP.copyWithin(0, 1, bufSize);
            resampleProcessBufT.copyWithin(0, 1, bufSize);
        }
        else
        {
            // Remove one sample from the middle (first and last are protected).
            // With ties, the sample closest to the beginning of the queue wins.
            let minVal = resampleProcessBufP[1];
            let minIdx = 1;
            for (let k = 2; k < lastIdx; k++)
            {
                if (minVal > resampleProcessBufP[k])
                {
                    minVal = resampleProcessBufP[k];
                    minIdx = k;
                }
            }

            resampleProcessBufT[minIdx - 1] += resampleProcessBufT[minIdx];        // predecessor gap increases by removed point gap
            resampleProcessBufL.copyWithin(minIdx, minIdx + 1, bufSize);
            resampleProcessBufR.copyWithin(minIdx, minIdx + 1, bufSize);
            resampleProcessBufP.copyWithin(minIdx, minIdx + 1, bufSize);
            resampleProcessBufT.copyWithin(minIdx, minIdx + 1, bufSize);

            // Priority before removed sample (if not first sample of queue)
            if (minIdx > 1) resampleCalcPriorityFuncWork(minIdx - 1);

            // Priority after removed sample (if not last sample of queue)
            if (minIdx < lastIdx1) resampleCalcPriorityFuncWork(minIdx);
        }
    }
}

function resampleFinish()
{
    if (resampleAlgorithm == 0) return;

    const bufSize = (Number.isInteger(resampleBufferSize) && resampleBufferSize >= 3) ? resampleBufferSize : 3;
    const arrLen = resampleProcessArrayOL.length;

    for (let i = 0; i < bufSize; i++)
    {
        resampleProcessArrayOL[resampleProcessIndexO] = resampleProcessBufL[bufSize];
        resampleProcessArrayOR[resampleProcessIndexO] = resampleProcessBufR[bufSize];
        resampleProcessIndexO++;
        if (resampleProcessIndexO >= arrLen)
        {
            return;
        }
    }
}



async function resampleReadFile(blob, samplerate, factor)
{
    if (!(samplerate > 0))
    {
        let dummyAudioContext = null;
        try {
            dummyAudioContext = new (window.AudioContext || window.webkitAudioContext);
            const samplerate0 = dummyAudioContext.sampleRate;
            if (typeof samplerate0 !== "undefined") samplerate = samplerate0;
        } finally {
            if (dummyAudioContext.state !== 'closed') {
                dummyAudioContext.close().catch(() => {});
            }
        }
    }

    factor = Math.max(Math.floor(Math.abs(factor)), 1);
    const fileSamplerate = Math.round(samplerate * factor);


    let tempL_i, tempR_i, arrayLen;
    const dec = blob.size > resampleWavChunkBytes ? await decodeWavInChunks(blob, fileSamplerate, factor) : null;
    if (dec) {
        tempL_i = dec.L; tempR_i = dec.R; arrayLen = dec.length;
        factor = 1;
    } else {
        const audioBuffer = await (new OfflineAudioContext(2, 1, fileSamplerate)).decodeAudioData(await blobToArrayBuffer(blob));
        tempL_i = audioBuffer.getChannelData(0);
        tempR_i = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : tempL_i;
        arrayLen = audioBuffer.length;
    }

    if (factor == 1) {
        return  { smp: fileSamplerate, dataL: tempL_i, dataR: tempR_i };
    } else {
        const resampleArraySize = Math.floor(arrayLen / factor);
        resamplePrepare(resampleArraySize, factor);
        resampleProcess(tempL_i, tempR_i);
        resampleFinish();
        const arrayOL = resampleProcessArrayOL;
        const arrayOR = resampleProcessArrayOR;
        resampleProcessArrayOL = null;
        resampleProcessArrayOR = null;
        return { smp: fileSamplerate, dataL: arrayOL, dataR: arrayOR };
    }
}


async function decodeWavInChunks(blob, ctxRate, factor) {
    try {
        const headBuf = await blob.slice(0, Math.min(blob.size, 1 << 20)).arrayBuffer();
        const dv = new DataView(headBuf);
        const tag = (p) => String.fromCharCode(dv.getUint8(p), dv.getUint8(p+1), dv.getUint8(p+2), dv.getUint8(p+3));
        if (headBuf.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;

        let pos = 12, fileRate = 0, blockAlign = 0, fmtTag = 0, isExt = false;
        let channels = 0, bits = 0, samplesPerBlock = 0;
        let dataStart = -1, dataSize = 0, sizeFieldPos = 0;

        while (pos + 8 <= headBuf.byteLength) {
            const id = tag(pos), size = dv.getUint32(pos + 4, true);
            if (id === 'fmt ') {
                if (size < 16 || pos + 8 + size > headBuf.byteLength) return null;
                fmtTag     = dv.getUint16(pos + 8, true);
                channels   = dv.getUint16(pos + 10, true);
                fileRate   = dv.getUint32(pos + 12, true);
                blockAlign = dv.getUint16(pos + 20, true);
                bits       = dv.getUint16(pos + 22, true);
                if (fmtTag === 0xFFFE) {                         // WAVE_FORMAT_EXTENSIBLE
                    if (size < 40) return null;
                    isExt = true;
                    fmtTag = dv.getUint16(pos + 32, true);       // first 2 bytes of subformat GUID
                } else if ((fmtTag === 0x0002 || fmtTag === 0x0011) && size >= 20) {
                    samplesPerBlock = dv.getUint16(pos + 26, true);
                }
            } else if (id === 'data') {
                dataStart = pos + 8;
                sizeFieldPos = pos + 4;
                const remaining = blob.size - dataStart;
                dataSize = (size === 0 || size === 0xFFFFFFFF || size > remaining) ? remaining : size;
                break;
            }
            pos += 8 + size + (size & 1);
        }

        // --- format validation: everything atypical -> null (standard path) ---
        if (dataStart < 0 || !blockAlign) return null;
        if (channels < 1 || channels > 2) return null;           // only mono / stereo
        if (fileRate < 3000 || fileRate > 768000) return null;

        let perBlock;                                            // samples per channel in one block
        if (fmtTag === 1) {                                      // integer PCM
            if (![8, 16, 24, 32].includes(bits)) return null;
            if (blockAlign !== channels * bits / 8) return null;
            perBlock = 1;
        } else if (fmtTag === 3) {                               // PCM float 32
            if (bits !== 32 || blockAlign !== channels * 4) return null;
            perBlock = 1;
        } else if (!isExt && (fmtTag === 0x0002 || fmtTag === 0x0011)) {   // MS ADPCM / IMA ADPCM
            if (bits !== 4 || blockAlign % channels) return null;
            const perCh = blockAlign / channels;
            const expectedSpb = fmtTag === 0x0002 ? (perCh - 7) * 2 + 2    // MS: 7 B header per channel
                                                  : (perCh - 4) * 2 + 1;   // IMA: 4 B header per channel
            if (samplesPerBlock <= 0 || samplesPerBlock !== expectedSpb) return null;
            perBlock = samplesPerBlock;
        } else {
            return null;
        }

        // --- preparation ---
        const header = new Uint8Array(headBuf.slice(0, dataStart));          // header copy
        const hdv = new DataView(header.buffer);
        const step = Math.floor(resampleWavChunkBytes / blockAlign) * blockAlign;       // block multiple
        if (step <= 0) return null;
        const blocks = Math.floor(dataSize / blockAlign);
        const dataBytes = blocks * blockAlign;
        const frames = blocks * perBlock;                                    // samples per channel
        if (!frames) return null;
        const expected = Math.floor(frames * ctxRate / fileRate);
        const est = expected + (256 * Math.ceil(dataBytes / step));

        let written = 0;

        if (factor > 1)
        {
            // --- decoding in chunks ---
            resamplePrepare(Math.round(est / factor), factor);
            const ctx = new OfflineAudioContext(2, 1, ctxRate);
            for (let off = 0; off < dataBytes; off += step) {
                const len = Math.min(step, dataBytes - off);
                hdv.setUint32(4, header.length - 8 + len, true);                 // RIFF size
                hdv.setUint32(sizeFieldPos, len, true);                          // data size
                const part = new Blob([header, blob.slice(dataStart + off, dataStart + off + len)]);
                const buf = await ctx.decodeAudioData(await part.arrayBuffer());
                const n = Math.min(buf.length, est - written);
                resampleProcess(buf.getChannelData(0).subarray(0, n), buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0).subarray(0, n));
                written += n;
            }
            resampleFinish();

            if (written < expected * 0.98) return null;                          // truncated or empty: fallback
            const lengthOut = Math.round(written / factor);
            const L = resampleProcessArrayOL.subarray(0, lengthOut);
            return { L, R: resampleProcessArrayOR === resampleProcessArrayOL ? L : resampleProcessArrayOR.subarray(0, lengthOut), length: lengthOut };
        }
        else
        {
            const outL = new Float32Array(est);
            const outR = channels > 1 ? new Float32Array(est) : outL;            // mono: single array

            // --- decoding in chunks ---
            const ctx = new OfflineAudioContext(2, 1, ctxRate);
            for (let off = 0; off < dataBytes; off += step) {
                const len = Math.min(step, dataBytes - off);
                hdv.setUint32(4, header.length - 8 + len, true);                 // RIFF size
                hdv.setUint32(sizeFieldPos, len, true);                          // data size
                const part = new Blob([header, blob.slice(dataStart + off, dataStart + off + len)]);
                const buf = await ctx.decodeAudioData(await part.arrayBuffer());
                const n = Math.min(buf.length, est - written);
                outL.set(buf.getChannelData(0).subarray(0, n), written);
                if (outR !== outL)
                    outR.set(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0).subarray(0, n), written);
                written += n;
            }

            if (written < expected * 0.98) return null;                          // truncated or empty: fallback
            const L = outL.subarray(0, written);
            return { L, R: outR === outL ? L : outR.subarray(0, written), length: written };
        }
    } catch (e) {
        return null;
    }
}

