/**
 * Formats text using a template with percent and digit markers.
 * 
 * Rules:
 * - %% represents a literal percent sign
 * - %1, %2, ... %9 represent subsequent arguments to be substituted
 * - Supports from 0 to 9 variables
 * 
 * @param {string} text - Text template containing markers
 * @param {...*} args - Arguments to be substituted in the template (up to 9)
 * @returns {string} Formatted text
 * 
 * @example
 * textFormat("Resolution %1 x %2 pixels", 640, 480)
 * // "Resolution 640 x 480 pixels"
 * 
 * @example
 * textFormat("Achieved %1%% of standard", 95)
 * // "Achieved 95% of standard"
 * 
 * @example
 * textFormat("This is %% of some amount")
 * // "This is % of some amount"
 */
function textFormat(text, ...args) {
  // Processing text by iterating through characters
  let result = '';
  let i = 0;
  
  while (i < text.length) {
    if (text[i] === '%' && i + 1 < text.length) {
      // Check if this is %% (literal percent)
      if (text[i + 1] === '%') {
        result += '%';
        i += 2;
        continue;
      }
      
      // Check if this is %n (where n is a digit 1-9)
      if (text[i + 1] >= '1' && text[i + 1] <= '9') {
        const index = parseInt(text[i + 1]) - 1;
        if (index < args.length) {
          result += args[index];
        }
        i += 2;
        continue;
      }
    }
    
    // Add a regular character
    result += text[i];
    i++;
  }
  
  return result;
}

// =============================================
// Message constants
// =============================================

/**
 * Error message for lack of access to microphone/camera
 */
const MSG_AUDIO_RECORDING_ERROR = 'Recording error:\n%1';

/**
 * Error message for lack of access to microphone/camera
 */
const MSG_AUDIO_PLAYBACK_ERROR = 'Playback error:\n%1';

/**
 * Error message for removing single item
 */
const MSG_ALERT_REMOVE_SINGLE = 'The list must have at least one item';

/**
 * Confirmation message for removing all files from the playlist
 */
const MSG_CONFIRM_CLEAR_PLAYLIST = 'Are you sure you want to remove all files from the playlist? Only "Live audio" item will remain.';

/**
 * Confirmation message for resetting the playlist database
 */
const MSG_CONFIRM_RESET_DATABASE = 'Are you sure you want to cleat the database? All saved files will be removed, the settings will be reset.';

/**
 * Error message template for invalid regular expression
 * %1 - error message from RegExp
 */
const MSG_ALERT_INVALID_REGEXP = 'Error: Invalid regular expression.\n%1';

/**
 * Error message for invalid sample rate value
 */
const MSG_ALERT_INVALID_SAMPLERATE = 'Error: Invalid playback sample rate value.\nEnter an integer greater than 0.';

/**
 * Error message for invalid speed factor value
 */
const MSG_ALERT_INVALID_SPEED_FACTOR = 'Error: Invalid resample factor value.\nEnter an integer different from 0.';

/**
 * Error message for invalid attributes value
 */
const MSG_ALERT_INVALID_ATTRIB = 'Error: Invalid attributes value.\nEnter a non-negative integer from 0 do 15.';

/**
 * Message about the need to click again when selecting files
 */
const MSG_ALERT_FILE_PICKER_CLICK_REQUIRED = 'File selection window requires a fresh click';

/**
 * Confirmation message for loading a folder
 */
const MSG_CONFIRM_LOAD_FOLDER = 'Do you want to load the folder instead of files?';

/**
 * Confirmation message for loading files
 */
const MSG_CONFIRM_LOAD_FILES = 'Do you want to load files?';

/**
 * Confirmation message for adding Live audio
 */
const MSG_CONFIRM_ADD_LIVE_AUDIO = 'Do you want to add Live audio?';

/**
 * Message template for failed file addition to playlist
 * %1 - file name
 * %2 - error message
 */
const MSG_ALERT_FILE_ADD_FAILED = 'Failed to add file: %1\n%2';

/**
 * Message template for failed file removal from playlist
 * %1 - file name
 * %2 - error message
 */
const MSG_ALERT_FILE_REMOVE_FAILED = 'Failed to remove file: %1\n%2';

/**
 * Message template for successful file addition to playlist
 * %1 - file name
 * %2 - number of added files
 */
const MSG_ALERT_FILE_ADD_SUCCESS = 'Successfully added %2 file(s): %1';

/**
 * Message template informing about the number of files in a folder
 * %1 - number of files
 * %2 - folder name
 */
const MSG_INFO_FOLDER_FILE_COUNT = 'Found %1 file(s) in folder %2.';

/**
 * Error message template for file loading error
 * %1 - file name
 * %2 - error message
 */
const MSG_ALERT_FILE_LOAD_ERROR = 'Error loading file: %1\n%2';

/**
 * Confirmation message template for copying parameters to all playlist positions
 * %1 - sample rate in Hz
 * %2 - speed factor
 * %3 - attributes
 */
const MSG_CONFIRM_COPY_PARAMS_TO_ALL = 'Parameters will be copied to all list position(s).\n\nPlayback sample rate: %1 Hz\nResample factor: %2\nAttributes: %3';

/**
 * Prompt message template for filtering files with a regular expression
 */
const MSG_PROMPT_FILE_FILTER_REGEXP = 'Enter a regular expression to filter files:\n' +
                                      '(Files must match the expression to be loaded)\n' +
                                      '\n' +
                                      'Examples:\n' +
                                      '- Default: all audio files (wav, flac, mp3, ogg, mp4, m4a, aac, webm)\n' +
                                      '- Test.*\\.mp3: MP3 files starting with "Test"\n' +
                                      '- .*lines.*\\.wav: WAV files containing the word "lines"';

/**
 * Prompt message template for sample rate of new files
 */
const MSG_PROMPT_SAMPLERATE_NEW_FILES = 'Playback samplerate for new files\n(Enter value in Hz, e.g. 44100, 48000 or 0 for device default samplerate)';

/**
 * Prompt message template for speed factor of new files
 */
const MSG_PROMPT_SPEED_FACTOR_NEW_FILES = 'Resample factor for new files\n(Enter an integer above 0)';

/**
 * Prompt message template for attributes of new files
 */
const MSG_PROMPT_ATTRIB_NEW_FILES = 'Attributes for new files\n' +
                                     '(Enter an integer, sum of bits:\n' +
                                     '  1 = LR-MS, 2 = L-R, 4 = L, 8 = R)\n' +
                                     '  Examples: 0 = none, 1 = LR-MS, 3 = LR-MS + L-R, 15 = all)';

/**
 * Prompt message template for changing playlist position name
 * %1 - current position name
 */
const MSG_PROMPT_CHANGE_ITEM_NAME = 'Change item name\nCurrent name: %1';

/**
 * Prompt message template for changing position sample rate
 * %1 - position name
 * %2 - current sample rate
 */
const MSG_PROMPT_CHANGE_ITEM_SAMPLERATE = 'Playback samplerate for (0 means device default samplerate): %1\nCurrent value: %2';

/**
 * Prompt message template for changing position speed factor
 * %1 - position name
 * %2 - current speed factor
 */
const MSG_PROMPT_CHANGE_ITEM_SPEED_FACTOR = 'Resample factor for: %1\nCurrent value: %2 (default: 1)\n(Enter an integer above 0)';

// Export functions for CommonJS modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { 
    textFormat,
    MSG_AUDIO_RECORDING_ERROR,
    MSG_AUDIO_PLAYBACK_ERROR,
    MSG_CONFIRM_CLEAR_PLAYLIST,
    MSG_CONFIRM_RESET_DATABASE,
    MSG_ALERT_INVALID_REGEXP,
    MSG_ALERT_INVALID_SAMPLERATE,
    MSG_ALERT_INVALID_SPEED_FACTOR,
    MSG_ALERT_INVALID_ATTRIB,
    MSG_ALERT_FILE_PICKER_CLICK_REQUIRED,
    MSG_CONFIRM_LOAD_FOLDER,
    MSG_ALERT_FILE_ADD_FAILED,
    MSG_ALERT_FILE_REMOVE_FAILED,
    MSG_ALERT_FILE_ADD_SUCCESS,
    MSG_INFO_FOLDER_FILE_COUNT,
    MSG_ALERT_FILE_LOAD_ERROR,
    MSG_CONFIRM_COPY_PARAMS_TO_ALL,
    MSG_PROMPT_FILE_FILTER_REGEXP,
    MSG_PROMPT_SAMPLERATE_NEW_FILES,
    MSG_PROMPT_SPEED_FACTOR_NEW_FILES,
    MSG_PROMPT_ATTRIB_NEW_FILES,
    MSG_PROMPT_CHANGE_ITEM_NAME,
    MSG_PROMPT_CHANGE_ITEM_SAMPLERATE,
    MSG_PROMPT_CHANGE_ITEM_SPEED_FACTOR
  };
}

// Export for ES6 modules environment
if (typeof window !== 'undefined') {
  window.textFormat = textFormat;
  window.MSG_AUDIO_PLAYBACK_ERROR = MSG_AUDIO_PLAYBACK_ERROR;
  window.MSG_AUDIO_RECORDING_ERROR = MSG_AUDIO_RECORDING_ERROR;
  window.MSG_CONFIRM_CLEAR_PLAYLIST = MSG_CONFIRM_CLEAR_PLAYLIST;
  window.MSG_CONFIRM_RESET_DATABASE = MSG_CONFIRM_RESET_DATABASE;
  window.MSG_ALERT_INVALID_REGEXP = MSG_ALERT_INVALID_REGEXP;
  window.MSG_ALERT_INVALID_SAMPLERATE = MSG_ALERT_INVALID_SAMPLERATE;
  window.MSG_ALERT_INVALID_SPEED_FACTOR = MSG_ALERT_INVALID_SPEED_FACTOR;
  window.MSG_ALERT_INVALID_ATTRIB = MSG_ALERT_INVALID_ATTRIB;
  window.MSG_ALERT_FILE_PICKER_CLICK_REQUIRED = MSG_ALERT_FILE_PICKER_CLICK_REQUIRED;
  window.MSG_CONFIRM_LOAD_FOLDER = MSG_CONFIRM_LOAD_FOLDER;
  window.MSG_CONFIRM_LOAD_FILES = MSG_CONFIRM_LOAD_FILES;
  window.MSG_CONFIRM_ADD_LIVE_AUDIO = MSG_CONFIRM_ADD_LIVE_AUDIO;
  window.MSG_ALERT_FILE_ADD_FAILED = MSG_ALERT_FILE_ADD_FAILED;
  window.MSG_ALERT_FILE_REMOVE_FAILED = MSG_ALERT_FILE_REMOVE_FAILED;
  window.MSG_ALERT_FILE_ADD_SUCCESS = MSG_ALERT_FILE_ADD_SUCCESS;
  window.MSG_INFO_FOLDER_FILE_COUNT = MSG_INFO_FOLDER_FILE_COUNT;
  window.MSG_ALERT_FILE_LOAD_ERROR = MSG_ALERT_FILE_LOAD_ERROR;
  window.MSG_CONFIRM_COPY_PARAMS_TO_ALL = MSG_CONFIRM_COPY_PARAMS_TO_ALL;
  window.MSG_PROMPT_FILE_FILTER_REGEXP = MSG_PROMPT_FILE_FILTER_REGEXP;
  window.MSG_PROMPT_SAMPLERATE_NEW_FILES = MSG_PROMPT_SAMPLERATE_NEW_FILES;
  window.MSG_PROMPT_SPEED_FACTOR_NEW_FILES = MSG_PROMPT_SPEED_FACTOR_NEW_FILES;
  window.MSG_PROMPT_ATTRIB_NEW_FILES = MSG_PROMPT_ATTRIB_NEW_FILES;
  window.MSG_PROMPT_CHANGE_ITEM_NAME = MSG_PROMPT_CHANGE_ITEM_NAME;
  window.MSG_PROMPT_CHANGE_ITEM_SAMPLERATE = MSG_PROMPT_CHANGE_ITEM_SAMPLERATE;
  window.MSG_PROMPT_CHANGE_ITEM_SPEED_FACTOR = MSG_PROMPT_CHANGE_ITEM_SPEED_FACTOR;
}
