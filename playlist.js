/**
 * Playlist Module
 * 
 * Managing playlist with audio positions and integrating with IndexedDB.
 */


/* ============================================================================
 * HIDDEN FUNCTION FOR TESTING - TWO-STAGE SAMPLE SAVE WITH LOCKING
 * ============================================================================
 * 
 * The two-stage audio sample saving mechanism supports test mode:
 * 
 * STANDARD MODE (speedFactor > 0):
 * - STAGE 1: Creating a locking entry in the database (pending flag: true)
 * - STAGE 2: Actual sample saving (audioDataL, audioDataR) overwriting the marker
 * 
 * TEST MODE (speedFactor < 0):
 * - STAGE 1: Creating a locking entry in the database (pending flag: true)
 * - STAGE 2: SKIPPED - samples are not saved to cache
 * 
 * Operating rules:
 * 1. When adding positions to the playlist, the user provides speedFactor
 * 2. If speedFactor > 0 → normal two-stage saving
 * 3. If speedFactor < 0 → only the first stage is executed (save lock)
 * 4. When generating sample arrays for playback, the absolute value 
 *    |speedFactor| is used, regardless of the sign
 * 5. In the database, the original speedFactor value is stored 
 *    (positive or negative)
 * 
 * Applications:
 * - Testing application performance with large audio files
 * - Protection against IndexedDB memory overflow
 * - Ability to playback without permanent sample storage
 * 
 * Example:
 * - speedFactor = 2 → full save, playback with factor 2
 * - speedFactor = -2 → only locking, playback with factor 2 (|−2|)
 * ============================================================================
 */

const USE_FILE_CONTENT_CACHE_MEMORY = false;
const USE_AUDIO_SAMPLES_CACHE_MEMORY = false;
const USE_AUDIO_SAMPLES_CACHE_DATABASE = true;

// Indexed key for the database
const DB_NAME = 'AudioPlaylistDB';
const DB_VERSION = 4;
const STORE_NAME = 'audioFiles';

// Key for storing global information from wasmOsci (not related to playlist position)
const GLOBAL_OSCI_INFO_KEY = '_globalOsciInfo';

// Key for storing System Panel settings (Decimate, AudioBuffer)
const SYSTEM_SETTINGS_KEY = '_systemSettings';

// Name of the object store for audio data cache (sample arrays)
const AUDIO_CACHE_STORE_NAME = 'audioSamplesCache';

// Name of the object store for file contents (ArrayBuffer)
const AUDIO_FILES_CONTENTS_STORE_NAME = 'audioFilesContents';

// Name of the object store for application settings
const SETTINGS_STORE_NAME = 'settings';

// Global playlist variables
let playlist = [];
let currentPlaylistIndex = 0;
let db = null;

/**
 * Memory dictionary storing hash and data from file.
 * The key is the file hash, the value is an object containing file data.
 * The structure preserves the order of added positions (Map in JS preserves order).
 * Maximum number of positions: 50 - when exceeded, the oldest position is removed.
 */
const FILE_CONTENT_CACHE = new Map();
const MAX_FILE_CONTENT_CACHE_SIZE = 10;

/**
 * Memory dictionary storing hash and decoded audio data (sample arrays).
 * The key is the file hash, the value is an object containing Float32Array buffers for L and R channels.
 * The structure preserves the order of added positions (Map in JS preserves order).
 * Maximum number of positions: 50 - when exceeded, the oldest position is removed.
 */
const AUDIO_SAMPLES_CACHE = new Map();
const MAX_AUDIO_SAMPLES_CACHE_SIZE = 10;

// Special name for Live audio position
const LIVE_AUDIO_NAME = 'Live audio';

// Special hash for Live audio (empty string)
const LIVE_AUDIO_HASH = '';

// Prefix for Live audio hash (for additional Live audio positions)
const LIVE_AUDIO_HASH_PREFIX = '?';

// Length of random part in Live audio hash
const LIVE_AUDIO_HASH_RANDOM_LENGTH = 10;

// Default playback speed factor
const DEFAULT_SPEED_FACTOR = 1;

// Bit weights for attributes
const ATTRIB_LR_MS = 1;   // Bit 0
const ATTRIB_L_R = 2;     // Bit 1
const ATTRIB_L = 4;       // Bit 2
const ATTRIB_R = 8;       // Bit 3

// Index for Bank selection
const BANK_INDEX = 1000000;


let lastSamplerate = 0;
let lastSpeedFactor = 1;
let lastAttrib = 0;


/**
 * Initialize IndexedDB database
 */
function initPlaylistDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = function(event) {
            reject(event.target.error);
        };

        request.onsuccess = function(event) {
            db = event.target.result;
            db.onversionchange = () => db.close();
            resolve(db);
        };

        request.onupgradeneeded = function(event) {
            const database = event.target.result;
            
            // Creating object store for audio files (metadata without content)
            if (!database.objectStoreNames.contains(STORE_NAME)) {
                const objectStore = database.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
                
                // Indexes for fast searching
                objectStore.createIndex('filename', 'filename', { unique: false });
                objectStore.createIndex('name', 'name', { unique: false });
                objectStore.createIndex('hash', 'hash', { unique: true });
            }
            
            // Creating object store for file contents (ArrayBuffer)
            // The primary key is the file hash
            if (!database.objectStoreNames.contains(AUDIO_FILES_CONTENTS_STORE_NAME)) {
                const contentsStore = database.createObjectStore(
                    AUDIO_FILES_CONTENTS_STORE_NAME, 
                    { keyPath: 'fileHash' }
                );
                
                // Index for creation date
                contentsStore.createIndex('createdAt', 'createdAt', { unique: false });
            }
            
            // Creating object store for application settings
            // The primary key is the setting name (e.g., '_playlistIndex', '_liveAudioSettings')
            if (!database.objectStoreNames.contains(SETTINGS_STORE_NAME)) {
                const settingsStore = database.createObjectStore(
                    SETTINGS_STORE_NAME, 
                    { keyPath: 'id' }
                );
                
                // Index for update date
                settingsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
            }
            
            // Creating object store for audio data cache (sample arrays)
            // The key is the file hash (wasmCalcHash), data are Float32Array buffers for L and R channels
            if (!database.objectStoreNames.contains(AUDIO_CACHE_STORE_NAME)) {
                const cacheStore = database.createObjectStore(AUDIO_CACHE_STORE_NAME, { keyPath: 'fileHash' });
                
                // Index for cache creation date
                cacheStore.createIndex('createdAt', 'createdAt', { unique: false });
            }
        };
    });
}

/**
 * Creates a default Live audio position
 * @returns {object} - Live audio position object with default parameters
 * Note: id is not set here - it will be auto-generated by IndexedDB (autoIncrement)
 * The hash is empty string (''), which is the standard for the initial Live audio position.
 */
function createDefaultLiveAudioItem(fileBank) {
    return {
        filename: LIVE_AUDIO_NAME,
        name: LIVE_AUDIO_NAME,
        hash: generateLiveAudioHash(fileBank),  // Empty string for default Live audio
        samplerate: 0,
        attrib: 0,
        speedFactor: 1,
        length: 0,
        order: 0,
        createdAt: new Date().toISOString()
    };
}

/**
 * Initialize playlist database only.
 * Full playlist initialization is performed in setBank() for the specific bank.
 */
async function initPlaylist() {
    // Initialize database
    await initPlaylistDatabase();
    
    // Reset global playlist array
    playlist = [];
    currentPlaylistIndex = 0;
}

/**
 * Saves decoded audio data (sample arrays) to cache in IndexedDB
 * and to the global memory dictionary.
 * Also updates the length attribute in file metadata and in memory.
 * @param {string} fileHash - File hash (cache key)
 * @param {Float32Array} audioDataL - Sample array for left channel
 * @param {Float32Array} audioDataR - Sample array for right channel
 * @param {number} samplerate - Sample rate
 * @param {number} speedFactor - Speed factor (positive = full save, negative = only locking stage)
 * @returns {Promise<void>}
 */
async function saveAudioSamplesToCache(fileHash, audioDataL, audioDataR, samplerate, speedFactor = 1) {
    if (USE_AUDIO_SAMPLES_CACHE_MEMORY)
    {
        // 1. Save to global memory dictionary
        // Check if hash already exists in dictionary
        if (AUDIO_SAMPLES_CACHE.has(fileHash)) {
            // Hash exists - delete existing entry (data update)
            AUDIO_SAMPLES_CACHE.delete(fileHash);
        } else {
            // Hash does not exist - check if dictionary reached maximum capacity
            if (AUDIO_SAMPLES_CACHE.size >= MAX_AUDIO_SAMPLES_CACHE_SIZE) {
                // Delete oldest position (first added)
                const oldestEntry = AUDIO_SAMPLES_CACHE.keys().next().value;
                AUDIO_SAMPLES_CACHE.delete(oldestEntry);
            }
        }
        
        // Add new position at the end of dictionary
        AUDIO_SAMPLES_CACHE.set(fileHash, {
            audioDataL: audioDataL,
            audioDataR: audioDataR,
            samplerate: samplerate,
            timestamp: Date.now()
        });
    }
    
    if (!db) return;

    const newLength = Math.min(audioDataL.length, audioDataR.length);

    // try to save to database only when there is no entry yet (no data or marker)
    const tryDb = USE_AUDIO_SAMPLES_CACHE_DATABASE && !(await cacheRecordExists(fileHash));

    // TRANSACTION 1: length + marker "trial in progress / failed"
    await new Promise((resolve, reject) => {
        const stores = tryDb ? [AUDIO_CACHE_STORE_NAME, STORE_NAME] : [STORE_NAME];
        const tx = db.transaction(stores, 'readwrite');
        const metadataStore = tx.objectStore(STORE_NAME);

        if (tryDb) {
            tx.objectStore(AUDIO_CACHE_STORE_NAME).put({
                fileHash: fileHash,
                audioDataL: null,
                audioDataR: null,
                samplerate: samplerate,
                pending: true,
                createdAt: new Date().toISOString()
            });
        }

        const getReq = metadataStore.index('hash').get(fileHash);
        getReq.onsuccess = function () {
            const metadata = getReq.result;
            if (metadata) {
                metadata.length = newLength;
                metadataStore.put(metadata).onsuccess = function () {
                    updatePlaylistLengthByHash(fileHash, newLength);
                };
            }
        };

        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('Transaction 1 aborted'));
    });

    // HIDDEN FUNCTION FOR TESTING:
    // If speedFactor < 0, we skip the second stage (actual sample saving)
    // - speedFactor > 0: full two-stage sample saving to database
    // - speedFactor < 0: only first stage (save lock), samples are not saved to cache
    // In both cases, file metadata is updated
    // With negative speedFactor, the application can play back recordings without saving samples to the database,
    // which protects against IndexedDB memory overflow while maintaining playback functionality
    if (!tryDb || speedFactor < 0) return;

    // TRANSACTION 2: actual data (overwrites marker)
    await new Promise((resolve, reject) => {
        const tx = db.transaction([AUDIO_CACHE_STORE_NAME], 'readwrite');
        try {
            tx.objectStore(AUDIO_CACHE_STORE_NAME).put({
                fileHash: fileHash,
                audioDataL: audioDataL,
                audioDataR: audioDataR,
                samplerate: samplerate,
                createdAt: new Date().toISOString()
            });
        } catch (e) { reject(e); return; }

        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error || new Error('Transaction 2 aborted'));
    });
}

function cacheRecordExists(fileHash) {
    return new Promise((resolve, reject) => {
        const r = db.transaction([AUDIO_CACHE_STORE_NAME], 'readonly')
                    .objectStore(AUDIO_CACHE_STORE_NAME).count(fileHash);
        r.onsuccess = () => resolve(r.result > 0);
        r.onerror = () => reject(r.error);
    });
}

/**
 * Updates the length attribute in the playlist array based on file hash
 * @param {string} fileHash - File hash
 * @param {number} length - New length
 * @returns {boolean} - true if found and updated, false if not found
 */
function updatePlaylistLengthByHash(fileHash, length) {
    // Find position in playlist with given hash
    const playlistIndex = playlist.findIndex(item => item.hash === fileHash);
    
    if (playlistIndex !== -1) {
        playlist[playlistIndex].length = length;
        return true;
    } else {
        return false;
    }
}

/**
 * Retrieves decoded audio data (sample arrays) from the global memory dictionary
 * or from cache in IndexedDB.
 * First checks the dictionary, and if data does not exist, reads from database and adds to dictionary.
 * @param {string} fileHash - File hash (cache key)
 * @returns {Promise<{audioDataL: Float32Array, audioDataR: Float32Array, samplerate: number}|null>}
 */
async function getAudioSamplesFromCache(fileHash) {
    if (USE_AUDIO_SAMPLES_CACHE_MEMORY)
    {
        // Check if data exists in global memory dictionary
        const cachedEntry = AUDIO_SAMPLES_CACHE.get(fileHash);
        if (cachedEntry) {
            // Data exists in dictionary - return it
            return {
                audioDataL: cachedEntry.audioDataL,
                audioDataR: cachedEntry.audioDataR,
                samplerate: cachedEntry.samplerate
            };
        }
    }

    // Data does not exist in dictionary - read from database
    return new Promise((resolve, reject) => {
        if (!USE_AUDIO_SAMPLES_CACHE_DATABASE) {
            resolve(null);
            return;
        }

        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([AUDIO_CACHE_STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(AUDIO_CACHE_STORE_NAME);
        const request = objectStore.get(fileHash);
        
        request.onsuccess = function(event) {
            const result = event.target.result;
            if (result && result.audioDataL && result.audioDataR) {
                if (USE_AUDIO_SAMPLES_CACHE_MEMORY)
                {
                    // Add data to global memory dictionary
                    // Check if dictionary reached maximum capacity
                    if (AUDIO_SAMPLES_CACHE.size >= MAX_AUDIO_SAMPLES_CACHE_SIZE) {
                        // Delete oldest position (first added)
                        const oldestEntry = AUDIO_SAMPLES_CACHE.keys().next().value;
                        AUDIO_SAMPLES_CACHE.delete(oldestEntry);
                    }
                    
                    // Add new position at the end of dictionary
                    AUDIO_SAMPLES_CACHE.set(fileHash, {
                        audioDataL: result.audioDataL,
                        audioDataR: result.audioDataR,
                        samplerate: result.samplerate,
                        timestamp: Date.now()
                    });
                }
                
                resolve({
                    audioDataL: result.audioDataL,
                    audioDataR: result.audioDataR,
                    samplerate: result.samplerate
                });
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
 * Removes audio data from cache for given file
 * @param {string} fileHash - File hash (cache key)
 * @returns {Promise<void>}
 */
async function clearAudioCacheForFile(fileHash) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([AUDIO_CACHE_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(AUDIO_CACHE_STORE_NAME);
        const request = objectStore.delete(fileHash);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Clears entire audio data cache
 * @returns {Promise<void>}
 */
async function clearAllAudioCache() {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([AUDIO_CACHE_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(AUDIO_CACHE_STORE_NAME);
        const request = objectStore.clear();
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

async function calculateFileHashLive(fileBank) {
}


/**
 * Calculates hash for file content using wasmCalcHash function
 * and updates the global memory dictionary.
 * @param {ArrayBuffer|null} fileContent - File content to calculate hash
 * @returns {string} - File hash (format: "length_crc1_crc2") or "0_0_0" for null
 */
async function calculateFileHash(fileBank, fileContent) {
    // Call wasmCalcHash function from wasmcore.js
    const hash = await wasmCalcHashBlob(fileContent);
    
    // Handle null case - return hash without dictionary update
    if (!fileContent) {
        return hash;
    }

    if (USE_FILE_CONTENT_CACHE_MEMORY) {
        // Check if hash already exists in dictionary
        if (FILE_CONTENT_CACHE.has(hash)) {
            // Hash exists - delete existing entry (data update)
            FILE_CONTENT_CACHE.delete(hash);
        } else {
            // Hash does not exist - check if dictionary reached maximum capacity
            if (FILE_CONTENT_CACHE.size >= MAX_FILE_CONTENT_CACHE_SIZE) {
                // Delete oldest position (first added)
                const oldestEntry = FILE_CONTENT_CACHE.keys().next().value;
                FILE_CONTENT_CACHE.delete(oldestEntry);
            }
        }
    
        // Add new position at the end of dictionary (key: hash, value: fileContent)
        FILE_CONTENT_CACHE.set(hash, {
            fileContent: fileContent,
            timestamp: Date.now()
        });
    }
    
    return fileBank + "_" + hash;
}


/**
 * Retrieves file content (Blob) from audioFilesContents based on hash.
 * First checks the global memory dictionary, and if no data exists,
 * reads from database and adds to dictionary.
 * @param {string} fileHash - File hash (key in audioFilesContents)
 * @returns {Promise<ArrayBuffer|null>} - File content or null if file does not exist or is Live audio
 */
function getFileBlobByHash(fileHash) {
    // For Live audio (empty hash or hash starting with '?') return null
    if (!fileHash || isLiveAudio(fileHash)) {
        return null;
    }
    
    // Check if data exists in memory dictionary
    if (USE_FILE_CONTENT_CACHE_MEMORY)
    {
        const cachedEntry = FILE_CONTENT_CACHE.get(fileHash);
        if (cachedEntry) {
            // Data exists in dictionary - return it
            return cachedEntry.fileContent;
        }
    }
    
    return new Promise((resolve, reject) => {
        const req = db.transaction([AUDIO_FILES_CONTENTS_STORE_NAME], 'readonly')
                      .objectStore(AUDIO_FILES_CONTENTS_STORE_NAME).get(fileHash);
        req.onsuccess = e => {
            const c = e.target.result && e.target.result.fileContent;
            resolve(!c ? null : (c instanceof Blob ? c : new Blob([c])));
        };
        req.onerror = e => reject(e.target.error);
    });
}


/**
 * Retrieves file content (ArrayBuffer) from audioFilesContents based on hash.
 * First checks the global memory dictionary, and if no data exists,
 * reads from database and adds to dictionary.
 * @param {string} fileHash - File hash (key in audioFilesContents)
 * @returns {Promise<ArrayBuffer|null>} - File content or null if file does not exist or is Live audio
 */
async function getFileContentByHash(fileHash) {
    // For Live audio (empty hash or hash starting with '?') return null
    if (!fileHash || isLiveAudio(fileHash)) {
        return null;
    }
    
    // Check if data exists in memory dictionary
    if (USE_FILE_CONTENT_CACHE_MEMORY)
    {
        const cachedEntry = FILE_CONTENT_CACHE.get(fileHash);
        if (cachedEntry) {
            // Data exists in dictionary - return it
            return cachedEntry.fileContent;
        }
    }
    
    // Data does not exist in dictionary - read from database
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([AUDIO_FILES_CONTENTS_STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(AUDIO_FILES_CONTENTS_STORE_NAME);
        const request = objectStore.get(fileHash);
        
        request.onsuccess = async function(event) {
            try
            {
                const result = event.target.result;
                if (result && result.fileContent) {
                    let result_fileContent = result.fileContent;
                    if (result_fileContent instanceof Blob) {
                        result_fileContent = await blobToArrayBuffer(result_fileContent);
                    }

                    if (USE_FILE_CONTENT_CACHE_MEMORY)
                    {
                        // Add hash and data to memory dictionary
                        // Check if dictionary reached maximum capacity
                        if (FILE_CONTENT_CACHE.size >= MAX_FILE_CONTENT_CACHE_SIZE) {
                            // Delete oldest position (first added)
                            const oldestEntry = FILE_CONTENT_CACHE.keys().next().value;
                            FILE_CONTENT_CACHE.delete(oldestEntry);
                        }
                        
                        // Add new position at the end of dictionary
                        FILE_CONTENT_CACHE.set(fileHash, {
                            fileContent: result_fileContent,
                            timestamp: Date.now()
                        });
                    }
                    
                    resolve(result_fileContent);
                } else {
                    resolve(null);
                }
            }
            catch (e)
            {
                reject(e);
            }
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}


let fileContentsDataL = null;
let fileContentsDataR = null;
let fileContentsIndex = -1;

async function fileContentsUnload()
{
    fileContentsIndex = -1;
}

async function fileContentsLoad()
{
    if (fileContentsIndex == currentPlaylistIndex)
    {
        return;
    }

    const item = playlist[currentPlaylistIndex];


    fileContentsDataL = null;
    fileContentsDataR = null;



    let itemAudioDataL = null;
    let itemAudioDataR = null;
    
    // For audio files (not Live audio) - try to retrieve data from cache
    if (!isLiveAudio(item.hash)) {
        const cachedData = await getAudioSamplesFromCache(item.hash);
        
        if (cachedData) {
            // Data available in cache - use it
            itemAudioDataL = cachedData.audioDataL;
            itemAudioDataR = cachedData.audioDataR;
        } else {
            // No data in cache - read and decode audio data
            
            try {
                const blob = await getFileBlobByHash(item.hash);
                if (!blob) throw new Error('No file in database');
                
                let resampleResult = await resampleReadFile(blob, item.samplerate, Math.abs(item.speedFactor));
                itemAudioDataL = resampleResult.dataL;
                itemAudioDataR = resampleResult.dataR;
                
                // Save decoded data to cache for future use
                try {
                    await saveAudioSamplesToCache(item.hash, itemAudioDataL, itemAudioDataR, resampleResult.smp, item.speedFactor);
                } catch (e) {
                    updatePlaylistLengthByHash(item.hash, Math.min(itemAudioDataL.length, itemAudioDataR.length));
                }
            }
            catch (e) {
                // In case of decoding error, itemAudioDataL and itemAudioDataR remain null
            }
        }
    }

    fileContentsDataL = itemAudioDataL;
    fileContentsDataR = itemAudioDataR;
    fileContentsIndex = currentPlaylistIndex;
}

/**
 * Updates playlist status by calling wasmSetStatusPlaylist with current position parameters
 */
async function updatePlaylistStatusMeta() {
    const item = playlist[currentPlaylistIndex];
    
    await wasmSetStatusPlaylist(
        currentPlaylistIndex + 1,
        playlist.length,
        item.name,
        item.samplerate,
        item.speedFactor,
        item.attrib + 128,
        item.length,
        item.hash,
        false,
        null,
        null,
        audioDefaultSamplerate(item.samplerate)
    );
}

async function updatePlaylistStatusLoad() {
    const item = playlist[currentPlaylistIndex];

    await wasmSetStatusPlaylist(
        currentPlaylistIndex + 1,
        playlist.length,
        item.name,
        item.samplerate,
        item.speedFactor,
        item.attrib + 64,
        item.length,
        item.hash,
        false,
        null,
        null,
        audioDefaultSamplerate(item.samplerate)
    );
}

async function updatePlaylistStatusData() {
    const item = playlist[currentPlaylistIndex];

    await wasmSetStatusPlaylist(
        currentPlaylistIndex + 1,
        playlist.length,
        item.name,
        item.samplerate,
        item.speedFactor,
        item.attrib,
        item.length,
        item.hash,
        true,
        fileContentsDataL,
        fileContentsDataR,
        audioDefaultSamplerate(item.samplerate)
    );
}

/**
 * Retrieves current playlist position
 */
function getCurrentPlaylistItem() {
    return playlist[currentPlaylistIndex];
}

/**
 * Retrieves number of positions in playlist
 */
function getPlaylistItemCount() {
    return playlist.length;
}

/**
 * Switches to the previous playlist position
 * @returns {object} - previous playlist position
 */
async function playlistPrev(ctx, autoPlay, playStateX) {
    const s = autoPlay ? playStateX : wasmCtrlPlayState;
    await waitForAudioStop();

    if (currentPlaylistIndex > 0) {
        currentPlaylistIndex--;
    }
    else {
        currentPlaylistIndex = playlist.length - 1;
    }

    await updatePlaylistStatusMeta();
    await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
    if (s > 0)
    {
        await playPrepare(s == 2);
        playHandler(playlist[currentPlaylistIndex].samplerate, playlist[currentPlaylistIndex].speedFactor, ctx);
    }

    return playlist[currentPlaylistIndex];
}

/**
 * Switches to the next playlist position
 * @returns {object} - next playlist position
 */
async function playlistNext(ctx, autoPlay, playStateX) {
    const s = autoPlay ? playStateX : wasmCtrlPlayState;
    await waitForAudioStop();
    if (currentPlaylistIndex < playlist.length - 1) {
        currentPlaylistIndex++;
    }
    else {
        currentPlaylistIndex = 0;
    }

    await updatePlaylistStatusMeta();
    await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
    if (s > 0)
    {
        await playPrepare(s == 2);
        playHandler(playlist[currentPlaylistIndex].samplerate, playlist[currentPlaylistIndex].speedFactor, ctx);
    }

    return playlist[currentPlaylistIndex];
}

/**
 * Adds new file to playlist with IndexedDB (at the end of the list)
 * After adding, changes the index to the last position
 * @param {File} file - File object selected by the user
 * @returns {Promise<object>} - Added playlist position
 */
async function playlistAdd(file) {
    return new Promise(async (resolve, reject) => {
        try {
            // Save file in IndexedDB with default parameters
            const newItem = await saveFileToIndexedDB(file.name, file, 0, 0, 1);
            
            // Add position at the end of playlist with order field
            newItem.order = playlist.length;
            playlist.push(newItem);
            
            // Change index to last position (added file)
            currentPlaylistIndex = playlist.length - 1;
            
            // Update playlist status
            await updatePlaylistStatusMeta();
            
            // Save current index for the active bank
            await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
            
            // Save playlist order in database (for new file)
            await savePlaylistOrder();
            
            resolve(newItem);
        } catch (error) {
            reject(error);
        }
    });
}

/**
 * Removes current playlist position and associated file from IndexedDB
 * @returns {Promise<boolean>} - true if removal succeeded, false otherwise
 * Note: Removal is disabled when only one position exists in the playlist
 */
async function playlistRemove() {
    // Check if only one position exists - cannot remove the last position
    if (playlist.length <= 1) {
        alert(MSG_ALERT_REMOVE_SINGLE);
        return false;
    }
    
    const currentItem = getCurrentPlaylistItem();
    
    try {
        // Remove file from IndexedDB
        await deleteFileFromIndexedDB(currentItem.id);
        
        // Remove audio data from cache for this file
        await clearAudioCacheForFile(currentItem.hash);
        
        // Remove position from playlist
        playlist.splice(currentPlaylistIndex, 1);
        
        // Adjust index - if last position was removed, switch to previous
        if (currentPlaylistIndex >= playlist.length) {
            currentPlaylistIndex = Math.max(0, playlist.length - 1);
        }
        
        // Update playlist status
        await updatePlaylistStatusMeta();
        
        // Save current index for the active bank
        await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
        
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Removes all files from playlist, leaving only the "Live audio" position
 * @returns {Promise<boolean>} - true if removal succeeded, false otherwise
 */
async function playlistClear() {
    // Confirm removal operation
    const confirmed = confirm(MSG_CONFIRM_CLEAR_PLAYLIST);
    
    if (!confirmed) {
        return false;
    }
    
    try {
        wasmAppBlocked = 1;
        wasmAppBlockedStatus = "Clearing the list";

        // Remove all files from IndexedDB
        for (const file of playlist) {
            await deleteFileFromIndexedDB(file.id);
            // Remove cache for each file
            await clearAudioCacheForFile(file.hash);
        }
        
        // Clear entire audio cache
        await clearAllAudioCache();
        
        // Reset playlist to only "Live audio"
        const defaultLiveAudio = createDefaultLiveAudioItem(ListBank);
        
        // Save default Live audio position to IndexedDB
        await saveLiveAudioToIndexedDB(defaultLiveAudio);
        
        playlist = [defaultLiveAudio];
        
        // Set index to first position (Live audio)
        currentPlaylistIndex = 0;
        
        // Update playlist status
        await updatePlaylistStatusMeta();
        
        // Save current index
        await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);

        setBank(-1, ListBank);
        
        return true;
    } catch (error) {
        return false;
    }
}

/**
 * Saves file to IndexedDB
 * Metadata is saved in audioFiles, file content in audioFilesContents
 * @param {string} filename - File name
 * @param {ArrayBuffer} data - File data
 * @param {number} samplerate - Sample rate
 * @param {number} attrib - Attributes
 * @param {number} speedFactor - Playback speed factor
 * @returns {Promise<object>} - Saved object with metadata (including data)
 */
async function saveFileToIndexedDB(filename, blob, samplerate = 0, attrib = 0, speedFactor = 1) {
    if (!(blob instanceof Blob)) {
        throw new Error('saveFileToIndexedDB: Blob/File required');
    }

    if (!db) {
        throw new Error('Database not initialized');
    }

    // Calculate file hash
    const fileHash = await calculateFileHash(ListBank, blob);

    // Generate unique ID for the current bank
    const newId = await generateIdForBank(ListBank);

    return new Promise((resolve, reject) => {
        // Transaction covering both object stores
        const transaction = db.transaction(
            [STORE_NAME, AUDIO_FILES_CONTENTS_STORE_NAME], 
            'readwrite'
        );
        
        const metadataStore = transaction.objectStore(STORE_NAME);
        const contentsStore = transaction.objectStore(AUDIO_FILES_CONTENTS_STORE_NAME);
        
        // 1. Save metadata in audioFiles with generated ID
        const metadata = {
            id: newId,
            filename: filename,
            name: filename,
            hash: fileHash,
            samplerate: samplerate,
            attrib: attrib,
            speedFactor: speedFactor,
            length: 0,
            createdAt: new Date().toISOString()
        };
        
        let metadataId = null;
        try {
            metadataStore.add(metadata).onsuccess = (e) => { metadataId = e.target.result; };
            contentsStore.put({
                fileHash: fileHash,
                fileContent: blob,
                createdAt: new Date().toISOString()
            });
        } catch (e) {
            reject(e);
            return;
        }

        transaction.oncomplete = () => { metadata.id = metadataId; resolve(metadata); };
        transaction.onabort = () => reject(transaction.error || new Error('Transaction aborted'));
        transaction.onerror = (e) => reject(e.target.error);        
    });
}

/**
 * Removes file from IndexedDB
 * Removes metadata from audioFiles and content from audioFilesContents
 * @param {number} id - File identifier
 * @returns {Promise<void>}
 */
function deleteFileFromIndexedDB(id) {
    return new Promise((resolve, reject) => {
        if (!db) {
            reject(new Error('Database not initialized'));
            return;
        }
        
        // Transaction covering both object stores
        const transaction = db.transaction(
            [STORE_NAME, AUDIO_FILES_CONTENTS_STORE_NAME], 
            'readwrite'
        );
        
        const metadataStore = transaction.objectStore(STORE_NAME);
        const contentsStore = transaction.objectStore(AUDIO_FILES_CONTENTS_STORE_NAME);
        
        // 1. First, get metadata to obtain file hash
        const getMetadataRequest = metadataStore.get(id);
        
        getMetadataRequest.onsuccess = function(event) {
            const metadata = event.target.result;
            if (!metadata) {
                resolve();
                return;
            }
            
            // 2. Remove metadata from audioFiles
            const deleteMetadataRequest = metadataStore.delete(id);
            
            // 3. Remove content from audioFilesContents by hash
            const deleteContentRequest = contentsStore.delete(metadata.hash);
            
            // Wait for success of both removals
            let metadataDeleted = false;
            let contentDeleted = false;
            
            deleteMetadataRequest.onsuccess = function() {
                metadataDeleted = true;
                if (metadataDeleted && contentDeleted) {
                    resolve();
                }
            };
            
            deleteContentRequest.onsuccess = function() {
                contentDeleted = true;
                if (metadataDeleted && contentDeleted) {
                    resolve();
                }
            };
            
            deleteMetadataRequest.onerror = function(event) {
                reject(event.target.error);
            };
            
            deleteContentRequest.onerror = function(event) {
                reject(event.target.error);
            };
        };
        
        getMetadataRequest.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Retrieves all playlist positions
 * @returns {Array<object>} - List of all positions
 */
function getAllPlaylistItems() {
    return playlist;
}

/**
 * Retrieves saved current position index for a specific bank from IndexedDB
 * @param {number} bankNumber - Bank number (0-9)
 * @returns {Promise<number|null>} - Saved index or null if no save exists
 */
function getPlaylistIndexForBank(bankNumber) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        const key = `_playlistIndex${bankNumber}`;
        const request = objectStore.get(key);
        
        request.onsuccess = function(event) {
            const result = event.target.result;
            const index = result ? result.value : null;
            resolve(index);
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Saves current position index for a specific bank to IndexedDB
 * @param {number} bankNumber - Bank number (0-9)
 * @param {number} index - Current playlist index
 * @returns {Promise<void>}
 */
function savePlaylistIndexForBank(bankNumber, index) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        
        const key = `_playlistIndex${bankNumber}`;
        const indexItem = {
            id: key,
            value: index,
            updatedAt: new Date().toISOString()
        };
        
        const request = objectStore.put(indexItem);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Generates a unique ID for a new position in the specified bank.
 * The ID is within the bank's range: [bankNumber * BANK_INDEX + 1, (bankNumber + 1) * BANK_INDEX]
 * @param {number} bankNumber - Bank number (0-9)
 * @returns {Promise<number>} - Generated unique ID
 */
async function generateIdForBank(bankNumber) {
    // Calculate the range for this bank
    const minId = bankNumber * BANK_INDEX + 1;
    const maxId = (bankNumber + 1) * BANK_INDEX;
    
    // Get the maximum ID in this bank's range
    const maxIdInBank = await getMaxIdInBank(bankNumber);
    
    // Generate new ID (max existing ID + 1)
    const newId = (maxIdInBank || minId - 1) + 1;
    
    // Ensure the ID is within the bank's range
    return Math.min(newId, maxId);
}

/**
 * Retrieves the maximum ID in the specified bank's range from IndexedDB.
 * @param {number} bankNumber - Bank number (0-9)
 * @returns {Promise<number|null>} - Maximum ID in the bank's range, or null if no positions exist
 */
async function getMaxIdInBank(bankNumber) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve(null);
            return;
        }
        
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(STORE_NAME);
        
        // Create key range for the bank
        const minId = bankNumber * BANK_INDEX + 1;
        const maxId = (bankNumber + 1) * BANK_INDEX;
        const range = IDBKeyRange.bound(minId, maxId);
        
        // Open cursor to get the last record in the range
        const request = objectStore.openCursor(range, 'prev');
        
        request.onsuccess = function(event) {
            const cursor = event.target.result;
            if (cursor) {
                // Found at least one record, return the ID of the last one
                resolve(cursor.key);
            } else {
                // No records in this bank's range
                resolve(null);
            }
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Loads playlist for a specific bank from IndexedDB.
 * Retrieves all positions within the bank's ID range.
 * @param {number} bankNumber - Bank number (0-9)
 * @returns {Promise<Array<object>>} - Array of playlist positions for the bank
 */
async function loadPlaylistForBank(bankNumber) {
    // Calculate the range for this bank
    const minId = bankNumber * BANK_INDEX + 1;
    const maxId = (bankNumber + 1) * BANK_INDEX;
    
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve([]);
            return;
        }
        
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const objectStore = transaction.objectStore(STORE_NAME);
        
        // Create key range for the bank
        const range = IDBKeyRange.bound(minId, maxId);
        
        // Open cursor to retrieve all records in the range
        const cursorRequest = objectStore.openCursor(range);
        
        const positions = [];
        
        cursorRequest.onsuccess = function(event) {
            const cursor = event.target.result;
            if (cursor) {
                // Add position to the array
                positions.push(cursor.value);
                cursor.continue();
            } else {
                // All records retrieved, sort by order field
                positions.sort((a, b) => (a.order || 0) - (b.order || 0));
                resolve(positions);
            }
        };
        
        cursorRequest.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

/**
 * Adds a default Live audio position for a specific bank if the bank is empty.
 * @param {number} bankNumber - Bank number (0-9)
 * @returns {Promise<boolean>} - true if Live audio was added, false if bank already had positions
 */
async function addDefaultLiveAudioForBank(bankNumber) {
    // Create default Live audio item for the bank
    const defaultLiveAudio = createDefaultLiveAudioItem(bankNumber);
    
    // Generate unique ID for this bank
    const newId = await generateIdForBank(bankNumber);
    defaultLiveAudio.id = newId;
    
    // Save to IndexedDB
    await saveLiveAudioToIndexedDB(defaultLiveAudio);
    
    // Add to playlist
    playlist.push(defaultLiveAudio);
    
    // Set current index to the new Live audio position
    currentPlaylistIndex = playlist.length - 1;
    
    return true;
}

/**
 * Saves Live audio position to IndexedDB
 * Live audio is saved in audioFiles like a normal file, but with empty hash
 * @param {object} liveAudioItem - Live audio position object
 * @returns {Promise<void>}
 */
async function saveLiveAudioToIndexedDB(liveAudioItem) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(STORE_NAME);
        
        const request = objectStore.put(liveAudioItem);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
    });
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
 * Retrieves saved System Panel settings from IndexedDB
 * @returns {Promise<object|null>} - Object with settings (Decimate, AudioBuffer, AudioVolume, PlaylistMode, ListBank) or null
 */
async function getSystemSettings() {
    return new Promise((resolve, reject) => {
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
                resolve({
                    decimate: result.decimate,
                    audioBuffer: result.audioBuffer,
                    audioVolume: result.audioVolume,
                    playlistMode: result.playlistMode,
                    listBank: result.listBank
                });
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
 * Saves System Panel settings to IndexedDB
 * @param {number} decimate - Decimate value
 * @param {number} audioBuffer - AudioBuffer value
 * @param {number} audioVolume - AudioVolume value (volume in %, range 0-200%)
 * @param {number} playlistMode - Playlist mode value (0, 1, 2)
 * @param {number} listBank - Bank selection value (0-9)
 * @returns {Promise<void>}
 */
async function saveSystemSettings(decimate, audioBuffer, audioVolume, playlistMode, listBank) {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([SETTINGS_STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(SETTINGS_STORE_NAME);
        
        const settingsItem = {
            id: SYSTEM_SETTINGS_KEY,
            decimate: decimate,
            audioBuffer: audioBuffer,
            audioVolume: audioVolume,
            playlistMode: playlistMode,
            listBank: listBank,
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
 * Restores System Panel settings from IndexedDB
 * Returns object with restored values or null
 * @returns {Promise<object|null>} - Object with (decimate, audioBuffer, audioVolume, playlistMode, listBank) or null
 */
async function restoreSystemSettings() {
    const settings = await getSystemSettings();
    if (settings) {
        return {
            decimate: settings.decimate,
            audioBuffer: settings.audioBuffer,
            audioVolume: settings.audioVolume,
            playlistMode: settings.playlistMode,
            listBank: settings.listBank
        };
    }
    return null;
}

/**
 * Removes entire database (reset playlist)
 * @returns {Promise<void>}
 */
function resetPlaylistDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(DB_NAME);
        
        request.onsuccess = function() {
            resolve();
        };
        
        request.onerror = function(event) {
            reject(event.target.error);
        };
        
        request.onblocked = function(event) {
        };
    });
}

/**
 * Pobiera najdłuższy wspólny prefiks ścieżki ze wszystkich plików.
 * Funkcja znajduje maksymalną długość wspólnego prefixu, który jest identyczny
 * dla wszystkich ścieżek. Wspólny prefiks może składać się z jednego lub wielu
 * elementów ścieżki rozdzielonych znakiem '/'.
 * @param {Array<File>} files - Lista plików
 * @returns {string} - Najdłuższy wspólny prefiks ścieżki (może być pusty)
 */
function getCommonPathPrefix(files) {
    if (files.length === 0) {
        return '';
    }
    
    // Pobierz pełne ścieżki od wszystkich plików
    const paths = files.map(file => file.webkitRelativePath || file.name);
    
    // Jeśli jest tylko jeden plik, cały jego prefiks (bez samej nazwy pliku) jest wspólny
    if (paths.length === 1) {
        const path = paths[0];
        // Znajdź ostatnie '/' aby oddzielić prefiks od nazwy pliku
        const lastSlashIndex = path.lastIndexOf('/');
        return lastSlashIndex > 0 ? path.substring(0, lastSlashIndex + 1) : '';
    }
    
    // Użyj pierwszej ścieżki jako bazy do porównania
    const basePath = paths[0];
    let commonPrefix = '';
    
    // Iteruj przez każdy znak pierwszej ścieżki
    for (let i = 0; i < basePath.length; i++) {
        let char = basePath[i];
        
        // Sprawdź czy ten znak występuje w tej samej pozycji we wszystkich ścieżkach
        let isCommon = true;
        for (let j = 1; j < paths.length; j++) {
            if (i >= paths[j].length || paths[j][i] !== char) {
                isCommon = false;
                break;
            }
        }
        
        if (isCommon) {
            commonPrefix += char;
        } else {
            break;
        }
    }
    
    // Jeśli znaleziono wspólny prefiks, upewnij się, że kończy się na '/'
    // Odcinając wszelkie częściowe elementy na końcu
    const lastSlashIndex = commonPrefix.lastIndexOf('/');
    if (lastSlashIndex > 0) {
        // Wróć do ostatniego '/' (włącznie) aby mieć kompletny prefiks ścieżki
        commonPrefix = commonPrefix.substring(0, lastSlashIndex + 1);
    } else if (lastSlashIndex === 0) {
        // Jeśli pierwszy znak to '/', zachowuj go
        commonPrefix = '/';
    } else {
        // Brak '/' w wspólnym prefiksie
        commonPrefix = '';
    }
    
    return commonPrefix;
}

/**
 * Usuwa wspólny prefiks ścieżki z pełnej ścieżki pliku.
 * @param {string} fullPath - Pełna ścieżka pliku
 * @param {string} commonPrefix - Wspólny prefiks ścieżki do usunięcia (kończący się '/')
 * @returns {string} - Ścieżka po usunięciu wspólnego prefiksu
 */
function removeCommonPrefixFromPath(fullPath, commonPrefix) {
    if (commonPrefix && fullPath.startsWith(commonPrefix)) {
        // Usuwa wspólny prefiks (który kończy się na '/')
        return fullPath.substring(commonPrefix.length);
    }
    return fullPath;
}

dialogSamplerateIdx = 2;
dialogSamplerate = [];
dialogSamplerate.push([  8000, 11025, 12000]);
dialogSamplerate.push([ 16000, 22050, 24000]);
dialogSamplerate.push([ 32000, 44100, 48000]);
dialogSamplerate.push([ 64000, 88200, 96000]);
dialogSamplerate.push([128000,176400,192000]);

/**
 * Pobiera od użytkownika częstotliwość próbkowania, współczynnik prędkości i atrybuty
 * dla nowo dodanych plików.
 * @returns {Promise<{samplerate: number, speedFactor: number, attrib: number}|null>} - Obiekt z wartościami lub null jeśli anulowano
 */
function getAudioSettingsDialog(header, itemName, regularExpr, defaultSamplerate, defaultFactor, defaultAttrib, defaultName) {
    return new Promise(resolve => {

        let result = null;
        const dialog = document.createElement("dialog");
        let dialog_innerHTML = "<b>" + header + "</b><br><br>";
        if (itemName)
        {
            dialog_innerHTML += MSG_AUDIOSETTINGS_PROMPT_FILENAME + "<br>";
            dialog_innerHTML += "<input class=\"dialog-text\" type=\"text\" id=\"dialogFileName\"><br>";
            dialog_innerHTML += "<br>";
        }
        if (regularExpr)
        {
            dialog_innerHTML += MSG_AUDIOSETTINGS_PROMPT_REGEXP + "<br>";
            dialog_innerHTML += "<input class=\"dialog-text\" type=\"text\" id=\"dialogFileExpr\"><br>";
            dialog_innerHTML += "<br>";
        }
        dialog_innerHTML += MSG_AUDIOSETTINGS_PROMPT_SAMPLERATE + "<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"number\" id=\"dialogSamplerate\"><br>";

        let samplerates = [];
        
        samplerates = [...samplerates, "{", "sr1", "sr2", "sr3", "}"];
        samplerates = [...samplerates, "{", "sr4", "sr5", "sr6", "}"];
        
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\">";
        for (let i = 0; i < samplerates.length; i++)
        {
            const t = samplerates[i];
            if (t === "{") dialog_innerHTML += "<tr>";
            else if (t === "}") dialog_innerHTML += "</tr>";
            else
            {
                const btnVal = t;
                dialog_innerHTML += "<td style=\"padding:0;width:33.3%\"><button class=\"dialog-btn\" id=\"" + btnVal + "\">" + btnVal + "</button></td>";
            }
        }
        dialog_innerHTML += "</table>";
        dialog_innerHTML += "<br>";


        dialog_innerHTML += MSG_AUDIOSETTINGS_PROMPT_FACTOR + "<br>";
        dialog_innerHTML += "<input class=\"dialog-text\" type=\"number\" id=\"dialogFactor\"><br>";
        dialog_innerHTML += "<br>";
        if (defaultAttrib >= 0)
        {
            dialog_innerHTML += MSG_AUDIOSETTINGS_PROMPT_ATTRIB + "<br>";
            dialog_innerHTML += "<input type=\"checkbox\" id=\"dialogAttrib0\"><label for=\"dialogAttrib0\">Mid-Side</label><br>";
            dialog_innerHTML += "<input type=\"checkbox\" id=\"dialogAttrib1\"><label for=\"dialogAttrib1\">Swap Left/Right</label><br>";
            dialog_innerHTML += "<input type=\"checkbox\" id=\"dialogAttrib2\"><label for=\"dialogAttrib2\">Invert Left</label><br>";
            dialog_innerHTML += "<input type=\"checkbox\" id=\"dialogAttrib3\"><label for=\"dialogAttrib3\">Invert Right</label><br>";
        }
        dialog_innerHTML += "<br>";
        dialog_innerHTML += "<table border=\"0\" cellpadding=\"0\" cellspacing=\"0\" width=\"100%\"><tr>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseOK\">OK</button></td>";
        dialog_innerHTML += "<td width=\"50%\"><button class=\"dialog-btn\" id=\"dialogCloseCancel\">Cancel</button></td>";
        dialog_innerHTML += "</tr></table>";
        dialog.innerHTML = dialog_innerHTML;

        dialog.querySelector("#sr1").textContent = "Default";
        dialog.querySelector("#sr2").textContent = "+";
        dialog.querySelector("#sr3").textContent = "-";
        dialog.querySelector("#sr4").textContent = dialogSamplerate[dialogSamplerateIdx][0] + "";
        dialog.querySelector("#sr5").textContent = dialogSamplerate[dialogSamplerateIdx][1] + "";
        dialog.querySelector("#sr6").textContent = dialogSamplerate[dialogSamplerateIdx][2] + "";

        dialog.querySelector("#sr1").onclick = () => {
            dialog.querySelector("#dialogSamplerate").value = "0";
        }

        dialog.querySelector("#sr2").onclick = () => {
            const temp = parseInt(dialog.querySelector("#dialogSamplerate").value, 10);
            if (temp) dialog.querySelector("#dialogSamplerate").value = Math.round(temp * 2);
            dialogSamplerateIdx++;
            if (dialogSamplerateIdx >= dialogSamplerate.length) dialogSamplerateIdx = 0;
            dialog.querySelector("#sr4").textContent = dialogSamplerate[dialogSamplerateIdx][0] + "";
            dialog.querySelector("#sr5").textContent = dialogSamplerate[dialogSamplerateIdx][1] + "";
            dialog.querySelector("#sr6").textContent = dialogSamplerate[dialogSamplerateIdx][2] + "";
        }

        dialog.querySelector("#sr3").onclick = () => {
            const temp = parseInt(dialog.querySelector("#dialogSamplerate").value, 10);
            if (temp) dialog.querySelector("#dialogSamplerate").value = Math.round(temp / 2);
            dialogSamplerateIdx--;
            if (dialogSamplerateIdx < 0) dialogSamplerateIdx = dialogSamplerate.length - 1;
            dialog.querySelector("#sr4").textContent = dialogSamplerate[dialogSamplerateIdx][0] + "";
            dialog.querySelector("#sr5").textContent = dialogSamplerate[dialogSamplerateIdx][1] + "";
            dialog.querySelector("#sr6").textContent = dialogSamplerate[dialogSamplerateIdx][2] + "";
        }

        dialog.querySelector("#sr4").onclick = () => {
            dialog.querySelector("#dialogSamplerate").value = dialogSamplerate[dialogSamplerateIdx][0] + "";
        }

        dialog.querySelector("#sr5").onclick = () => {
            dialog.querySelector("#dialogSamplerate").value = dialogSamplerate[dialogSamplerateIdx][1] + "";
        }

        dialog.querySelector("#sr6").onclick = () => {
            dialog.querySelector("#dialogSamplerate").value = dialogSamplerate[dialogSamplerateIdx][2] + "";
        }

        
        if (itemName)
        {
            dialog.querySelector("#dialogFileName").value = defaultName;
        }
        if (regularExpr)
        {
            const defaultPattern = '.*\\.(wav|flac|mp3|ogg|mp4|m4a|aac|webm)';
            dialog.querySelector("#dialogFileExpr").value = defaultPattern;
        }
        
        dialog.querySelector("#dialogSamplerate").value = defaultSamplerate;
        dialog.querySelector("#dialogFactor").value = defaultFactor;
        if (defaultAttrib >= 0)
        {
            dialog.querySelector("#dialogAttrib0").checked = (defaultAttrib & 1);
            dialog.querySelector("#dialogAttrib1").checked = (defaultAttrib & 2);
            dialog.querySelector("#dialogAttrib2").checked = (defaultAttrib & 4);
            dialog.querySelector("#dialogAttrib3").checked = (defaultAttrib & 8);
        }

        dialog.querySelector("#dialogCloseOK").onclick = () => {

            let fileName = null;
            if (itemName)
            {
                fileName = dialog.querySelector("#dialogFileName").value.trim();
                if (!(fileName))
                {
                    alert(MSG_AUDIOSETTINGS_VERIFY_FILENAME);
                    return;
                }
            }

            let fileFilter = null;
            if (regularExpr)
            {
                try {
                    fileFilter = new RegExp(dialog.querySelector("#dialogFileExpr").value, 'i');
                } catch (error) {
                    alert(textFormat(MSG_AUDIOSETTINGS_VERIFY_REGEXP, error.message));
                    return;
                }
            }
        
            const parsedSamplerate = parseInt(dialog.querySelector("#dialogSamplerate").value, 10);
            if (isNaN(parsedSamplerate) || parsedSamplerate < 0) {
                alert(MSG_AUDIOSETTINGS_VERIFY_SAMPLERATE);
                return;
            }

            const parsedSpeedFactor = parseInt(dialog.querySelector("#dialogFactor").value, 10);
            if (isNaN(parsedSpeedFactor) || parsedSpeedFactor == 0) {
                alert(MSG_AUDIOSETTINGS_VERIFY_FACTOR);
                return null;
            }

            lastSamplerate = parsedSamplerate;
            lastSpeedFactor = parsedSpeedFactor;
            
            let parsedAttrib = 0;
            if (defaultAttrib >= 0)
            {
                if (dialog.querySelector("#dialogAttrib0").checked) parsedAttrib += 1;
                if (dialog.querySelector("#dialogAttrib1").checked) parsedAttrib += 2;
                if (dialog.querySelector("#dialogAttrib2").checked) parsedAttrib += 4;
                if (dialog.querySelector("#dialogAttrib3").checked) parsedAttrib += 8;
                lastAttrib = parsedAttrib;
            }
    
            result = { samplerate: parsedSamplerate, speedFactor: parsedSpeedFactor, attrib: parsedAttrib, fileFilter: fileFilter, fileName: fileName };
            dialog.close();
        }

        dialog.querySelector("#dialogCloseCancel").onclick = () => {
            result = null;
            dialog.close();
        }

        dialog.onclose = () => {

            dialog.remove();
            resolve(result);
        };

        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

/**
 * Generates a unique hash for Live audio positions.
 * The hash consists of the prefix '?' followed by 10 random digits.
 * This allows multiple Live audio positions to exist, each with a unique hash.
 * @returns {string} - Unique hash in format "?XXXXXXXXXX" where X are random digits
 */
function generateLiveAudioHash(fileBank) {
    // Generate 10 random digits (0-9)
    const randomDigits = Math.floor(Math.random() * 10000000000)
        .toString()
        .padStart(LIVE_AUDIO_HASH_RANDOM_LENGTH, '0');
    
    return fileBank + "_" + LIVE_AUDIO_HASH_PREFIX + randomDigits;
}

/**
 * Checks if a position is a Live audio position based on its hash.
 * Live audio positions have either an empty hash or a hash starting with '?'.
 * @param {string} hash - The hash to check
 * @returns {boolean} - true if it is a Live audio position, false otherwise
 */
function isLiveAudio(hash) {
    return hash.substr(2) === LIVE_AUDIO_HASH || hash.substr(2).startsWith(LIVE_AUDIO_HASH_PREFIX);
}

/**
 * Adds a new Live audio position to the playlist.
 * Generates a unique hash and collects audio settings from the user.
 * The position is saved to IndexedDB as a regular file with special hash.
 * @returns {Promise<Array<object>|null>} - Array with one added Live audio item or null if cancelled
 */
async function addLiveAudioItem() {
    return new Promise(async (resolve, reject) => {
        try {
            // Collect audio settings from the user (samplerate, speedFactor, attrib)
            const audioSettings = await getAudioSettingsDialog(MSG_AUDIOSETTINGS_HEADER_NEWLIVE, true, false, lastSamplerate, lastSpeedFactor, lastAttrib, LIVE_AUDIO_NAME);
            
            if (audioSettings === null) {
                // User cancelled the audio settings dialog
                resolve(null);
                return;
            }

            if (audioSettings.fileName.length == 0) audioSettings.fileName = LIVE_AUDIO_NAME;
            
            // Generate unique hash for this Live audio position
            const liveAudioHash = generateLiveAudioHash(ListBank);
            
            // Create Live audio item object
            const newItem = {
                filename: audioSettings.fileName,
                name: audioSettings.fileName,
                hash: liveAudioHash,
                samplerate: audioSettings.samplerate,
                attrib: audioSettings.attrib,
                speedFactor: audioSettings.speedFactor,
                length: 0,
                order: playlist.length,
                createdAt: new Date().toISOString()
            };
            
            // Save to IndexedDB using saveLiveAudioToIndexedDB (which uses STORE_NAME)
            await saveLiveAudioToIndexedDB(newItem);
            
            // Add position at the end of the playlist
            playlist.push(newItem);
            
            // Set index to the newly added Live audio position
            currentPlaylistIndex = playlist.length - 1;
            
            // Update playlist status
            await updatePlaylistStatusMeta();
            
            // Save current index
            await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
            
            // Save playlist order in database
            await savePlaylistOrder();
            
            // Return array with the added item (consistent with other add functions)
            resolve([newItem]);
        } catch (error) {
            reject(error);
        }
    });
}


/**
 * Sortuje pliki alfabetycznie: najpierw po nazwie podfolderu, potem po nazwie pliku
 * @param {FileList} files - Lista plików z wybranego folderu
 * @returns {Array<File>} - Posortowana tablica plików
 */
function sortFilesByPathAndName(files) {
    const compare = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
    const key = text => text.normalize('NFC').toLowerCase();
    const compareText = (x, y) => compare(key(x), key(y)) || compare(x, y);
    const split = file => (file.webkitRelativePath || file.name).split('/');

    return Array.from(files).sort((a, b) => {
        const partsA = split(a);
        const partsB = split(b);
        const depth = Math.min(partsA.length, partsB.length) - 1;

        // Porównaj kolejne wspólne poziomy folderów
        for (let i = 0; i < depth; i++) {
            const result = compareText(partsA[i], partsB[i]);
            if (result !== 0) return result;
        }

        // Płytszy plik idzie pierwszy, na tym samym poziomie decyduje nazwa
        return compare(partsA.length, partsB.length) || compareText(partsA[depth], partsB[depth]);
    });
}


/**
 * Wczytuje jeden lub wiele plików i dodaje je do playlisty
 * Okno pozwala wybrać wiele plików dowolnego typu - program automatycznie
 * rozstrzyga czy plik jest poprawnym plikiem dźwiękowym podczas odczytu.
 * Pliki są sortowane alfabetycznie po nazwie pliku.
 * Po wczytaniu serii plików pozycja ustawia się na pierwszy wczytany plik.
 * Funkcję wasmSetStatusPlaylist wywołuje tylko raz po wczytaniu wszystkich plików.
 * @returns {Promise<Array<object>>} - Tablica dodanych pozycji playlisty lub null jeśli anulowano
 *
 * Wczytuje pliki z folderu wraz z podfolderami (rekurencyjnie) i dodaje je do playlisty
 * Najpierw użytkownik wybiera folder, a następnie wprowadza wyrażenie regularne
 * do filtrowania plików. Program automatycznie przeszukuje cały folder i wszystkie
 * podfoldery. Rozstrzyga czy plik jest poprawnym plikiem dźwiękowym podczas odczytu.
 * Pliki są sortowane alfabetycznie: najpierw po nazwie podfolderu, potem po nazwie pliku.
 * Nazwa pozycji to pełna ścieżka (podfolder/nazwa_pliku).
 * Po wczytaniu serii plików pozycja ustawia się na pierwszy wczytany plik. Funkcję
 * wasmSetStatusPlaylist wywołuje tylko raz po wczytaniu wszystkich plików.
 * @returns {Promise<Array<object>>} - Tablica dodanych pozycji playlisty lub null jeśli anulowano
 */
async function openFileFolderDialogAndAdd(isFolder) {
    return new Promise((resolve, reject) => {

        if (navigator.userActivation && !navigator.userActivation.isActive) {
            alert(MSG_ALERT_FILE_PICKER_CLICK_REQUIRED);
            reject(new Error(MSG_ALERT_FILE_PICKER_CLICK_REQUIRED));
            return;
        }

        // Utwórz input do wyboru plików lub folderu
        const input = document.createElement('input');
        input.type = 'file';
        if (isFolder)
        {
            input.webkitdirectory = true; // Umożliwia wybór folderu
            input.directory = true; // Standardowa właściwość dla wyboru folderu
        }
        else
        {
            input.multiple = true; // Umożliwia zaznaczenie wielu plików za jednym razem
        }

        input.oncancel = function(event) {
            wasmActionBlock(true);
            reject("cancel");
        };

        input.onchange = async function(event) {
            wasmActionBlock(true);
            const files = event.target.files;
            
            if (files.length === 0) {
                resolve(null);
                return;
            }
            
            // Po wyborze folderu, pobierz wyrażenie regularne od użytkownika
            try {
                // Pobierz ustawienia audio (częstotliwość i współczynnik prędkości)
                const audioSettings = await getAudioSettingsDialog((files.length > 1) ? MSG_AUDIOSETTINGS_HEADER_NEWDIR : MSG_AUDIOSETTINGS_HEADER_NEWFILE, files.length == 1, files.length > 1, lastSamplerate, lastSpeedFactor, lastAttrib, files[0].name);
                
                if (audioSettings === null) {
                    // Użytkownik anulował okno z ustawieniami audio
                    resolve(null);
                    return;
                }
                
                const fileFilter = audioSettings.fileFilter;
                
                try {
                    // Posortuj pliki alfabetycznie: najpierw po folderze, potem po nazwie pliku
                    const sortedFiles = sortFilesByPathAndName(files);
                    
                    // Pobierz najdłuższy wspólny prefiks ścieżki dla wszystkich plików
                    const commonPrefix = getCommonPathPrefix(sortedFiles);
                    
                    // Tablica do przechowywania wszystkich dodanych pozycji
                    const addedItems = [];
                    
                    // Usuń pliki nie spełniajace wyrażenia regularnego
                    if (sortedFiles.length > 1)
                    {
                        for (let i = sortedFiles.length - 1; i >= 0; i--) {
                            const file = sortedFiles[i];
                            const fullPath = file.webkitRelativePath || file.name;
                            if (!fileFilter.test(fullPath)) {
                                sortedFiles.splice(i, 1);
                            }
                        }
                    }
                    
                    // Przetwórz wszystkie posortowane pliki z folderu i podfolderów
                    for (let i = 0; i < sortedFiles.length; i++) {
                        const file = sortedFiles[i];
                        
                        // Pobierz pełną ścieżkę względną (folder/nazwa_pliku)
                        const fullPath = file.webkitRelativePath || file.name;
                        
                        // Usuń wspólny prefiks ścieżki z nazwy pozycji
                        let displayName = isFolder ? removeCommonPrefixFromPath(fullPath, commonPrefix) : file.name;
                        if (files.length === 1) {
                            displayName = (audioSettings.fileName.length > 0) ? audioSettings.fileName.trim() : displayName;
                        }
                        
                        // Wywołaj wasmSetStatusPlaylistAdd na początku każdej iteracji
                        // i+1 to numer iteracji (1-based), sortedFiles.length to ilość wszystkich plików
                        // Funkcja jest wywoływana również dla plików pominiętych ze względu na wyrażenie regularne
                        // Przekazuje uciętą nazwę wyświetlaną (bez wspólnego prefiksu)
                        if (typeof wasmSetStatusPlaylistAdd === 'function') {
                            wasmSetStatusPlaylistAdd(i + 1, sortedFiles.length, displayName);
                        }
                        
                        // Zapisz plik w IndexedDB z parametrami wprowadzonymi przez użytkownika
                        // Używaj nazwy wyświetlanej (bez wspólnego prefiksu) jako nazwa pozycji
                        const newItem = await saveFileToIndexedDB(
                            displayName, 
                            file, 
                            audioSettings.samplerate, 
                            audioSettings.attrib, 
                            audioSettings.speedFactor
                        );
                        
                        // Dodaj pozycję na końcu playlisty z polem order
                        newItem.order = playlist.length;
                        playlist.push(newItem);
                        
                        addedItems.push(newItem);
                    }
                    
                    // Ustaw pozycję na pierwszy wczytany plik
                    if (addedItems.length > 0)
                    {
                        currentPlaylistIndex = playlist.length - addedItems.length;
                    }
                    
                    // Wywołaj wasmSetStatusPlaylist tylko raz po wczytaniu wszystkich plików
                    await updatePlaylistStatusMeta();
                    
                    // Zapisz aktualny indeks
                    await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
                    
                    // Zapisz kolejność playlisty w bazie danych
                    await savePlaylistOrder();
                    
                    resolve(addedItems);
                } catch (error) {
                    reject(error);
                }
            } catch (error) {
                reject(error);
            }
        };
        
        wasmActionBlock(false);
        input.click();
    });
}

async function openFileFolderDialogAndAdd0() {
    await openFileFolderDialogAndAdd(false);
}

async function openFileFolderDialogAndAdd1() {
    await openFileFolderDialogAndAdd(true);
}


/**
 * Main function for handling the "Add" button - displays a dialog asking whether to add a folder.
 * Based on the response, it launches the appropriate functionality: folder loading, file loading, or Live audio.
 * Three-stage selection process:
 * 1. Ask whether to add a folder
 * 2. If cancelled, ask whether to add files
 * 3. If cancelled again, ask whether to add Live audio
 * @returns {Promise<Array<object>|null>} - Array of added playlist items or null if nothing was added
 */
async function handleAddAction() {
    return new Promise((resolve, reject) => {

        const dialog = document.createElement("dialog");
        dialog.innerHTML = `
            <span class="dialog-span">Select new item type</span><br>
            <button class="dialog-btn" id="dialogAddItemBtn1">File(s)</button><br>
            <button class="dialog-btn" id="dialogAddItemBtn2">Folder</button><br>
            <button class="dialog-btn" id="dialogAddItemBtn3">Live</button><br>
        `;

        let chosen = false;

        const choose = (action) => () => {
            chosen = true;
            dialog.close();
            action().then(resolve, reject);
        };

        dialog.querySelector("#dialogAddItemBtn1").onclick = choose(openFileFolderDialogAndAdd0);
        dialog.querySelector("#dialogAddItemBtn2").onclick = choose(openFileFolderDialogAndAdd1);
        dialog.querySelector("#dialogAddItemBtn3").onclick = choose(addLiveAudioItem);

        dialog.onclose = () => {
            dialog.remove();
            if (!chosen) resolve(null);
        };

        document.body.appendChild(dialog);
        dialog.showModal();
    });
}

/**
 * Otwiera trzy okienka prompt: zmiana nazwy pozycji, częstotliwości próbkowania i współczynnika prędkości
 * Zmiana częstotliwości próbkowania lub współczynnika prędkości powoduje czyszczenie cache dla danej pozycji
 */
async function playlistSmp() {
    const currentItem = getCurrentPlaylistItem();
    let samplerateChanged = false;
    let speedFactorChanged = false;
    const oldSamplerate = currentItem.samplerate;
    const oldSpeedFactor = currentItem.speedFactor;


    const audioSettings = await getAudioSettingsDialog(MSG_AUDIOSETTINGS_HEADER_MODIFY, true, false, currentItem.samplerate, currentItem.speedFactor, -1, currentItem.name);

    if (audioSettings === null)
    {
        return;
    }
    
    // Pierwsze okno: Zmiana nazwy pozycji
    const newname = audioSettings.fileName;
    
    // Jeśli użytkownik wprowadził zmianę nazwy (nie anulował i nazwa się różni)
    if (newname !== null && newname !== currentItem.name) {
        // Zaktualizuj nazwę bieżącej pozycji
        playlist[currentPlaylistIndex].name = newname;
        currentItem.name = newname;
    } else if (newname === null) {
        // Użytkownik anulował - wyjście bez zmian
        return;
    }
    
    // Drugie okno: Zmiana częstotliwości próbkowania
    const newValue = audioSettings.samplerate;
    
    // Jeśli użytkownik wprowadził zmianę częstotliwości (nie anulował)
    if (newValue !== null) {
        // Spróbuj przekonwertować na liczbę
        const parsedValue = parseInt(newValue, 10);
        
        // Sprawdź czy wartość jest poprawna (liczba całkowita, większa od 0)
        if (!isNaN(parsedValue) && parsedValue >= 0) {
            // Sprawdź czy częstotliwość uległa zmianie
            if (parsedValue !== oldSamplerate) {
                samplerateChanged = true;
            }
            
            // Zaktualizuj częstotliwość próbkowania bieżącej pozycji
            playlist[currentPlaylistIndex].samplerate = parsedValue;
            currentItem.samplerate = parsedValue;
        }
    }
    
    // Trzecie okno: Zmiana współczynnika prędkości odtwarzania
    const speedValue = audioSettings.speedFactor;
    
    // Jeśli użytkownik wprowadził zmianę współczynnika (nie anulował)
    if (speedValue !== null) {
        // Spróbuj przekonwertować na liczbę
        const parsedSpeed = parseInt(speedValue, 10);
        
        // UKRYTA FUNKCJA DO TESTÓW: Obsługa ujemnych wartości speedFactor
        // - speedFactor > 0: pełny dwuetapowy zapis próbek
        // - speedFactor < 0: tylko pierwszy etap (blokada zapisu próbek)
        // Sprawdź czy wartość jest poprawna (liczba całkowita, różna od 0)
        if (!isNaN(parsedSpeed) && parsedSpeed !== 0) {
            // Sprawdź czy współczynnik prędkości uległ zmianie
            if (parsedSpeed !== oldSpeedFactor) {
                speedFactorChanged = true;
            }
            
            // Zaktualizuj współczynnik prędkości bieżącej pozycji
            playlist[currentPlaylistIndex].speedFactor = parsedSpeed;
            currentItem.speedFactor = parsedSpeed;
        }
    }
    
    // Zaktualizuj status i zapisz w bazie
    await updatePlaylistStatusMeta();

    // Zapisz zmiany w IndexedDB w zależności od typu pozycji
    if (isLiveAudio(currentItem.hash)) {
        // Dla Live audio - zaktualizuj pozycję w audioFiles
        await saveLiveAudioToIndexedDB(currentItem);
    } else {
        // Dla plików audio - zaktualizuj istniejący rekord
        // Wyczyść cache
        // Należy to zrobić PRZED updatePlaylistStatus, aby wymusić ponowne dekodowanie
        await clearAudioCacheForFile(currentItem.hash);
        await updateFileInIndexedDB(currentItem.id, { 
            name: currentItem.name,
            samplerate: currentItem.samplerate,
            speedFactor: currentItem.speedFactor
        });
    }
    
    // Aktualizuj status playlisty - dekoduje dane audio (lub odczytuje z cache jeśli nie było zmian parametrów)
    await updatePlaylistStatusMeta();
}

/**
 * Przełącza atrybut LR-MS (bit o wadze 1)
 */
async function playlistToggleLR_MS() {
    const currentItem = getCurrentPlaylistItem();
    
    // Przełącz bit o wadze 1
    currentItem.attrib = currentItem.attrib ^ ATTRIB_LR_MS;
    playlist[currentPlaylistIndex].attrib = currentItem.attrib;
    
    // Aktualizuj status playlisty
    await updatePlaylistStatusData();
    
    // Zapisz zmianę w IndexedDB w zależności od typu pozycji
    if (isLiveAudio(currentItem.hash)) {
        // Dla Live audio - zaktualizuj pozycję w audioFiles
        await saveLiveAudioToIndexedDB(currentItem);
    } else {
        // Dla plików audio - zaktualizuj istniejący rekord
        await updateFileInIndexedDB(currentItem.id, { attrib: currentItem.attrib });
    }
}

/**
 * Kopiuje parametry (częstotliwość próbkowania, współczynnik prędkości, atrybuty)
 * bieżącej pozycji do wszystkich pozostałych pozycji playlisty, z wyjątkiem pozycji
 * szczególnej "Live Audio". Funkcja nie zmienia parametrów pozycji "Live Audio".
 * Zmiana częstotliwości próbkowania lub współczynnika prędkości powoduje czyszczenie cache
 * dla każdej zaktualizowanej pozycji.
 */
async function playlistCopyToAll() {
    const currentItem = getCurrentPlaylistItem();
    
    
    const audioSettings = await getAudioSettingsDialog(MSG_AUDIOSETTINGS_HEADER_FORALL, false, false, currentItem.samplerate, currentItem.speedFactor, currentItem.attrib, "");
    
    if (audioSettings === null) {
        await updatePlaylistStatusMeta();
        return;
    }
    
    // Pobierz parametry z bieżącej pozycji
    const sourceSamplerate = audioSettings.samplerate;
    const sourceSpeedFactor = audioSettings.speedFactor;
    const sourceAttrib = audioSettings.attrib;


    await updatePlaylistStatusMeta();
    const currentPlaylistIndex0 = currentPlaylistIndex;
    
    // Przetwórz wszystkie pozycje w playlistie
    for (let i = 0; i < playlist.length; i++) {
        const item = playlist[i];
        currentPlaylistIndex = i;
        await updatePlaylistStatusMeta();
        
        // Sprawdź które parametry uległy zmianie
        const samplerateChanged = (item.samplerate !== sourceSamplerate);
        const speedFactorChanged = (item.speedFactor !== sourceSpeedFactor);
        const attribChanged = (item.attrib !== sourceAttrib);
        
        // Jeśli któreś parametry się różnią, zaktualizuj pozycję
        if (samplerateChanged || speedFactorChanged || attribChanged) {
            
            // Zaktualizuj parametry pozycji w playlistie
            playlist[i].samplerate = sourceSamplerate;
            playlist[i].speedFactor = sourceSpeedFactor;
            playlist[i].attrib = sourceAttrib;
            
            // Zaktualizuj rekord w IndexedDB
            // Wyczyść cache jeśli zmieniła się częstotliwość próbkowania lub współczynnik prędkości
            const clearCache = samplerateChanged || speedFactorChanged;
            await updateFileInIndexedDB(item.id, {
                samplerate: sourceSamplerate,
                speedFactor: sourceSpeedFactor,
                attrib: sourceAttrib
            }, item.hash, clearCache);
        }
    }
    
    // Aktualizuj status playlisty po zakończeniu wszystkich zmian
    currentPlaylistIndex = currentPlaylistIndex0;
    await updatePlaylistStatusMeta();
}

/**
 * Przełącza atrybut L-R (bit o wadze 2)
 */
async function playlistToggleL_R() {
    const currentItem = getCurrentPlaylistItem();
    
    // Przełącz bit o wadze 2
    currentItem.attrib = currentItem.attrib ^ ATTRIB_L_R;
    playlist[currentPlaylistIndex].attrib = currentItem.attrib;
    
    // Aktualizuj status playlisty
    await updatePlaylistStatusData();
    
    // Zapisz zmianę w IndexedDB w zależności od typu pozycji
    if (isLiveAudio(currentItem.hash)) {
        // Dla Live audio - zaktualizuj pozycję w audioFiles
        await saveLiveAudioToIndexedDB(currentItem);
    } else {
        // Dla plików audio - zaktualizuj istniejący rekord
        await updateFileInIndexedDB(currentItem.id, { attrib: currentItem.attrib });
    }
}

/**
 * Przełącza atrybut L (bit o wadze 4)
 */
async function playlistToggleL() {
    const currentItem = getCurrentPlaylistItem();
    
    // Przełącz bit o wadze 4
    currentItem.attrib = currentItem.attrib ^ ATTRIB_L;
    playlist[currentPlaylistIndex].attrib = currentItem.attrib;
    
    // Aktualizuj status playlisty
    await updatePlaylistStatusData();
    
    // Zapisz zmianę w IndexedDB w zależności od typu pozycji
    if (isLiveAudio(currentItem.hash)) {
        // Dla Live audio - zaktualizuj pozycję w audioFiles
        await saveLiveAudioToIndexedDB(currentItem);
    } else {
        // Dla plików audio - zaktualizuj istniejący rekord
        await updateFileInIndexedDB(currentItem.id, { attrib: currentItem.attrib });
    }
}

/**
 * Zapisuje kolejność wszystkich pozycji playlisty w bazie danych
 * @returns {Promise<void>}
 */
async function savePlaylistOrder() {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const objectStore = transaction.objectStore(STORE_NAME);
        
        // Dla każdej pozycji w playlist, zaktualizuj pole order
        const updatePromises = playlist.map((item, index) => {
            return new Promise((resolveItem, rejectItem) => {
                const getRequest = objectStore.get(item.id);
                
                getRequest.onsuccess = function(event) {
                    const dbItem = event.target.result;
                    if (dbItem) {
                        // Ustaw nową pozycję w kolejności
                        dbItem.order = index;
                        
                        const putRequest = objectStore.put(dbItem);
                        
                        putRequest.onsuccess = function() {
                            resolveItem();
                        };
                        
                        putRequest.onerror = function(event) {
                            rejectItem(event.target.error);
                        };
                    } else {
                        resolveItem();
                    }
                };
                
                getRequest.onerror = function(event) {
                    rejectItem(event.target.error);
                };
            });
        });
        
        // Poczekaj aż wszystkie aktualizacje się zakończą
        Promise.all(updatePromises)
            .then(() => {
                resolve();
            })
            .catch(error => {
                reject(error);
            });
    });
}

/**
 * Moves current playlist position up by one position
 * @returns {Promise<boolean>} - true if the move succeeded, false otherwise
 */
async function playlistMoveUp() {
    // Check if there is a previous position
    if (currentPlaylistIndex === 0) {
        return false;
    }
    
    // Swap current position with the previous one
    const temp = playlist[currentPlaylistIndex];
    playlist[currentPlaylistIndex] = playlist[currentPlaylistIndex - 1];
    playlist[currentPlaylistIndex - 1] = temp;
    
    // Decrease index by 1 (position moved up)
    currentPlaylistIndex--;
    
    // Update playlist status
    await updatePlaylistStatusMeta();
    
    // Save current index
    await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
    
    // Save playlist order in database
    await savePlaylistOrder();
    
    return true;
}

/**
 * Moves current playlist position down by one position
 * @returns {Promise<boolean>} - true if the move succeeded, false otherwise
 */
async function playlistMoveDn() {
    // Check if there is a next position
    if (currentPlaylistIndex >= playlist.length - 1) {
        return false;
    }
    
    // Swap current position with the next one
    const temp = playlist[currentPlaylistIndex];
    playlist[currentPlaylistIndex] = playlist[currentPlaylistIndex + 1];
    playlist[currentPlaylistIndex + 1] = temp;
    
    // Increase index by 1 (position moved down)
    currentPlaylistIndex++;
    
    // Update playlist status
    await updatePlaylistStatusMeta();
    
    // Save current index
    await savePlaylistIndexForBank(ListBank, currentPlaylistIndex);
    
    // Save playlist order in database
    await savePlaylistOrder();
    
    return true;
}

/**
 * Przełącza atrybut R (bit o wadze 8)
 */
async function playlistToggleR() {
    const currentItem = getCurrentPlaylistItem();
    
    // Przełącz bit o wadze 8
    currentItem.attrib = currentItem.attrib ^ ATTRIB_R;
    playlist[currentPlaylistIndex].attrib = currentItem.attrib;
    
    // Aktualizuj status playlisty
    await updatePlaylistStatusData();
    
    // Zapisz zmianę w IndexedDB w zależności od typu pozycji
    if (isLiveAudio(currentItem.hash)) {
        // Dla Live audio - zaktualizuj pozycję w audioFiles
        await saveLiveAudioToIndexedDB(currentItem);
    } else {
        // Dla plików audio - zaktualizuj istniejący rekord
        await updateFileInIndexedDB(currentItem.id, { attrib: currentItem.attrib });
    }
}

/**
 * Aktualizuje plik w IndexedDB z nowymi parametrami
 * @param {number} id - Identyfikator pliku
 * @param {object} updates - Obiekt z nowymi wartościami (name, samplerate, attrib, speedFactor)
 * @param {string} fileHash - Hash pliku (wymagany jeśli aktualizacja obejmuje samplerate lub speedFactor)
 * @param {boolean} clearCacheOnChange - Flag indicating whether to clear cache when samplerate or speedFactor changes
 * @param {Blob} newFileContent - Nowa zawartość pliku (opcjonalne, jeśli plik jest zastępowany)
 * @returns {Promise<void>}
 */
async function updateFileInIndexedDB(id, updates, fileHash = null, clearCacheOnChange = false, newFileContent = null) {
    const newHash = await calculateFileHash(ListBank, newFileContent);
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }
        
        // Sprawdź czy zawartość pliku ulega zmianie
        const updateContents = newFileContent !== null;
        
        // Transakcja obejmująca oba object store (jeśli zawartość się zmienia) lub tylko audioFiles
        const stores = updateContents 
            ? [STORE_NAME, AUDIO_FILES_CONTENTS_STORE_NAME]
            : [STORE_NAME];
        
        const transaction = db.transaction(stores, 'readwrite');
        const metadataStore = transaction.objectStore(STORE_NAME);
        
        const getRequest = metadataStore.get(id);
        
        getRequest.onsuccess = function(event) {
            const item = event.target.result;
            if (item) {
                // Zapisz informację o tym które parametry uległy zmianie
                let samplerateChanged = false;
                let speedFactorChanged = false;
                const oldSamplerate = item.samplerate;
                const oldSpeedFactor = item.speedFactor;
                
                // Zaktualizuj pola
                if (updates.name !== undefined) {
                    item.name = updates.name;
                }
                if (updates.samplerate !== undefined) {
                    item.samplerate = updates.samplerate;
                    if (updates.samplerate !== oldSamplerate) {
                        samplerateChanged = true;
                    }
                }
                if (updates.attrib !== undefined) {
                    item.attrib = updates.attrib;
                }
                if (updates.speedFactor !== undefined) {
                    item.speedFactor = updates.speedFactor;
                    if (updates.speedFactor !== oldSpeedFactor) {
                        speedFactorChanged = true;
                    }
                }
                
                // Zapisz zaktualizowany obiekt metadanych
                const updateMetadataRequest = metadataStore.put(item);
                
                updateMetadataRequest.onsuccess = async function() {
                    // Jeśli zawartość pliku się zmienia, zaktualizuj audioFilesContents
                    if (updateContents && newFileContent) {
                        const contentsStore = transaction.objectStore(AUDIO_FILES_CONTENTS_STORE_NAME);
                        
                        const updatedContent = {
                            fileHash: newHash,
                            fileContent: newFileContent,
                            createdAt: new Date().toISOString()
                        };
                        
                        const updateContentRequest = contentsStore.put(updatedContent);
                        
                        updateContentRequest.onsuccess = function() {
                            // Jeśli zmieniła się częstotliwość próbkowania lub współczynnik prędkości
                            // i flaga clearCacheOnChange jest ustawiona, wyczyść cache dla tego pliku
                            if (clearCacheOnChange && newHash && (samplerateChanged || speedFactorChanged)) {
                                clearAudioCacheForFile(newHash);
                            }
                            resolve();
                        };
                        
                        updateContentRequest.onerror = function(event) {
                            reject(event.target.error);
                        };
                    } else {
                        // Jeśli zmieniła się częstotliwość próbkowania lub współczynnik prędkości
                        // i flaga clearCacheOnChange jest ustawiona, wyczyść cache dla tego pliku
                        if (clearCacheOnChange && fileHash && (samplerateChanged || speedFactorChanged)) {
                            clearAudioCacheForFile(fileHash);
                        }
                        resolve();
                    }
                };
                
                updateMetadataRequest.onerror = function(event) {
                    reject(event.target.error);
                };
            } else {
                resolve();
            }
        };
        
        getRequest.onerror = function(event) {
            reject(event.target.error);
        };
    });
}

async function playPrepare(reverse)
{
    const item = getCurrentPlaylistItem();
    await updatePlaylistStatusLoad();
    await fileContentsLoad();
    await updatePlaylistStatusData();
    wasmCtrlPlay(item.samplerate, reverse);
}

// Funkcja pomocnicza do czekania na pełne zatrzymanie audio
async function waitForAudioStop() {
    if (isPlaying || isAudioLoopActive) {
        // Uruchom stopHandler natychmiast
        wasmCtrlStop();
        await stopHandler();
        await updatePlaylistStatusMeta();
        await fileContentsUnload();
    }
}




async function blobToArrayBuffer(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsArrayBuffer(blob);
    });
}


/**
 * Sets the active bank and loads the corresponding playlist.
 * This function is called on application startup (bankOld = -1) and when switching banks.
 * It handles:
 * - Saving the current bank state (if not startup)
 * - Loading the playlist for the new bank
 * - Adding default Live audio if the bank is empty
 * - Restoring the playlist index for the new bank
 * @param {number} bankOld - Previous bank number (-1 for startup)
 * @param {number} bankNew - New bank number (0-9)
 * @returns {Promise<void>}
 */
async function setBank(bankOld, bankNew) {
    // Validate bankNew is within valid range
    if (bankNew < 0 || bankNew > 9) {
        console.error("Invalid bank number:", bankNew);
        return;
    }
    
    // 1. Save current bank state (if not startup)
    if (bankOld !== -1 && playlist.length > 0) {
        await savePlaylistIndexForBank(bankOld, currentPlaylistIndex);
        await savePlaylistOrder();
    }
    
    // 2. Load playlist for the new bank
    playlist = await loadPlaylistForBank(bankNew);
    
    // 3. Check if bank has positions
    const hasPositions = playlist.length > 0;
    
    // 4. If bank is empty, add default Live audio
    if (!hasPositions) {
        await addDefaultLiveAudioForBank(bankNew);
    }
    
    // 5. Restore saved playlist index for the new bank
    const savedIndex = await getPlaylistIndexForBank(bankNew);
    if (savedIndex !== null && savedIndex < playlist.length) {
        currentPlaylistIndex = savedIndex;
    } else {
        // Set to first position if no saved index or index out of range
        currentPlaylistIndex = playlist.length > 0 ? 0 : 0;
    }
    
    // 6. Update global ListBank variable
    ListBank = bankNew;
    
    // 7. Update playlist status in UI
    await updatePlaylistStatusMeta();
}

