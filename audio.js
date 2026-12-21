/**
 * Audio Module
 * 
 * Functions related to audio buffering and playback.
 */

// Web Audio API variables
let audioContextPlayback = null;
let audioContextRecording = null;
let isPlaying = false;
let audioBuffers = []; // Four Float32Array buffers
let currentBufferPair = 0; // 0 for buffers 1&2, 1 for buffers 3&4
let isAudioLoopActive = false;

// Global variables for audio loop with double-buffering
let currentAudioBufferPair = 0;
let nextScheduledTime = 0;
let isBufferPair0Ready = false;
let isBufferPair1Ready = false;

// Web Audio API Buffer arrays for each pair
let webAudioBufferPair0 = null;
let webAudioBufferPair1 = null;

// Variable to track the source that is currently playing
let currentSource0 = null;
let currentSource1 = null;

// Variable to track loop iteration count
let audioLoopIteration = 0;

// Variables for audio recording (mode wasmRecord = true)
let audioRecordingNode = null;
let isRecordingMode = false;

// Variable to store current portion length (AudioBuffer)
let currentAudioBufferDuration = 0;

// References to recording stream (for dynamic buffer change)
let recordingStream = null;

// Global GainNode for volume control
let masterGainNode = null;

let recordingToken = 0;

// Function creating four Float32Array arrays
function createAudioBuffers(bufferSize) {
    audioBuffers = [
        new Float32Array(bufferSize),
        new Float32Array(bufferSize),
        new Float32Array(bufferSize),
        new Float32Array(bufferSize)
    ];
}

// Function filling arrays with random values from range -1.0 to +1.0
function fillBufferWithRandomValues(buffer) {
    for (let i = 0; i < buffer.length; i++) {
        buffer[i] = Math.random() * 2.0 - 1.0;
    }
}

// Function processing data in arrays (random filling + wasmTick)
function processDataForBufferPair(bufferIndexPair, duration, ctx) {
    const leftBufferIndex = bufferIndexPair === 0 ? 0 : 2;
    const rightBufferIndex = bufferIndexPair === 0 ? 1 : 3;

    // Check: whether audioBuffers were initialized
    if (!audioBuffers || audioBuffers.length === 0) {
        return false;
    }

    const leftBuffer = audioBuffers[leftBufferIndex];
    const rightBuffer = audioBuffers[rightBufferIndex];

    // Additional check: whether buffers exist
    if (!leftBuffer || !rightBuffer) {
        return false;
    }

    fillBufferWithRandomValues(leftBuffer);
    fillBufferWithRandomValues(rightBuffer);
    
    // Call wasmTick and check returned value
    const tickResult = wasmTick(ctx, duration, leftBuffer, rightBuffer);
    if (tickResult === false) {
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
        });

        // Return without further processing - stopHandler will disable isAudioLoopActive
        return false; // Return false as interruption message
    }
    return true; // Return true as successful completion message
}

// Function creating Web Audio Buffer from array data
function createWebAudioBufferFromBuffers(bufferIndexPair) {
    const leftBufferIndex = bufferIndexPair === 0 ? 0 : 2;
    const rightBufferIndex = bufferIndexPair === 0 ? 1 : 3;

    const leftBuffer = audioBuffers[leftBufferIndex];
    const rightBuffer = audioBuffers[rightBufferIndex];

    const webAudioBuffer = audioContextPlayback.createBuffer(
        2,
        currentAudioBufferDuration,
        audioContextPlayback.sampleRate
    );

    webAudioBuffer.copyToChannel(leftBuffer, 0);
    webAudioBuffer.copyToChannel(rightBuffer, 1);

    return webAudioBuffer;
}

// Function preparing audio portion (generation + buffering)
function prepareAudioSegment(bufferIndexPair, duration, ctx) {
    // Generate data for buffer pair
    const processDataResult = processDataForBufferPair(bufferIndexPair, duration, ctx);

    // Check if process was interrupted by stopHandler (processDataResult === false indicates interruption)
    if (processDataResult === false) {
        return false;
    }

    // Additional check: isAudioLoopActive and audioContext
    if (!isAudioLoopActive || !audioContextPlayback) {
        return false;
    }

    // Create Web Audio Buffer from generated data
    const webAudioBuffer = createWebAudioBufferFromBuffers(bufferIndexPair);

    // Save buffer and set readiness flag
    if (bufferIndexPair === 0) {
        webAudioBufferPair0 = webAudioBuffer;
        isBufferPair0Ready = true;
    } else {
        webAudioBufferPair1 = webAudioBuffer;
        isBufferPair1Ready = true;
    }
}

// Function playing audio portion from buffer
function playAudioSegmentFromBuffer(bufferIndexPair, startTime) {
    const audioBuffer = (bufferIndexPair === 0) ? webAudioBufferPair0 : webAudioBufferPair1;

    if (!audioBuffer) {
        return null;
    }

    const source = audioContextPlayback.createBufferSource();
    source.buffer = audioBuffer;
    
    // Connect source to masterGainNode instead of directly to destination
    if (masterGainNode) {
        source.connect(masterGainNode);
    } else {
        source.connect(audioContextPlayback.destination);
    }
    
    // Schedule playback with precise timing
    source.start(startTime);

    return source;
}

let lastScheduledSamples = 0;

// Function handling end of segment playback (source 0)
function onAudioSegmentEnded0(ctx) {
    if (!isAudioLoopActive) return;
    
    // Additional check: audioContext may be null after automatic stopHandler()
    if (!audioContextPlayback) {
        return;
    }
    
    const duration = currentAudioBufferDuration;

    const segmentDuration = lastScheduledSamples / audioContextPlayback.sampleRate;
    
    // Calculate start time of current segment (based on AudioContext currentTime)
    const currentTime = audioContextPlayback.currentTime;

    // Start time for next segment is exactly the end of current
    const nextStartTime = currentTime;
    
    // Prepare next portion (double-buffering)
    const nextBufferPair = currentAudioBufferPair === 0 ? 1 : 0;
    const prepareResult = prepareAudioSegment(nextBufferPair, duration, ctx);
    
    // If prepareAudioSegment returned false, ending loop (stopHandler was called)
    if (prepareResult === false) {
        return;
    }

    // Switch to next buffer pair
    currentAudioBufferPair = nextBufferPair;

    // Play next segment with start time synchronized to currentTime
    nextScheduledTime = Math.max(nextScheduledTime + segmentDuration, audioContextPlayback.currentTime);
    
    // Set appropriate source depending on sourceIndex
    const currentSource = playAudioSegmentFromBuffer(currentAudioBufferPair, nextScheduledTime);

    lastScheduledSamples = duration;
    
    // Set onended event handler for next segment
    if (currentSource0) {
        currentSource0 = currentSource;
        currentSource0.onended = function() { onAudioSegmentEnded0(ctx); };
    }
}

// Function handling end of segment playback (source 1)
function onAudioSegmentEnded1(ctx) {
    if (!isAudioLoopActive) return;
    
    // Additional check: audioContext may be null after automatic stopHandler()
    if (!audioContextPlayback) {
        return;
    }

    const duration = currentAudioBufferDuration;

    const segmentDuration = lastScheduledSamples / audioContextPlayback.sampleRate;
    
    // Calculate start time of current segment (based on AudioContext currentTime)
    const currentTime = audioContextPlayback.currentTime;

    // Start time for next segment is exactly the end of current
    const nextStartTime = currentTime;
    
    // Prepare next portion (double-buffering)
    const nextBufferPair = currentAudioBufferPair === 0 ? 1 : 0;
    const prepareResult = prepareAudioSegment(nextBufferPair, duration, ctx);
    
    // If prepareAudioSegment returned false, ending loop (stopHandler was called)
    if (prepareResult === false) {
        return;
    }

    // Switch to next buffer pair
    currentAudioBufferPair = nextBufferPair;

    // Play next segment with start time synchronized to currentTime
    nextScheduledTime = Math.max(nextScheduledTime + segmentDuration, audioContextPlayback.currentTime);
    
    // Set appropriate source depending on sourceIndex
    const currentSource = playAudioSegmentFromBuffer(currentAudioBufferPair, nextScheduledTime);
    
    lastScheduledSamples = duration;
    
    // Set onended event handler for next segment
    if (currentSource1) {
        currentSource1 = currentSource;
        currentSource1.onended = function() { onAudioSegmentEnded1(ctx); };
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
    
    // Creating buffers with global AudioBuffer value (audio element size)
    createAudioBuffers(currentAudioBufferDuration);

    isPlaying = true;
    isAudioLoopActive = true;

    // Operation mode: first playlist position = recording, other = playback
    if (currentPlaylistIndex === 0) {
        // Recording mode (first position - "Live audio")
        isRecordingMode = true;
        await startRecordingMode(ctx);
    } else {
        // Playback mode (other positions)
        isRecordingMode = false;
        startPlaybackMode(ctx);
    }
}

// Function launching playback mode
function startPlaybackMode(ctx) {
    try
    {
        // Initialization of AudioContext with sample rate from playlist position
        audioContextPlayback = audioCreateContext(playHandler_sampleRate);
        
        // If sample rate is not enforced, get sample rate from context
        if ((playHandler_sampleRate == 0) && (audioContextPlayback.sampleRate))
        {
            playHandler_sampleRate = audioContextPlayback.sampleRate;
        }
        
        // If unknown operating frequency (is 0 or "undefined"), zero out and throw error, as cannot work without this information
        if (!playHandler_sampleRate)
        {
            // Zeroing in case it was "undefined"
            playHandler_sampleRate = 0;

            throw new Error("Unknown playback samplerate");
        }
        
        // Create master GainNode for volume control
        masterGainNode = audioContextPlayback.createGain();
        masterGainNode.connect(audioContextPlayback.destination);
        
        // Set AudioContext volume (AudioVolume is global, expressed in %)
        // 100% = 1.0, so divide by 100
        if (masterGainNode) {
            masterGainNode.gain.value = AudioVolume / 100;
        }

        // Initialize audio loop variables with double-buffering
        currentAudioBufferPair = 0;
        const segmentDuration = currentAudioBufferDuration / audioContextPlayback.sampleRate;
        
        // Start time of first segment with small delay
        nextScheduledTime = audioContextPlayback.currentTime + 0.05;
        
        // Prepare first portion (buffer 1&2) before playback starts
        if (prepareAudioSegment(0, currentAudioBufferDuration, ctx) === false) return;

        // Prepare second portion (buffer 3&4) before first starts playing
        // - this ensures double-buffering from the very beginning
        if (prepareAudioSegment(1, currentAudioBufferDuration, ctx) === false) return;
        
        // Initialize loop counter (to be removed in stopHandler)
        audioLoopIteration = 0;

        // Play first segment and set up loop based on onended events
        currentSource0 = playAudioSegmentFromBuffer(0, nextScheduledTime);
        currentSource1 = playAudioSegmentFromBuffer(1, nextScheduledTime + segmentDuration);
        
        // Set onended event handler for first segment
        if (currentSource0) {
            currentSource0.onended = function() { onAudioSegmentEnded0(ctx); };
        }
        if (currentSource1) {
            currentSource1.onended = function() { onAudioSegmentEnded1(ctx); };
        }

        lastScheduledSamples = currentAudioBufferDuration;
        
        nextScheduledTime = nextScheduledTime + segmentDuration;
    }
    catch (error) {
        // Terminate work in case of no access
        wasmCtrlStop();
        stopHandler();

        alert(textFormat(MSG_AUDIO_PLAYBACK_ERROR, error));
    }
}

// Function updating AudioBuffer during playback

function updateAudioBufferPlayback(oldDuration, newDuration, ctx) {
    currentAudioBufferDuration = newDuration;
    createAudioBuffers(newDuration);
}

let recordingSource = null;
let recordingSilentGain = null;

async function recordingHandler(audioProcessingEvent, ctx) {
    if (!isAudioLoopActive) return;
    
    audioLoopIteration++;
    
    // Getting left and right channels from inputBuffer
    const inputBuffer = audioProcessingEvent.inputBuffer;
    
    // Float32Array for each channel
    let channelL = inputBuffer.getChannelData(0);
    let channelR = inputBuffer.numberOfChannels > 1 ? inputBuffer.getChannelData(1) : channelL; // If monophonic, both channels point to the same array
    
    if (playHandler_speedFactor > 1)
    {
        const channelL0 = new Float32Array(currentAudioBufferDuration);
        const channelR0 = new Float32Array(currentAudioBufferDuration);
        resampleProcess(channelL, channelR, channelL0, channelR0, currentAudioBufferDuration, playHandler_speedFactor);
        channelL = channelL0;
        channelR = channelR0;
    }
    
    // Calling wasmTick with parameters:
    // 1. canvas context (ctx)
    // 2. recording buffer size / audio portion length (duration)
    // 3. left channel (Float32Array)
    // 4. right channel (Float32Array - same as left for mono)
    const tickResult = wasmTick(ctx, currentAudioBufferDuration, channelL, channelR);
    if (tickResult === false) {
        // If wasmTick returned false, automatically execute stopHandler
        wasmCtrlStop();
        await stopHandler();
        return; // Interrupt further processing in this iteration
    }
}

// Function launching recording mode using ScriptProcessorNode
async function startRecordingMode(ctx) {

    const token = ++recordingToken;

    // Check if device has audio recording capability
    try {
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
    
        const recordingStream0 = await navigator.mediaDevices.getUserMedia({ audio: recordParams});

        // User clicked "stop" during microphone access request dialog
        if (token !== recordingToken) {
            recordingStream0.getTracks().forEach(t => t.stop());
            return;
        }

        recordingStream = recordingStream0;

        const track = recordingStream.getAudioTracks()[0];

        let playHandler_sampleRate_actual = (track && track.getSettings) ? track.getSettings().sampleRate : 0;

        if (!(playHandler_sampleRate > 0)) {

            // If "undefined", try to read via context        
            if (typeof playHandler_sampleRate_actual === "undefined")
            {
                const dummyCtx = audioCreateContext(0);
                playHandler_sampleRate_actual = dummyCtx.sampleRate;
                await dummyCtx.close();
            }
        
            if (!(playHandler_sampleRate_actual > 0)) {
                throw new Error("Unknown recording samplerate");
            }
            playHandler_sampleRate_speedFactor = playHandler_sampleRate_actual; 
            playHandler_sampleRate = Math.round(playHandler_sampleRate_actual / playHandler_speedFactor);
        }


        // Creating recording context
        audioContextRecording = audioCreateContext(playHandler_sampleRate_speedFactor);
        
        // Creating SourceNode from audio stream
        recordingSource = audioContextRecording.createMediaStreamSource(recordingStream);
        
        // Creating ScriptProcessorNode with buffer size of global AudioBuffer
        audioRecordingNode = audioContextRecording.createScriptProcessor(currentAudioBufferDuration * playHandler_speedFactor, 2, 2);
        
        // Connecting SourceNode with ScriptProcessorNode
        recordingSource.connect(audioRecordingNode);

        // Chrome requires connection to destination, otherwise onaudioprocess is not called.
        // Gain 0, so nothing returns to speakers (no feedback).
        recordingSilentGain = audioContextRecording.createGain();
        recordingSilentGain.gain.value = 0;
        audioRecordingNode.connect(recordingSilentGain);
        recordingSilentGain.connect(audioContextRecording.destination);

        
        // Handling onaudioprocess event - cyclically called functions
        audioRecordingNode.onaudioprocess = function(e) { recordingHandler(e, ctx); };
        
    } catch (error) {
        if (token !== recordingToken) return;   // error from interrupted session

        // Terminate work in case of no access
        wasmCtrlStop();
        await stopHandler();
    
        alert(textFormat(MSG_AUDIO_RECORDING_ERROR, error));
    }
}

// Function updating AudioBuffer during recording
async function updateAudioBufferRecording(oldDuration, newDuration, ctx) {
    if (!isPlaying || !isRecordingMode || !audioContextRecording || !audioRecordingNode) return;

    try {

        // May throw exception (size must be power of two 256..16384),
        // then nothing has been changed yet
        const newNode = audioContextRecording.createScriptProcessor(newDuration * playHandler_speedFactor, 2, 2);

        audioRecordingNode.onaudioprocess = null;
        recordingSource.disconnect(audioRecordingNode);
        audioRecordingNode.disconnect();

        currentAudioBufferDuration = newDuration;
        newNode.onaudioprocess = function(e) { recordingHandler(e, ctx); };
        recordingSource.connect(newNode);
        newNode.connect(recordingSilentGain);
        audioRecordingNode = newNode;
    
    } catch (error) {
        // Terminate work in case of no access
        wasmCtrlStop();
        await stopHandler();

        alert(textFormat(MSG_AUDIO_RECORDING_ERROR, error));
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
    
    // Closing and cleaning up resources
    if (isRecordingMode) {
        recordingToken++;

        if (audioRecordingNode)
        {
        
            audioRecordingNode.onaudioprocess = null;

            // Disconnect and interrupt ScriptProcessorNode
            if (audioRecordingNode.disconnect) {
                audioRecordingNode.disconnect();
            }

            audioRecordingNode = null;
        }

        if (recordingStream)
        {
            recordingStream.getTracks().forEach(t => t.stop());
            recordingStream = null;
        }

        if (audioContextRecording)
        {
            if (audioContextRecording.state !== 'closed') {
                closing.push(audioContextRecording.close().then(() => {
                }).catch(() => {}));
            }
            audioContextRecording = null;
        }

        recordingSilentGain = null;
        recordingSource = null;
    }
    else
    {
        // If audio source exists, interrupt its playback
        if (currentSource0) {
            currentSource0.onended = null;
            try {
                currentSource0.stop();
            } catch (e) {
            }
            currentSource0 = null;
        }
        if (currentSource1) {
            currentSource1.onended = null;
            try {
                currentSource1.stop();
            } catch (e) {
            }
            currentSource1 = null;
        }

        if (audioContextPlayback && audioContextPlayback.state !== 'closed') {
            closing.push(audioContextPlayback.close().then(() => {
            }).catch(() => {}));
        }

        masterGainNode = null;
        audioContextPlayback = null;
    }

    
    // Release all audio resources
    audioBuffers = [];
    webAudioBufferPair0 = null;
    webAudioBufferPair1 = null;
    currentAudioBufferPair = 0;
    nextScheduledTime = 0;
    isBufferPair0Ready = false;
    isBufferPair1Ready = false;
    audioLoopIteration = 0;
    isRecordingMode = false;

    return Promise.all(closing);
}

// Function handling AudioBuffer change (called from index.html)
function updateAudioBuffer(oldDuration, newDuration, ctx) {
    if (!isPlaying) return;
    if (oldDuration == newDuration) return
    
    if (isRecordingMode) {
        // Update in recording mode
        updateAudioBufferRecording(oldDuration, newDuration, ctx);
    } else {
        // Update in playback mode
        updateAudioBufferPlayback(oldDuration, newDuration, ctx);
    }
}

