/**
 * Audio Module
 * 
 * Functions related to audio buffering and playback.
 */

// Web Audio API variables
let audioContextPlayRecord = null;
let isPlaying = false;
let isAudioLoopActive = false;

// Variables for audio recording (mode wasmRecord = true)
let audioPlayRecordNode = null;
let isRecordingMode = false;

// Variable to store current portion length (AudioBuffer)
let currentAudioBufferDuration = 0;

// References to recording stream (for dynamic buffer change)
let audioStream = null;

// Global GainNode for volume control
let audioGain = null;

let recordingToken = 0;

// Function filling arrays with random values from range -1.0 to +1.0
function fillBufferWithRandomValues(buffer) {
    for (let i = 0; i < buffer.length; i++) {
        buffer[i] = Math.random() * 2.0 - 1.0;
    }
}

let playHandler_sampleRate;
let playHandler_speedFactor;


function audioCreateContext(samplerate)
{
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const audioCtx = (samplerate > 0) ? new AudioContextClass({ sampleRate: samplerate }) : new AudioContextClass();
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}


// Function handling Play button
// Parameters:
//   sampleRate - sample rate for AudioContext (from playlist position)
//   ctx - canvas context
async function playHandler(sampleRate, speedFactor, ctx) {
    if (typeof sampleRate === "undefined") sampleRate = 0;

    if (isPlaying) {
        return;
    }

    playHandler_sampleRate = sampleRate;
    playHandler_speedFactor = speedFactor;

    // Save current portion length (buffer size)
    currentAudioBufferDuration = AudioBuffer;
    
    isPlaying = true;
    isAudioLoopActive = true;

    // Operation mode: first playlist position = recording, other = playback
    if (isLiveAudio(playlist[currentPlaylistIndex].hash)) {
        // Recording mode (first position - "Live audio")
        isRecordingMode = true;
    } else {
        // Playback mode (other positions)
        isRecordingMode = false;
    }

    const token = ++recordingToken;
    
    // Check if device has audio recording capability
    try {
        if (isRecordingMode) {
            let recordParams = {
                echoCancellation: { exact: false },
                noiseSuppression: { exact: false },
                autoGainControl:  { exact: false },
                voiceIsolation:   false,
                channelCount: 2,
                //sampleRate: playHandler_sampleRate
                //sampleRate: { exact: playHandler_sampleRate }
            };
            let playHandler_sampleRate_speedFactor = playHandler_sampleRate * playHandler_speedFactor;
            if (playHandler_sampleRate > 0) {
                recordParams.sampleRate = playHandler_sampleRate_speedFactor;
            }
        
            const audioStream0 = await navigator.mediaDevices.getUserMedia({ audio: recordParams});

            // User clicked "stop" during microphone access request dialog
            if (token !== recordingToken) {
                audioStream0.getTracks().forEach(t => t.stop());
                return;
            }

            audioStream = audioStream0;

            const track = audioStream.getAudioTracks()[0];

            let playHandler_sampleRate_actual = (track && track.getSettings) ? track.getSettings().sampleRate : 0;

            if (!(playHandler_sampleRate > 0)) {

                // If "undefined", try to read via context        
                if (typeof playHandler_sampleRate_actual === "undefined")
                {
                    const dummyCtx = audioCreateContext(0);
                    playHandler_sampleRate_actual = dummyCtx.sampleRate;
                    await dummyCtx.close();
                    if (token !== recordingToken) return;
                }
            
                if (!(playHandler_sampleRate_actual > 0)) {
                    throw new Error("Unknown recording samplerate");
                }
                playHandler_sampleRate_speedFactor = playHandler_sampleRate_actual; 
                playHandler_sampleRate = Math.round(playHandler_sampleRate_actual / playHandler_speedFactor);
            }


            // Creating recording context
            audioContextPlayRecord = audioCreateContext(playHandler_sampleRate_speedFactor);

            // Creating ScriptProcessorNode with buffer size of global AudioBuffer
            audioPlayRecordNode = audioContextPlayRecord.createScriptProcessor(currentAudioBufferDuration * playHandler_speedFactor, 2, 2);

            // Creating SourceNode from audio stream
            recordingSource = audioContextPlayRecord.createMediaStreamSource(audioStream);

            // Connecting SourceNode with ScriptProcessorNode
            recordingSource.connect(audioPlayRecordNode);
        } else {
            // Creating playback context
            audioContextPlayRecord = audioCreateContext(playHandler_sampleRate);

            // Creating ScriptProcessorNode with buffer size of global AudioBuffer
            audioPlayRecordNode = audioContextPlayRecord.createScriptProcessor(currentAudioBufferDuration, 0, 2);

            // If sample rate is not enforced, get sample rate from context
            if ((playHandler_sampleRate == 0) && (audioContextPlayRecord.sampleRate))
            {
                playHandler_sampleRate = audioContextPlayRecord.sampleRate;
            }

            // If unknown operating frequency (is 0 or "undefined"), zero out and throw error, as cannot work without this information
            if (!playHandler_sampleRate)
            {
                // Zeroing in case it was "undefined"
                playHandler_sampleRate = 0;

                throw new Error("Unknown playback samplerate");
            }
        }
        


        // Chrome requires connection to destination, otherwise onaudioprocess is not called.
        // Create master GainNode for volume control
        // Playback: AudioVolume is global, expressed in %, 100% = 1.0, so divide by 100
        // Recording: Gain 0, so nothing returns to speakers (no feedback).
        audioGain = audioContextPlayRecord.createGain();
        audioGain.gain.value = isRecordingMode ? 0 : AudioVolume / 100;

        audioGain.connect(audioContextPlayRecord.destination);

        audioPlayRecordNode.connect(audioGain);

        // Handling onaudioprocess event - cyclically called functions
        audioPlayRecordNode.onaudioprocess = function(e) { audioEventHandler(e, ctx); };
        
    } catch (error) {
        if (token !== recordingToken) return;   // error from interrupted session

        const isRecordingMode0 = isRecordingMode;

        // Terminate work in case of no access
        wasmCtrlStop();
        await stopHandler();
    
        if (isRecordingMode0) {
            alert(textFormat(MSG_AUDIO_RECORDING_ERROR, error));
        } else {
            alert(textFormat(MSG_AUDIO_PLAYBACK_ERROR, error));
        }
    }

}



let recordingSource = null;
let recordResampleBufL = null;
let recordResampleBufR = null;
let recordResampleBufS = 0;

function audioEventHandler(audioProcessingEvent, ctx) {
    if (!isAudioLoopActive) return;

    let ioBuffer = null;
    
    if (isRecordingMode)
    {
        // Getting left and right channels from inputBuffer
        ioBuffer = audioProcessingEvent.inputBuffer;
    }
    else
    {
        // Getting left and right channels from outputBuffer
        ioBuffer = audioProcessingEvent.outputBuffer;
    }
    
    // Float32Array for each channel
    let channelL = ioBuffer.getChannelData(0);
    let channelR = ioBuffer.numberOfChannels > 1 ? ioBuffer.getChannelData(1) : channelL; // If monophonic, both channels point to the same array

    if (isRecordingMode)
    {    
        if (playHandler_speedFactor > 1)
        {
            if (recordResampleBufS != currentAudioBufferDuration)
            {
                recordResampleBufL = new Float32Array(currentAudioBufferDuration);
                recordResampleBufR = new Float32Array(currentAudioBufferDuration);
                recordResampleBufS = currentAudioBufferDuration;
            }
            resampleProcess(channelL, channelR, recordResampleBufL, recordResampleBufR, currentAudioBufferDuration, playHandler_speedFactor);
            channelL = recordResampleBufL;
            channelR = recordResampleBufR;
        }
    }
    else
    {
        fillBufferWithRandomValues(channelL);
        fillBufferWithRandomValues(channelR);
    }

    // Calling wasmTick with parameters:
    // 1. canvas context (ctx)
    // 2. recording buffer size / audio portion length (duration)
    // 3. left channel (Float32Array)
    // 4. right channel (Float32Array - same as left for mono)
    const tickResult = wasmTick(ctx, currentAudioBufferDuration, channelL, channelR);
    if (tickResult === false) {
        channelL.fill(0);
        channelR.fill(0);

        // If wasmTick returned false, automatically execute stopHandler
        const s = wasmCtrlPlayState;
        wasmCtrlStop();
        stopHandler().then(() => {
            if (PlaylistMode == 1)
            {
                playlistNext(ctx, true, s);
            }
            else if (PlaylistMode == 2)
            {
                playlistPrev(ctx, true, s);
            }
            else
            {
                waitForAudioStop();
            }
        });
    }
}



// Function handling Stop button
function stopHandler() {
    if (!isPlaying) {
        return Promise.resolve();
    }

    const closing = [];
    
    // Stop playback/recording
    isPlaying = false;
    isAudioLoopActive = false;

    vectrexPlaybackStop();
    
    // Closing and cleaning up resources
    recordingToken++;

    if (audioPlayRecordNode)
    {
    
        audioPlayRecordNode.onaudioprocess = null;

        // Disconnect and interrupt ScriptProcessorNode
        if (audioPlayRecordNode.disconnect) {
            audioPlayRecordNode.disconnect();
        }

        audioPlayRecordNode = null;
    }

    if (audioStream)
    {
        audioStream.getTracks().forEach(t => t.stop());
        audioStream = null;
    }

    if (audioContextPlayRecord)
    {
        if (audioContextPlayRecord.state !== 'closed') {
            closing.push(audioContextPlayRecord.close().then(() => {
            }).catch(() => {}));
        }
        audioContextPlayRecord = null;
    }

    audioGain = null;
    recordingSource = null;
    
    // Release all audio resources
    isRecordingMode = false;

    return Promise.all(closing);
}

// Function handling AudioBuffer change (called from index.html)
async function updateAudioBuffer(oldDuration, newDuration, ctx) {
    if (oldDuration == newDuration) return
    if (!isPlaying || !audioContextPlayRecord || !audioPlayRecordNode) return;
    
    try {

        // May throw exception (size must be power of two 256..16384),
        // then nothing has been changed yet
        let newNode = null;
        if (isRecordingMode) {
            newNode = audioContextPlayRecord.createScriptProcessor(newDuration * playHandler_speedFactor, 2, 2);
        } else {
            newNode = audioContextPlayRecord.createScriptProcessor(newDuration, 0, 2);
        }

        audioPlayRecordNode.onaudioprocess = null;
        if (isRecordingMode) recordingSource.disconnect(audioPlayRecordNode);
        audioPlayRecordNode.disconnect();

        currentAudioBufferDuration = newDuration;
        newNode.onaudioprocess = function(e) { audioEventHandler(e, ctx); };
        if (isRecordingMode) recordingSource.connect(newNode);
        newNode.connect(audioGain);
        audioPlayRecordNode = newNode;
    
    } catch (error) {
        // Terminate work in case of no access
        const isRecordingMode0 = isRecordingMode;
        wasmCtrlStop();
        await stopHandler();

        if (isRecordingMode0) {
            alert(textFormat(MSG_AUDIO_RECORDING_ERROR, error));
        } else {
            alert(textFormat(MSG_AUDIO_PLAYBACK_ERROR, error));
        }
    }
}


// Function handling AudioVolume change (called from index.html)
function updateAudioVolume(oldVolume, newVolume) {
    if (!isPlaying) return;
    if (isRecordingMode) return;

    if (audioGain) {
        audioGain.gain.value = AudioVolume / 100;
    }
}


let audioDefaultSamplerateVal = 0;

function audioDefaultSamplerate(s)
{
    if (s > 0)
    {
        return s;
    }
    
    if (audioDefaultSamplerateVal == 0)
    {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        const dummyCtx = new AudioContextClass();
        if ((dummyCtx.sampleRate) && (dummyCtx.sampleRate > 0))
        {
            audioDefaultSamplerateVal = dummyCtx.sampleRate;
        }
        dummyCtx.close();
    }
    
    if (audioDefaultSamplerateVal == 0)
    {
        audioDefaultSamplerateVal = 44100;
    }
    
    return audioDefaultSamplerateVal;
}

