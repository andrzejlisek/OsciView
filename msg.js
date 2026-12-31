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

const MSG_AUDIOSETTINGS_HEADER_MODIFY = "Item parameters";
const MSG_AUDIOSETTINGS_HEADER_FORALL = "Parameters for all items";
const MSG_AUDIOSETTINGS_HEADER_NEWFILE = "Add one file";
const MSG_AUDIOSETTINGS_HEADER_NEWDIR = "Add several files";
const MSG_AUDIOSETTINGS_HEADER_NEWLIVE = "Add live audio";

const MSG_AUDIOSETTINGS_PROMPT_FILENAME = "Item name.";
const MSG_AUDIOSETTINGS_PROMPT_REGEXP = 'Enter a regular expression to filter files:<br>' +
                                      'Examples:<br>' +
                                      '- Default: all audio files (wav, flac, mp3, ogg, mp4, m4a, aac, webm)<br>' +
                                      '- Test.*\\.mp3: MP3 files starting with "Test"<br>' +
                                      '- .*lines.*\\.wav: WAV files containing the word "lines"';
const MSG_AUDIOSETTINGS_PROMPT_SAMPLERATE = "Playback samplerate<br>Enter value in Hz, e.g. 44100, 48000 or 0 for device default samplerate";
const MSG_AUDIOSETTINGS_PROMPT_FACTOR = "Downsample factor\nEnter an integer greater than 0";
const MSG_AUDIOSETTINGS_PROMPT_ATTRIB = "Display attributes";
const MSG_AUDIOSETTINGS_PROMPT_RESAMPLE_ALGORITHM = "Downsample algorithm";
const MSG_AUDIOSETTINGS_PROMPT_RESAMPLE_BUFFER = "Eliminating queue size";

const MSG_AUDIOSETTINGS_VERIFY_FILENAME = "Item name cannot be blank.";
const MSG_AUDIOSETTINGS_VERIFY_REGEXP = "Invalid regular expression %1.";
const MSG_AUDIOSETTINGS_VERIFY_SAMPLERATE = "Invalid playback sample rate value.\nEnter an integer greater than 0.";
const MSG_AUDIOSETTINGS_VERIFY_FACTOR = "Invalid downsample factor value.\nEnter an integer greater than 0.";


const MSG_AUDIO_RECORDING_ERROR = 'Recording error:\n%1';
const MSG_AUDIO_PLAYBACK_ERROR = 'Playback error:\n%1';
const MSG_ALERT_REMOVE_SINGLE = 'The list must have at least one item';
const MSG_CONFIRM_CLEAR_PLAYLIST = 'Are you sure you want to remove all files from the playlist? Only "Live audio" item will remain.';
const MSG_CONFIRM_RESET_DATABASE = 'Are you sure you want to cleat the database? All saved files will be removed, the settings will be reset.';

const MSG_ALERT_FILE_PICKER_CLICK_REQUIRED = 'File selection window requires a fresh click';

