#include <emscripten.h>
#include <cmath>
#include <string>
#include <cstdio>
#include <cstdlib>
#include <vector>
#include <algorithm>

#include "srgb.cpp"
#include "audiodata.h"

#include "vectrex_e6809.h"
#include "vectrex_vecx.h"
#include "vectrex_osint.h"
#include "vectrex_e8910.h"


constexpr bool debugTestWaveform = false;
constexpr bool debugPaintImage1 = true;
constexpr bool debugPaintImage2 = true;

static AudioData audioData_;

static bool scopeUseBoundsClear = true;

static int debugCounter1 = 0;
static int debugCounter2 = 0;
static int debugCounter3 = 0;

static int screenW = 1;
static int screenH = 1;
static int screenX = 0;
static int screenY = 0;
static int screenS = 1;

static float * screenData = nullptr;
static unsigned char * screenDataRowPattern = nullptr;
static int screenDataWindow = 1;
static int screenDataWindowScreenS = 1;
static int screenDataWindowNewIdx = 0;
static int screenDataWindowOldIdx = 0;
static float * screenDataWindowNewPtr = 0;
static float * screenDataWindowOldPtr = 0;

#include "paint.cpp"


static int seekSamples1 = 128;
static int seekSamples2 = 2048;
static int seekSamples3 = 32768;
static int seekSamples4 = 524288;
static int seekSamples1Bits = 7;

static float osciFactor = 1000;

// Size - amplify
static int osciAmplify = 950;
static float osciAmplify_ = 0;

// Size - aspect ratio
static int osciAspect = 1000;
static float osciAspect_ = 0;

// Horizontal size
static float osciH__ = 0;
static float osciH__2 = 0;

// Vertical size
static float osciV__ = 0;
static float osciV__2 = 0;

// Levels
static int osciLB = 0;
static float osciLB_ = 0;
static int osciLW = 1000;
static float osciLW_ = 0;

constexpr float osciLevelRange = 65535.0f;
static float osciLevelScale = 1.0f;
static float osciLevelOffset = 0.0f;

constexpr float osciThresholdValueMin = 0.0000001f;
constexpr float osciThresholdValueMax = 0.01f;
float osciThreshold = 0.000001f;

// Time base
static int osciTimeBase = 0;
static std::vector<float> osciTimeBaseVals;
static int osciTimeBaseMinElement = 0;
std::vector<float> tickDecayVector;


// Dimming time
static int osciT = 5000;
static float osciT_ = 0;
static float osciT__ = 0;
constexpr float osciPauseMaximumIntensity = 0.0001f;
static int osciPauseDurations = 1;

// Value change step
static int osciS = 100;
static float osciS_ = 0;

static int osciF = 1;
static int osciW = 1;
static int osciP = 5;
static int osciP_ = 1024;
static int osciP__ = 1024;

static std::string statusText;

constexpr int audioHashL = 1000;
static char audioHash[1000];
static int audioLength = 0;
static int audioPos = -1;
constexpr int audioLengthChunksRecord = 64;
#define audioPosAlign(x) ((((x) + (seekSamples1 >> 1)) >> seekSamples1Bits) << seekSamples1Bits)
#define audioPosAlignUnit seekSamples1

constexpr int audioStateStop = 0;
constexpr int audioStatePauseFwd = 1;
constexpr int audioStatePauseRev = 2;
constexpr int audioStatePlayFwd = 3;
constexpr int audioStatePlayRev = 4;
int audioState = audioStateStop;



static char osciParams[1000];

static int playSamplerate = 0;
static bool playAttribMidSize = 0;
static bool playAttribSwapChannels = 0;
static bool playAttribInvertL = 0;
static bool playAttribInvertR = 0;
static float osciInvL = 1.0f;
static float osciInvR = 1.0f;



static int tickDecayBoundXmin = 0;
static int tickDecayBoundXmax = 0;
static int tickDecayBoundYmin = 0;
static int tickDecayBoundYmax = 0;

static int playlistStop = false;
static int playlistBank = -1;



unsigned int color0R = 0;
unsigned int color0G = 0;
unsigned int color0B = 0;
unsigned int color0Calc = 16800000;
unsigned int color1R = 255;
unsigned int color1G = 255;
unsigned int color1B = 255;
unsigned int color1Calc = 16800000;
unsigned char colorValueToByteR[65536];
unsigned char colorValueToByteG[65536];
unsigned char colorValueToByteB[65536];




static bool vectrexIsGame = false;
static int vectrexSampleFactor = 1;
static int vectrexProcessFactor = 1;
resample vectrexRS;
unsigned char vectrexMemoGame[32768];
unsigned char vectrexMemoBios[8192];
int vectrexMemoGameL = 0;



void setDisplayTime1(char * str, int offset, int timeInSeconds)
{
    int minutes = timeInSeconds / 60;
    int seconds = timeInSeconds % 60;
    
    int minDigit = minutes % 10;
    int secTens = seconds / 10;
    int secDigit = seconds % 10;
    
    str[offset + 0] = minDigit + '0';
    str[offset + 2] = secTens + '0';
    str[offset + 3] = secDigit + '0';
}

void setDisplayTime2(char * str, int offset, int timeInSeconds)
{
    int minutes = timeInSeconds / 60;
    int seconds = timeInSeconds % 60;
    
    int minTens = minutes / 10;
    int minDigit = minutes % 10;
    int secTens = seconds / 10;
    int secDigit = seconds % 10;
    
    str[offset + 0] = minTens + '0';
    str[offset + 1] = minDigit + '0';
    str[offset + 3] = secTens + '0';
    str[offset + 4] = secDigit + '0';
}










void resizePrepareScreen()
{
    if (screenData != nullptr)
    {
        free(screenData);
        free(screenDataRowPattern);
    }
    screenData = (float *)calloc(screenS * screenDataWindow, sizeof(float));
    screenDataRowPattern = (unsigned char *)calloc(screenW * 4, sizeof(unsigned char));
    int i_ = 0;
    for (int i = 0; i < screenW; i++)
    {
        screenDataRowPattern[i_ + 0] = color0R;
        screenDataRowPattern[i_ + 1] = color0G;
        screenDataRowPattern[i_ + 2] = color0B;
        screenDataRowPattern[i_ + 3] = 255;
        i_ += 4;
    }
    if (screenDataWindow > 1)
    {
        screenDataWindowNewIdx = 1;
        screenDataWindowOldIdx = 0;
        screenDataWindowNewPtr = screenData + screenS;
        screenDataWindowOldPtr = screenData;
    }
    else
    {
        screenDataWindowNewIdx = 0;
        screenDataWindowOldIdx = 0;
        screenDataWindowNewPtr = screenData;
        screenDataWindowOldPtr = screenData;
    }
}

int osciUpdateParamsDuration = 65536;

void osciUpdateParams()
{
    osciAmplify_ = static_cast<float>(osciAmplify) / osciFactor;
    osciAspect_ = static_cast<float>(osciAspect) / osciFactor;
    osciT_ = static_cast<float>(osciT) / osciFactor;
    osciS_ = static_cast<float>(osciS) / osciFactor;

    osciLB_ = static_cast<float>(osciLB) / osciFactor;
    osciLW_ = static_cast<float>(osciLW) / osciFactor;


    if (osciAspect_ > 0)
    {
        osciH__ = osciAmplify_ * osciAspect_ * std::min(static_cast<float>(screenX) / osciAspect_, static_cast<float>(screenY));
        osciV__ = osciAmplify_ * (-1.0f)     * std::min(static_cast<float>(screenX) / osciAspect_, static_cast<float>(screenY));
    }
    else
    {
        osciH__ = 0;
        osciV__ = osciAmplify_ * (-1.0f)     * static_cast<float>(screenY);
    }
    osciH__2 = osciH__ * 0.5f;
    osciV__2 = osciV__ * 0.5f;

    bool newBounds = false;
    int tickDecayBoundXmin_ = tickDecayBoundXmin;
    int tickDecayBoundXmax_ = tickDecayBoundXmax;
    int tickDecayBoundYmin_ = tickDecayBoundYmin;
    int tickDecayBoundYmax_ = tickDecayBoundYmax;

    int boundMargin = osciF >> 1;
    tickDecayBoundXmin = screenX - static_cast<int>(std::ceil(std::abs(osciH__))) - boundMargin;
    tickDecayBoundXmax = screenX + static_cast<int>(std::ceil(std::abs(osciH__))) + boundMargin;
    tickDecayBoundYmin = screenY - static_cast<int>(std::ceil(std::abs(osciV__))) - boundMargin;
    tickDecayBoundYmax = screenY + static_cast<int>(std::ceil(std::abs(osciV__))) + boundMargin;
    tickDecayBoundXmin = std::max(tickDecayBoundXmin, 0);
    tickDecayBoundXmax = std::min(tickDecayBoundXmax, screenW - 1);
    tickDecayBoundYmin = std::max(tickDecayBoundYmin, 0);
    tickDecayBoundYmax = std::min(tickDecayBoundYmax, screenH - 1);

    if (tickDecayBoundXmin != tickDecayBoundXmin_) newBounds = true;
    if (tickDecayBoundXmax != tickDecayBoundXmax_) newBounds = true;
    if (tickDecayBoundYmin != tickDecayBoundYmin_) newBounds = true;
    if (tickDecayBoundYmax != tickDecayBoundYmax_) newBounds = true;

    const float lo = std::floor(osciLB_ * osciLevelRange * static_cast<float>(osciW));
    const float hi = std::floor(osciLW_ * osciLevelRange * static_cast<float>(osciW));

    if (hi > lo)
    {
        osciLevelScale = osciLevelRange / (hi - lo);
        osciLevelOffset = -lo * osciLevelScale + 0.5f;
    }
    else
    {
        osciLevelScale  = 1e9f;
        osciLevelOffset = -((lo + hi) / 2.0f + 0.5f) * osciLevelScale;
    }

    osciThreshold = osciThresholdValueMax;
    if (osciLevelScale > 1.0f)
    {
        osciThreshold = osciThresholdValueMax / osciLevelScale;
    }
    if (osciThreshold < osciThresholdValueMin)
    {
        osciThreshold = osciThresholdValueMin;
    }


    if (playAttribSwapChannels)
    {
        osciInvL = playAttribInvertR ? -1.0f : 1.0f;
        osciInvR = playAttribInvertL ? -1.0f : 1.0f;
    }
    else
    {
        osciInvL = playAttribInvertL ? -1.0f : 1.0f;
        osciInvR = playAttribInvertR ? -1.0f : 1.0f;
    }

    osciP_ = 32 << osciP;
    osciP__ = osciP_;
    if (osciP__ > osciUpdateParamsDuration)
    {
        osciP__ = osciUpdateParamsDuration;
    }
    if ((playSamplerate > 0) && (osciT_ > 0.0f))
    {
        float stepTime = static_cast<float>(osciP__) / static_cast<float>(playSamplerate * vectrexSampleFactor);
        osciT__ = exp(0 - stepTime * 1000.0f / osciT_);
        tickDecayVector.resize(osciP__);
        for (int i = 0; i < osciP__; i++)
        {
            tickDecayVector[i] = 65535.0f * exp(-i * 1000.0f / (playSamplerate * vectrexSampleFactor * osciT_));
        }
    }
    else
    {
        osciT__ = 0.0f;
        tickDecayVector.assign(osciP__, 0.0f);
        tickDecayVector[0] = 65535.0f;
    }

    osciPauseDurations = osciT__ > 0 ? static_cast<int>(std::ceil(std::log(osciPauseMaximumIntensity) / std::log(osciT__))) : 1;
    int osciPauseWinDuration = (osciP__ * osciW) / osciUpdateParamsDuration;
    if (osciPauseDurations < 1) osciPauseDurations = 1;
    osciPauseDurations += osciPauseWinDuration;


    if (osciTimeBase != 0)
    {
        osciTimeBaseVals.assign(osciUpdateParamsDuration, -1.0f);
        osciTimeBaseMinElement = 0;

        int osciTimeBase_ = osciTimeBase > 0 ? osciTimeBase : 0 - osciTimeBase;
        
        if (osciTimeBase_ >= 1)
        {
            float fraction = 1.0f - (1.0f / std::pow(2.0f, static_cast<float>(osciTimeBase_ - 1)));
            osciTimeBaseMinElement = static_cast<int>(std::floor(osciUpdateParamsDuration * fraction));
        }
        else
        {
            osciTimeBaseMinElement = 0;
        }
        
        for (int i = osciTimeBaseMinElement; i < osciUpdateParamsDuration; i++)
        {
            int fillCount = osciUpdateParamsDuration >> (osciTimeBase_ - 1);
            int fillIndex = i - osciTimeBaseMinElement;
            
            if (fillCount > 1)
            {
                osciTimeBaseVals[i] = -1.0f + 2.0f * static_cast<float>(fillIndex) / static_cast<float>(fillCount - 1);
            }
            else
            {
                osciTimeBaseVals[i] = 1.0f;
            }
        }
    }


    int color0Calc_ = color0R * 65536 + color0G * 256 + color0B;
    int color1Calc_ = color1R * 65536 + color1G * 256 + color1B;

    if ((color0Calc != color0Calc_) || (color1Calc != color1Calc_))
    {
        color0Calc = color0Calc_;
        color1Calc = color1Calc_;
        int color0R_ = srgbByteToValueLUT[color0R];
        int color0G_ = srgbByteToValueLUT[color0G];
        int color0B_ = srgbByteToValueLUT[color0B];
        int color1R_ = srgbByteToValueLUT[color1R];
        int color1G_ = srgbByteToValueLUT[color1G];
        int color1B_ = srgbByteToValueLUT[color1B];
        for (int i = 0; i < 65536; i++)
        {
            long long tempR = static_cast<long long>(i) * static_cast<long long>(color1R_ - color0R_) / 65535LL + static_cast<long long>(color0R_);
            long long tempG = static_cast<long long>(i) * static_cast<long long>(color1G_ - color0G_) / 65535LL + static_cast<long long>(color0G_);
            long long tempB = static_cast<long long>(i) * static_cast<long long>(color1B_ - color0B_) / 65535LL + static_cast<long long>(color0B_);
            colorValueToByteR[i] = srgbValueToByteLUT[std::clamp(static_cast<int>(tempR), 0, 65535)];
            colorValueToByteG[i] = srgbValueToByteLUT[std::clamp(static_cast<int>(tempG), 0, 65535)];
            colorValueToByteB[i] = srgbValueToByteLUT[std::clamp(static_cast<int>(tempB), 0, 65535)];
        }
        screenDataWindow = osciW + 1;
    }


    screenDataWindowScreenS = osciW * screenS;
    if (screenDataWindow != osciW)
    {
        screenDataWindow = osciW;
        resizePrepareScreen();
    }
    if (newBounds)
    {
        memset(screenData, 0, screenS * screenDataWindow * sizeof(float));
    }
    scopeUseBoundsClear = true;

    paintPrepare(osciF, screenX, screenY);
}





constexpr int statusBarSize = 1000;
int statusBarNumber = 0;
static char statusBar[6][1000];
bool statusBarActive = true;

int statusBarTimeOffset = 0;
bool statusBarTime10Mins = false;


int pt0X = 0;
int pt0Y = 0;
int pt1X = 0;
int pt1Y = 0;



static float *dataZ_R = nullptr;
static float *dataZ_G = nullptr;
static float *dataZ_B = nullptr;


extern "C"
{
    void gameMemo(unsigned char * data, int dataL)
    {
        vectrexSampleFactor = 1;
        vectrexProcessFactor = 1;

        if (dataL > 0)
        {
            vectrexMemoGameL = dataL;
            memcpy(vectrexMemoGame, data, dataL);
        }
        if (dataL < 0)
        {
            memset(vectrexMemoBios, 0, 8192);
            memcpy(vectrexMemoBios, data, 0 - dataL);
        }
    }

    int audioLoadData(int pos, float * chunkL, float * chunkR)
    {
        if (pos < 0)
        {
            return (audioLengthChunks - audioLength) / 2;
        }
        if (pos >= 1)
        {
            audioData_.audioDataPutChunk(pos - 1, chunkL, chunkR);
            if (debugTestWaveform)
            {
                audioData_.audioDataGenerateTest(pos - 1, chunkL, chunkR);
            }
            return 0;
        }
        return 0;
    }

    static inline void tickPosFwdLoop(int duration, int loop)
    {
        while (loop != 0)
        {
            audioPos += duration;
            if (audioPos >= (audioLengthChunks - audioChunkSize))
            {
                audioPos = audioPos - audioLengthChunks + audioChunkSize;
                audioPos = audioPosAlign(audioPos);
            }
            loop--;
        }
    }

    static inline bool tickPosFwd(int duration, bool clamp)
    {
        audioPos += duration;
        if (audioPos >= (audioLengthChunks - audioChunkSize))
        {
            if (clamp)
            {
                audioPos = audioLengthChunks - audioChunkSize - audioPosAlignUnit;
            }
            else
            {
                audioPos = audioPos - audioLengthChunks + audioChunkSize;
            }
            audioPos = audioPosAlign(audioPos);
            return true;
        }
        return false;
    }

    static inline void tickPosRevLoop(int duration, int loop)
    {
        while (loop != 0)
        {
            audioPos -= duration;
            if (audioPos < audioChunkSize)
            {
                audioPos = audioPos + audioLengthChunks - audioChunkSize;
                audioPos = audioPosAlign(audioPos);
            }
            loop--;
        }
    }

    static inline bool tickPosRev(int duration, bool clamp)
    {
        audioPos -= duration;
        if (audioPos < audioChunkSize)
        {
            if (clamp)
            {
                audioPos = audioChunkSize;
            }
            else
            {
                audioPos = audioPos + audioLengthChunks - audioChunkSize;
            }
            audioPos = audioPosAlign(audioPos);
            return true;
        }
        return false;
    }


    void audioControlPlay(int reverse0)
    {
        int reverse = reverse0 & 1;
        if (reverse0 & 2)
        {
            vectrexIsGame = true;
            vectrexRS.prepare(vectrexSampleFactor, 0, 10);
            
            if (audioState == audioStateStop)
            {
                int audioPeriod = (int)(((double)(vectrexProcessFactor * vectrexSampleFactor * playSamplerate) / (46875.0)) + 0.5);
                vectrex::setSampleDecimate(vectrexProcessFactor, audioPeriod);
                vectrex::r.prepare(vectrexProcessFactor, 0, 0);
                vectrex::setDrift(0, 0);
                vectrex::e8910_init_sound();

                memcpy(vectrex::rom, vectrexMemoBios, 8192);
                
                for (int i = 0; i < vectrexMemoGameL; i++)
                {
                    vectrex::set_cart(i, vectrexMemoGame[i]);
                }
                vectrex::set_cartSize(vectrexMemoGameL);

                
                vectrex::vecx_reset();
            }
        }
        else
        {
            vectrexIsGame = false;
            vectrexSampleFactor = 1;
        }
        switch (audioState)
        {
            case audioStateStop:
                audioPos = -1;
                if (reverse && (audioLength > 0))
                {
                    audioPos = audioLengthChunks - audioChunkSize;
                    audioState = audioStatePlayRev;
                }
                else
                {
                    audioPos = audioChunkSize;
                    audioState = audioStatePlayFwd;
                }
                osciUpdateParamsDuration = 65536;
                break;
            case audioStatePauseFwd:
            case audioStatePauseRev:
                if (reverse && (audioLength > 0))
                {
                    audioState = audioStatePlayRev;
                }
                else
                {
                    audioState = audioStatePlayFwd;
                }
                break;
            case audioStatePlayFwd:
                if (reverse && (audioLength > 0))
                {
                    audioState = audioStatePauseRev;
                }
                else
                {
                    audioState = audioStatePauseFwd;
                }
                break;
            case audioStatePlayRev:
                if (reverse && (audioLength > 0))
                {
                    audioState = audioStatePauseRev;
                }
                else
                {
                    audioState = audioStatePauseFwd;
                }
                break;
        }
    }

    void audioControlStop()
    {
        resizePrepareScreen();
        audioState = audioStateStop;
        audioPos = -1;
        vectrexIsGame = false;
    }

    void audioControlSeek(int op, int val)
    {
        if (vectrexIsGame)
        {
            return;
        }
        bool isPlaying = ((audioState == audioStatePlayFwd)  || (audioState == audioStatePlayRev));
        bool isPaused  = ((audioState == audioStatePauseFwd) || (audioState == audioStatePauseRev));
        switch (op)
        {
            case 0:
                audioPos = static_cast<int>((static_cast<long long>(val) * static_cast<long long>(audioLengthChunks)) / 1000LL);
                audioPos = audioPosAlign(audioPos);
                break;
            case -1:
                if (isPaused)  tickPosRev(seekSamples1, true);
                if (isPlaying) tickPosRev(seekSamples3, true);
                break;
            case 1:
                if (isPaused)  tickPosFwd(seekSamples1, true);
                if (isPlaying) tickPosFwd(seekSamples3, true);
                break;
            case -2:
                if (isPaused)  tickPosRev(seekSamples2, true);
                if (isPlaying) tickPosRev(seekSamples4, true);
                break;
            case 2:
                if (isPaused)  tickPosFwd(seekSamples2, true);
                if (isPlaying) tickPosFwd(seekSamples4, true);
                break;
        }
    }

    static inline void tickClear()
    {
        memset(screenDataWindowNewPtr, 0, screenS * sizeof(float));
    }

    static inline void tickDecay()
    {
        if (screenDataWindow > 1)
        {
            screenDataWindowOldIdx = screenDataWindowNewIdx;
            screenDataWindowOldPtr = screenDataWindowNewPtr;
            
            if (++screenDataWindowNewIdx >= screenDataWindow)
            {
                screenDataWindowNewIdx = 0;
            }
            
            screenDataWindowNewPtr = screenData + (screenDataWindowNewIdx * screenS);

            memcpy(screenDataWindowNewPtr, screenDataWindowOldPtr, sizeof(float) * screenS);
        }

        paintOffset = (screenDataWindowNewIdx * screenS);

        float* ptr = screenDataWindowNewPtr;
        ptr += (tickDecayBoundYmin * screenW);
        const float decayFactor = osciT__;
        const float threshold = osciThreshold;
        int screenW_ = screenW * sizeof(float);
        int screenRow1 = tickDecayBoundXmin * sizeof(float);
        int screenRow2 = (screenW - tickDecayBoundXmax - 1) * sizeof(float);

        for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
        {
            float* row = ptr;
            for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
            {
                float t = row[x];
                if (t > threshold)
                row[x] = t * decayFactor;
            }
            ptr += screenW;
        }
    }


    bool vectrexPad1Btn1 = false;
    bool vectrexPad1Btn2 = false;
    bool vectrexPad1Btn3 = false;
    bool vectrexPad1Btn4 = false;

    void vectrexPad(int n, int b1, int b2, int b3, int b4)
    {
        switch (n)
        {
            case 0:
                vectrex::alg_jch0 = (b3 != 0) ? 0x00 : (b4 != 0) ? 0xff : 0x80;
                vectrex::alg_jch1 = (b2 != 0) ? 0x00 : (b1 != 0) ? 0xff : 0x80;
                return;
            case 1:
                if (b1 == 0) {
                    if (vectrexPad1Btn1) { vectrex::snd_regs[14] |= 0b00000001; vectrexPad1Btn1 = false; }
                } else {
                    if (!vectrexPad1Btn1) { vectrex::snd_regs[14] &= 0b11111110; vectrexPad1Btn1 = true; }
                }
                if (b2 == 0) {
                    if (vectrexPad1Btn2) { vectrex::snd_regs[14] |= 0b00000010; vectrexPad1Btn2 = false; }
                } else {
                    if (!vectrexPad1Btn2) { vectrex::snd_regs[14] &= 0b11111101; vectrexPad1Btn2 = true; }
                }
                if (b3 == 0) {
                    if (vectrexPad1Btn3) { vectrex::snd_regs[14] |= 0b00000100; vectrexPad1Btn3 = false; }
                } else {
                    if (!vectrexPad1Btn3) { vectrex::snd_regs[14] &= 0b11111011; vectrexPad1Btn3 = true; }
                }
                if (b4 == 0) {
                    if (vectrexPad1Btn4) { vectrex::snd_regs[14] |= 0b00001000; vectrexPad1Btn4 = false; }
                } else {
                    if (!vectrexPad1Btn4) { vectrex::snd_regs[14] &= 0b11110111; vectrexPad1Btn4 = true; }
                }
                
                return;
            case 2:
                vectrex::alg_jch2 = (b3 != 0) ? 0x00 : (b4 != 0) ? 0xff : 0x80;
                vectrex::alg_jch3 = (b2 != 0) ? 0x00 : (b1 != 0) ? 0xff : 0x80;
                return;
            case 3:
                return;
        }
    }


    /**
     * Tick function - processes a duration with left and right channel data
     * @param duration - time duration in milliseconds
     * @param dataL - pointer to left channel data array
     * @param dataR - pointer to right channel data array
     * @return 0 on success
     */
    int tick(int duration, float *dataL, float *dataR) {

        if (osciUpdateParamsDuration != duration)
        {
            if (dataZ_R != nullptr)
            {
                free(dataZ_R);
                free(dataZ_G);
                free(dataZ_B);
            }
            dataZ_R = (float*)malloc(duration * sizeof(float));
            dataZ_G = (float*)malloc(duration * sizeof(float));
            dataZ_B = (float*)malloc(duration * sizeof(float));
            for (int i = 0; i < duration; i++)
            {
                dataZ_R[i] = 1.0;
                dataZ_G[i] = 1.0;
                dataZ_B[i] = 1.0;
            }
            osciUpdateParamsDuration = duration;
            osciUpdateParams();
        }

        if (audioLength > 0)
        {
            if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev) || (audioState == audioStatePauseFwd) || (audioState == audioStatePauseRev))
            {   
                int durationLoop = 2;
                int audioPosLoop = audioPos;
                while (durationLoop != 0)
                {
                    if ((audioState == audioStatePlayFwd) || (audioState == audioStatePauseFwd))
                    {
                        if (audioData_.needLoad(audioPosLoop))
                        {
                            return audioData_.needLoadPtr + 1;
                        }
                        audioPosLoop += duration;
                    }
                    else if ((audioState == audioStatePlayRev) || (audioState == audioStatePauseRev))
                    {
                        if (audioData_.needLoad(audioPosLoop))
                        {
                            return audioData_.needLoadPtr + 1;
                        }
                        audioPosLoop -= duration;
                    }
                    durationLoop--;
                }
            }
        }
        else
        {
            if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev))
            {
                audioData_.audioDataPut(audioPos, dataL, dataR, duration);
            } else if (vectrexIsGame)
            {
                std::fill(dataL, dataL + duration, 0.0f);
                std::fill(dataR, dataR + duration, 0.0f);
                std::fill(dataZ_R, dataZ_R + duration, 0.0f);
                std::fill(dataZ_G, dataZ_G + duration, 0.0f);
                std::fill(dataZ_B, dataZ_B + duration, 0.0f);
            }
        }
        
        int durationLoop = 1;
        int audioPos0 = audioPos;
        if (audioState == audioStatePauseFwd)
        {
            tickClear();
            durationLoop = osciPauseDurations;
            tickPosRevLoop(duration, durationLoop);
        }
        else if (audioState == audioStatePauseRev)
        {
            tickClear();
            durationLoop = osciPauseDurations;
            tickPosFwdLoop(duration, durationLoop);
        }

        int osciPCounter = 0;
        float * gameX = nullptr;
        float * gameY = nullptr;
        float * gameZ = nullptr;
        if (vectrexIsGame)
        {
            durationLoop = vectrexSampleFactor;
            if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev))
            {
                vectrex::vecx_emu(duration * vectrexSampleFactor);
                gameX = vectrex::screenGetX();
                gameY = vectrex::screenGetY();
                gameZ = vectrex::screenGetZ();
            }
        }
        while (durationLoop > 0)
        {
            if (vectrexIsGame)
            {
                if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev))
                {
                    memcpy(dataL, gameX, duration * sizeof(float));
                    memcpy(dataR, gameY, duration * sizeof(float));
                    memcpy(dataZ_G, gameZ, duration * sizeof(float));
                    gameX += duration;
                    gameY += duration;
                    gameZ += duration;
                }
            }
            else
            {
                if ((audioState == audioStatePlayFwd) || (audioState == audioStatePauseFwd))
                {
                    audioData_.audioDataGet(audioPos, dataL, dataR, duration);
                }
                else if ((audioState == audioStatePlayRev) || (audioState == audioStatePauseRev))
                {
                    audioData_.audioDataGetRev(audioPos, dataL, dataR, duration);
                }
            }
        
            if (debugPaintImage1)
            {
                float* renderDataL = dataL;
                float* renderDataR = dataR;
                float osciInvL_ = osciInvL;
                float osciInvR_ = osciInvR;
                if (playAttribSwapChannels)
                {
                    renderDataL = dataR;
                    renderDataR = dataL;
                    osciInvL_ = osciInvR;
                    osciInvR_ = osciInvL;
                }


                if (osciTimeBase != 0)
                {
                    tickClear();


                    int i0 = osciTimeBaseMinElement;
                    if (playAttribMidSize)
                    {
                        if (osciTimeBase > 0)
                        {
                            pt1X = osciTimeBaseVals[i0] * osciH__;
                            pt1Y = ((osciInvR_ * renderDataR[i0]) + (osciInvL_ * renderDataL[i0])) * osciV__2;
                            for (int i = i0 + 1; i < duration; i++)
                            {
                                pt0X = pt1X;
                                pt0Y = pt1Y;

                                pt1X = osciTimeBaseVals[i] * osciH__;
                                pt1Y = ((osciInvR_ * renderDataR[i]) + (osciInvL_ * renderDataL[i])) * osciV__2;

                                setLine(pt0X, pt0Y, pt1X, pt1Y, 65535.0);
                            }
                        }
                        else
                        {
                            pt1X = osciTimeBaseVals[i0] * osciH__;
                            pt1Y = ((osciInvR_ * renderDataR[i0]) - (osciInvL_ * renderDataL[i0])) * osciV__2;
                            for (int i = i0 + 1; i < duration; i++)
                            {
                                pt0X = pt1X;
                                pt0Y = pt1Y;

                                pt1X = osciTimeBaseVals[i] * osciH__;
                                pt1Y = ((osciInvR_ * renderDataR[i]) - (osciInvL_ * renderDataL[i])) * osciV__2;

                                setLine(pt0X, pt0Y, pt1X, pt1Y, 65535.0);
                            }
                        }
                    }
                    else
                    {
                        if (osciTimeBase > 0)
                        {
                            float osciV__0 = osciInvR_ * osciV__;
                            pt1X = osciTimeBaseVals[i0] * osciH__;
                            pt1Y = renderDataR[i0] * osciV__0;
                            for (int i = i0 + 1; i < duration; i++)
                            {
                                pt0X = pt1X;
                                pt0Y = pt1Y;

                                pt1X = osciTimeBaseVals[i] * osciH__;
                                pt1Y = renderDataR[i] * osciV__0;

                                setLine(pt0X, pt0Y, pt1X, pt1Y, 65535.0);
                            }
                        }
                        else
                        {
                            float osciV__0 = osciInvL_ * osciV__;
                            pt1X = osciTimeBaseVals[i0] * osciH__;
                            pt1Y = renderDataL[i0] * osciV__0;
                            for (int i = i0 + 1; i < duration; i++)
                            {
                                pt0X = pt1X;
                                pt0Y = pt1Y;

                                pt1X = osciTimeBaseVals[i] * osciH__;
                                pt1Y = renderDataL[i] * osciV__0;

                                setLine(pt0X, pt0Y, pt1X, pt1Y, 65535.0);
                            }
                        }
                    }
                }
                else
                {
                    if (playAttribMidSize)
                    {
                        for (int i = 0; i < duration; i++)
                        {
                            if (osciPCounter == 0)
                            {
                                tickDecay();
                                osciPCounter = osciP__;
                            }
                            osciPCounter--;

                            pt0X = pt1X;
                            pt0Y = pt1Y;

                            const float tempL = osciInvL_ * renderDataL[i];
                            const float tempR = osciInvR_ * renderDataR[i];
                            pt1X = (tempR - tempL) * osciH__2;
                            pt1Y = (tempR + tempL) * osciV__2;
                            setLine(pt0X, pt0Y, pt1X, pt1Y, dataZ_G[i] * tickDecayVector[osciPCounter]);
                        }
                    }
                    else
                    {
                        const float scaleHL = osciInvL_ * osciH__;
                        const float scaleVR = osciInvR_ * osciV__;
                        for (int i = 0; i < duration; i++)
                        {
                            if (osciPCounter == 0)
                            {
                                tickDecay();
                                osciPCounter = osciP__;
                            }
                            osciPCounter--;

                            pt0X = pt1X;
                            pt0Y = pt1Y;
                        
                            pt1X = renderDataL[i] * scaleHL;
                            pt1Y = renderDataR[i] * scaleVR;
                            setLine(pt0X, pt0Y, pt1X, pt1Y, dataZ_G[i] * tickDecayVector[osciPCounter]);
                        }
                    }
                }
            }
            
            durationLoop--;

            bool tickBounded = false;
            if ((audioState == audioStatePlayFwd) || (audioState == audioStatePauseFwd))
            {
                tickBounded = tickPosFwd(duration, false);
            }
            else if ((audioState == audioStatePlayRev) || (audioState == audioStatePauseRev))
            {
                tickBounded = tickPosRev(duration, false);
            }
            if (tickBounded && playlistStop && (audioLength > 0))
            {
                if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev))
                {
                    return -1;
                }
            }

        }

        if (vectrexIsGame)
        {
            if ((audioState == audioStatePlayFwd) || (audioState == audioStatePlayRev))
            {
                float * sss = vectrex::screenGetS();
                int ii = 0;
                int l = duration * vectrexSampleFactor;
                for (int i = 0; i < l; i++)
                {
                    if (vectrexRS.processSnd(sss[i]))
                    {
                        dataL[ii] = vectrexRS.processS;
                        dataR[ii] = vectrexRS.processS;
                        ii++;
                    }
                }

                vectrex::screenDone(duration * vectrexSampleFactor);
            }
        }

        if ((audioState == audioStatePauseFwd) || (audioState == audioStatePauseRev))
        {
            audioPos = audioPos0;
            std::fill(dataL, dataL + duration, 0.0f);
            std::fill(dataR, dataR + duration, 0.0f);
        }

        return 0;
    }



    /**
     * Resize function - sets the display dimensions
     * @param width - new width in pixels
     * @param height - new height in pixels
     */
    void resize(int width, int height, unsigned char *canvasData) {

        screenW = width;
        screenH = height;
        screenS = screenW * screenH;
        screenX = (screenW - 1) / 2;
        screenY = (screenH - 1) / 2;
        resizePrepareScreen();
        osciUpdateParams();

        int screenW4 = screenW << 2;
        unsigned char * ptr_o = canvasData;
        for (int y = 0; y < screenH; y++)
        {
            memcpy(ptr_o, screenDataRowPattern, screenW4);
            ptr_o += screenW4;
        }
    }

    /**
     * Repaint function - renders canvas data
     * @param canvasData - pointer to canvas pixel data (RGBA)
     */
    void repaint(unsigned char *canvasData) {
        if(debugPaintImage2)
        {
            const float levelScale = osciLevelScale;
            const float levelOffset = osciLevelOffset;
            const float levelRange = osciLevelRange;

            const int screenS_1 = screenS;
            const int screenS_2 = screenS_1 + screenS_1;
            const int screenS_3 = screenS_2 + screenS_1;
            const int screenS_4 = screenS_3 + screenS_1;

            int screenW4 = screenW << 2;
            int ptr_i = 0;
            unsigned char * ptr_o = canvasData;
            int rowLength1_1 = tickDecayBoundXmin;
            int rowLength1_4 = tickDecayBoundXmin << 2;
            int rowLength2_1 = (screenW - tickDecayBoundXmax - 1);
            int rowLength2_4 = (screenW - tickDecayBoundXmax - 1) << 2;
            
            
            if (scopeUseBoundsClear)
            {
                scopeUseBoundsClear = false;
                unsigned char * ptr_o_ = ptr_o;
                for (int y = 0; y < screenH; y++)
                {
                    memcpy(ptr_o, screenDataRowPattern, screenW4);
                    ptr_o += screenW4;
                }
                ptr_o = ptr_o_;
            }
            
            
            ptr_i += (screenW * tickDecayBoundYmin);
            ptr_o += (screenW4 * tickDecayBoundYmin);
            
            switch (screenDataWindow)
            {
                case 1:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            const float val = std::min(std::max(screenData[ptr_i] * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
                case 2:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            const float val = std::min(std::max((screenData[ptr_i] + screenData[ptr_i + screenS_1]) * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
                case 3:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            const float val = std::min(std::max((screenData[ptr_i] + screenData[ptr_i + screenS_1] + screenData[ptr_i + screenS_2]) * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
                case 4:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            const float val = std::min(std::max((screenData[ptr_i] + screenData[ptr_i + screenS_1] + screenData[ptr_i + screenS_2] + screenData[ptr_i + screenS_3]) * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
                case 5:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            const float val = std::min(std::max((screenData[ptr_i] + screenData[ptr_i + screenS_1] + screenData[ptr_i + screenS_2] + screenData[ptr_i + screenS_3] + screenData[ptr_i + screenS_4]) * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
                default:
                    for (int y = tickDecayBoundYmin; y <= tickDecayBoundYmax; y++)
                    {
                        ptr_i += rowLength1_1;
                        ptr_o += rowLength1_4;

                        for (int x = tickDecayBoundXmin; x <= tickDecayBoundXmax; x++)
                        {
                            float* basePtr = &screenData[ptr_i];
                            float val = 0;
                            for (int ii = 0; ii < screenDataWindowScreenS; ii += screenS)
                            {
                                val += basePtr[ii];
                            }
                            val = std::min(std::max(val * levelScale + levelOffset, 0.0f), levelRange);
                            const int valI = static_cast<int>(val);

                            ptr_o[0] = colorValueToByteR[valI];
                            ptr_o[1] = colorValueToByteG[valI];
                            ptr_o[2] = colorValueToByteB[valI];

                            ptr_i++;
                            ptr_o += 4;
                        }

                        ptr_i += rowLength2_1;
                        ptr_o += rowLength2_4;
                    }
                    break;
            }
        }
    }

    /**
     * Oscilloscope configuration function
     * @param op - operation string (e.g., "scale", "trigger", "channel")
     * @param val - operation value
     * @return "hello world" string
     */
    const char* osci(const char* op, int val) {
        constexpr const char* templateLoad = "Z_AR_LB_LW_T_S_DP_W_F_B_";
        constexpr const char* templateSave = "Z_AR_LB_LW_T_S_DP_W_F_B_%d_%d_%d_%d_%d_%d_%d_%d_%d_%d_";
        if ((val == 0) && (op[0] != '?'))
        {
            bool paramsGood = true;
        
            const char* prefix = templateLoad;
            const char* str = op;
            
            // Sprawdź prefiks
            size_t prefixLen = 0;
            while (prefix[prefixLen] != '\0')
            {
                if (str[prefixLen] != prefix[prefixLen])
                {
                    // Niezgodny prefiks - ciche wyjście
                    paramsGood = false;
                    break;
                }
                prefixLen++;
            }
            
            // Struna musi mieć co najmniej znak podkreślenia po prefiksie
            if (str[prefixLen] == '\0')
            {
                // Brak danych
                paramsGood = false;
            }
            
            str += prefixLen;  // Przesuń wskaźnik po prefiksie
            
            // Tablica do przechowywania 10 wyparsowanych wartości
            constexpr int valueCount = 10;
            int parsedValues[10];
            int parsedCount = 0;
            
            // Parsuj kolejne wartości rozdzielone podkreśleniami
            while (parsedCount < valueCount && str[0] != '\0')
            {
                // Sprawdź, że wartość zaczyna się od cyfry (lub znaku minus dla liczb ujemnych)
                if (str[0] != '-' && (str[0] < '0' || str[0] > '9'))
                {
                    // Nieoczekiwany znak - koniec parse
                    paramsGood = false;
                    break;
                }
                
                // Znajdź koniec wartości (znalezienie podkreślenia lub końca stringa)
                const char* valueStart = str;
                while (str[0] != '\0' && str[0] != '_')
                {
                    str++;
                }
                
                // Wyodrębnij i przekonwertuj wartość
                size_t valueLen = str - valueStart;
                if (valueLen == 0)
                {
                    // Pusta wartość
                    paramsGood = false;
                    break;
                }
                
                // Konwersja stringa na int
                char* endPtr;
                parsedValues[parsedCount] = static_cast<int>(strtol(valueStart, &endPtr, 10));
                
                // Sprawdź czy konwersja przebiegła poprawnie (wszystkie znaki zostały przetworzone)
                if (endPtr != (valueStart + valueLen))
                {
                    // Błąd konwersji
                    paramsGood = false;
                    break;
                }
                
                parsedCount++;
                
                // Jeśli po wartości jest podkreślenie, przejdź dalej
                if (str[0] == '_')
                {
                    str++;
                }
            }
            
            // Sprawdź czy zostały wyparsowane dokładnie 9 wartości
            if (parsedCount != valueCount)
            {
                // Niepoprawna liczba wartości
                paramsGood = false;
            }
            
            // Przypisz wyparsowane wartości do zmiennych
            if (paramsGood)
            {
                osciAmplify = parsedValues[0];
                osciAspect = parsedValues[1];
                osciLB = parsedValues[2];
                osciLW = parsedValues[3];
                osciT = parsedValues[4];
                osciS = parsedValues[5];
                osciP = parsedValues[6];
                osciW = parsedValues[7];
                osciF = parsedValues[8];
                osciTimeBase = parsedValues[9];
            }
        }
        switch (op[0])
        {
            case '?':
                {
                    if (op[1] == 'V')
                    {
                        if (op[2] == 'P')
                        {
                            vectrexProcessFactor = val;
                        }
                        if (op[2] == 'S')
                        {
                            vectrexSampleFactor = val;
                        }
                    }
                }
            case 'C':
                {
                    int colorR_ = (val >> 16) & 255;
                    int colorG_ = (val >> 8) & 255;
                    int colorB_ = (val) & 255;
                    if (op[1] == '0')
                    {
                        color0R = colorR_;
                        color0G = colorG_;
                        color0B = colorB_;
                        color0Calc = 16800000;
                    }
                    if (op[1] == '1')
                    {
                        color1R = colorR_;
                        color1G = colorG_;
                        color1B = colorB_;
                        color1Calc = 16800000;
                    }
                    int weight0 = 3;
                    int weight1 = 1;
                    int colorAveR = srgbValueToByteLUT[(srgbByteToValueLUT[color0R] * weight0 + srgbByteToValueLUT[color1R] * weight1) / (weight0 + weight1)];
                    int colorAveG = srgbValueToByteLUT[(srgbByteToValueLUT[color0G] * weight0 + srgbByteToValueLUT[color1G] * weight1) / (weight0 + weight1)];
                    int colorAveB = srgbValueToByteLUT[(srgbByteToValueLUT[color0B] * weight0 + srgbByteToValueLUT[color1B] * weight1) / (weight0 + weight1)];
                    int colorAve = colorAveR * 65536 + colorAveG * 256 + colorAveB;
                    osciUpdateParams();
                    std::snprintf(osciParams, sizeof(osciParams), "%d", colorAve);
                    return osciParams;
                }
            case 'Z': osciAmplify = osciAmplify + osciS * val; break;
            case 'R': osciAspect = osciAspect + osciS * val; break;
            case 'T': osciT = osciT + osciS * val; break;
            case 'L':
                if (op[1] == 'B') osciLB = osciLB + osciS * val;
                if (op[1] == 'W') osciLW = osciLW + osciS * val;
                break;
            case 'F': osciF = osciF + val; break;
            case 'P': osciP = osciP + val; break;
            case 'W': osciW = osciW + val; break;
            case 'B': osciTimeBase = osciTimeBase + val; break;
            case 'S':
                if (val > 0) osciS = osciS * 10;
                if ((val < 0) && (osciS > 1)) osciS = osciS / 10;
        }
        if (osciAmplify < 0) osciAmplify = 0;
        if (osciAspect < 0) osciAspect = 0;
        if (osciLB < 0) osciLB = 0;
        if (osciLW < 0) osciLW = 0;
        if (osciT < 0) osciT = 0;
        if (osciP < 1) osciP = 1;
        if (osciW < 1) osciW = 1;
        if (osciF < 1) osciF = 1;
        if (osciS < 1) osciS = 1;
        if (osciP > 9) osciP = 9;
        if (osciF > 9) osciF = 9;
        
        osciUpdateParams();
        if (osciTimeBase > 0)
        {
            std::snprintf(statusBar[1], statusBarSize, "0000,S=%.3f LB=%.3f LW=%.3f DT=%.3f TB=+%d", osciS_, osciLB_, osciLW_, osciT_, osciTimeBase);
        }
        else
        {
            std::snprintf(statusBar[1], statusBarSize, "0000,S=%.3f LB=%.3f LW=%.3f DT=%.3f TB=%d", osciS_, osciLB_, osciLW_, osciT_, osciTimeBase);
        }
        std::snprintf(statusBar[2], statusBarSize, "0000,S=%.3f Z=%.3f AR=%.3f DP=%d W=%d F=%d", osciS_, osciAmplify_, osciAspect_, osciP_, osciW, osciF);
        std::snprintf(osciParams, sizeof(osciParams), templateSave, osciAmplify, osciAspect, osciLB, osciLW, osciT, osciS, osciP, osciW, osciF, osciTimeBase);
        return osciParams;
    }


    const char* status() {
        char * statusBuffer = statusBar[statusBarNumber];
        if (statusBarActive)
        {
            int statusNum = ((audioLength > 0) && (audioPos >= 0)) ? (audioPos / (audioLengthChunks / 1000)) : -1;
            if ((audioLength > 0) && (statusBarNumber == 0) && (playSamplerate > 0))
            {
                if (statusBarTime10Mins)
                {
                    setDisplayTime2(statusBar[0], statusBarTimeOffset, audioPos / playSamplerate);
                }
                else
                {
                    setDisplayTime1(statusBar[0], statusBarTimeOffset, audioPos / playSamplerate);
                }
            }
            if ((statusNum >= 0) && (statusNum < 1000))
            {
                statusBuffer[0] = 48 + ((statusNum / 1000) % 10);
                statusBuffer[1] = 48 + ((statusNum / 100) % 10);
                statusBuffer[2] = 48 + ((statusNum / 10) % 10);
                statusBuffer[3] = 48 + ((statusNum) % 10);
            }
            else
            {
                statusBuffer[0] = '-';
                statusBuffer[1] = '1';
            }
        }
        else
        {
            statusBuffer[0] = '-';
            statusBuffer[1] = '1';
        }
        return statusBuffer;
    }

    void setSystem(int sysDecimate, int sysAudioBuffer, int sysVolume, int sysPlaylistMode, int sysBank)
    {
        playlistBank = sysBank;
        playlistStop = (sysPlaylistMode > 0);
        std::snprintf(statusBar[3], statusBarSize, "0000,Decimate=%d Buffer=%d Volume=%d", sysDecimate, sysAudioBuffer, sysVolume);
        std::snprintf(statusBar[5], statusBarSize, "0000,Bank=%d", sysBank);
    }

    void setPanel(const char * name)
    {
        if (strcmp(name, "System") == 0)
        {
            statusBarNumber = 3;
        }
        else if (strcmp(name, "Item") == 0)
        {
            statusBarNumber = 4;
        }
        else if (strcmp(name, "Scope1") == 0)
        {
            statusBarNumber = 1;
        }
        else if (strcmp(name, "Scope2") == 0)
        {
            statusBarNumber = 2;
        }
        else
        {
            statusBarNumber = 0;
        }
    }


    void setPlaylistTime(int itemIndex, int itemCount, const char * itemName, int samplerate, int lengthInSamples, bool loadingMsg, int liveMsg)
    {
        if (liveMsg > 0)
        {
            std::snprintf(statusBar[0], statusBarSize, "0000,%d:%d/%d. %s", playlistBank, itemIndex, itemCount, itemName);
            return;
        }
        if (loadingMsg)
        {
            std::snprintf(statusBar[0], statusBarSize, "0000,%d:%d/%d. [reading] %s", playlistBank, itemIndex, itemCount, itemName);
            return;
        }
        int lengthInSeconds = samplerate ? lengthInSamples / samplerate : 0;
        if (lengthInSeconds >= 600)
        {
            statusBarTime10Mins = true;
            std::snprintf(statusBar[0], statusBarSize, "0000,%d:%d/%d. [00:00|~~:~~] %s", playlistBank, itemIndex, itemCount, itemName);
            statusBarTimeOffset = 13;
            if (itemIndex >= 10) statusBarTimeOffset++;
            if (itemIndex >= 100) statusBarTimeOffset++;
            if (itemCount >= 10) statusBarTimeOffset++;
            if (itemCount >= 100) statusBarTimeOffset++;
            setDisplayTime2(statusBar[0], statusBarTimeOffset + 6, lengthInSeconds);
        }
        else
        {
            statusBarTime10Mins = false;
            std::snprintf(statusBar[0], statusBarSize, "0000,%d:%d/%d. [0:00|~:~~] %s", playlistBank, itemIndex, itemCount, itemName);
            statusBarTimeOffset = 13;
            if (itemIndex >= 10) statusBarTimeOffset++;
            if (itemIndex >= 100) statusBarTimeOffset++;
            if (itemCount >= 10) statusBarTimeOffset++;
            if (itemCount >= 100) statusBarTimeOffset++;
            setDisplayTime1(statusBar[0], statusBarTimeOffset + 5, lengthInSeconds);
        }
    }
    
    int setPlaylist(int itemBank, int itemIndex, int itemCount, const char * itemName, int itemSamplerate, int itemSpeedFactor, int itemAttrib, const char * itemFileHash, int itemLength, int itemSampleratePlayback, int isLiveAudio)
    {
        playlistBank = itemBank;
        const char * itemAttrib1 = (itemAttrib & 1) ? "M-S" : "L-R";
        const char * itemAttrib2 = (itemAttrib & 2) ? "Swp" : "Str";
        const char * itemAttrib4 = (itemAttrib & 4) ? "L-inv" : "L-str";
        const char * itemAttrib8 = (itemAttrib & 8) ? "R-inv" : "R-str";

        if (itemAttrib >= 64)
        {
            statusBarActive = false;
            int audioLengthChunks_ = itemLength;
            if (itemLength > 0)
            {
                if (audioLengthChunks_ % audioChunkSize != 0)
                {
                    audioLengthChunks_ += audioChunkSize - (audioLengthChunks_ % audioChunkSize);
                }
                int audioChunks_ = audioLengthChunks_ >> audioChunkSizeBits;
                audioChunks_ = audioChunks_ + 2;
                audioLengthChunks_ = audioChunks_ << audioChunkSizeBits;
            }

            setPlaylistTime(itemIndex, itemCount, itemName, itemSampleratePlayback, audioLengthChunks_, (itemAttrib & 64) > 0, isLiveAudio);
            if (itemAttrib & 128)
            {
                std::snprintf(statusBar[4], statusBarSize, "9999,%d:%d/%d. Smp=%d  RF=%d  %s  %s  %s  %s", playlistBank, itemIndex, itemCount, itemSamplerate, itemSpeedFactor, itemAttrib1, itemAttrib2, itemAttrib4, itemAttrib8);
            }
            if (itemAttrib & 64)
            {
                std::snprintf(statusBar[4], statusBarSize, "9999,%d:%d/%d. [reading] %s", playlistBank, itemIndex, itemCount, itemName);
            }
            return audioChunkSize;
        }
        statusBarActive = true;
    
        playSamplerate = itemSampleratePlayback;
        playAttribMidSize = ((itemAttrib & 1) != 0);
        playAttribSwapChannels = ((itemAttrib & 2) != 0);
        playAttribInvertL = ((itemAttrib & 4) != 0);
        playAttribInvertR = ((itemAttrib & 8) != 0);
        osciUpdateParams();

        if ((audioLength != itemLength) || (std::strncmp(audioHash, itemFileHash, audioHashL)))
        {
            std::strncpy(audioHash, itemFileHash, audioHashL);
            audioLength = itemLength;
            
            if (audioLength == 0)
            {
                audioData_.prepare((audioLengthChunksRecord - 2) << audioChunkSizeBits, 1);
            }
            else
            {
                audioData_.prepare(audioLength, 0);
            }
        }


        setPlaylistTime(itemIndex, itemCount, itemName, itemSamplerate, audioLengthChunks, false, isLiveAudio);

        std::snprintf(statusBar[4], statusBarSize, "0000,%d:%d/%d. Smp=%d  RF=%d  %s  %s  %s  %s", playlistBank, itemIndex, itemCount, itemSamplerate, itemSpeedFactor, itemAttrib1, itemAttrib2, itemAttrib4, itemAttrib8);

        
        return audioChunkSize;
    }
}


/**
 * Main entry point - called automatically after module load
 */
int main() {
    audioHash[0] = 'x';
    audioHash[1] = 0;
    for (int i = 0; i < 6; i++)
    {
        statusBar[i][0] = '-';
        statusBar[i][1] = '1';
        statusBar[i][2] = '0';
        statusBar[i][3] = '0';
        statusBar[i][4] = ',';
        statusBar[i][5] = ' ';
        statusBar[i][6] = 0;
    }
    srgbInit();
    osciUpdateParams();
    emscripten_exit_with_live_runtime();
    return 0;
}
