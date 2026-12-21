constexpr int audioChunkSize = 32768;
constexpr int audioChunkSizeBits = 15;

static int audioLengthChunks = 0;
static int audioChunks = 0;







#ifndef AUDIODATA_H
#define AUDIODATA_H

class AudioData {
    private:
        std::vector<float> audioDataL;
        std::vector<float> audioDataR;
        std::vector<unsigned char> audioDataP;
    public:
        void prepare(int audioLength_, unsigned char initVal)
        {
            audioLengthChunks = audioLength_;
            if (audioLengthChunks % audioChunkSize != 0)
            {
                audioLengthChunks += audioChunkSize - (audioLengthChunks % audioChunkSize);
            }
            audioChunks = audioLengthChunks >> audioChunkSizeBits;
            audioChunks = audioChunks + 2;
            audioLengthChunks = audioChunks << audioChunkSizeBits;
            audioDataP.assign(audioChunks, initVal);
            audioDataL.assign(audioLengthChunks, 0.0f);
            audioDataR.assign(audioLengthChunks, 0.0f);
        }

        void audioDataPutChunk(int chunkIdx, float* chunkL, float* chunkR)
        {
            int posOffset = chunkIdx << audioChunkSizeBits;
            std::copy(chunkL, chunkL + audioChunkSize, audioDataL.begin() + posOffset);
            std::copy(chunkR, chunkR + audioChunkSize, audioDataR.begin() + posOffset);
            audioDataP[chunkIdx] = 1;
        }

        void audioDataGenerateTest(int chunkIdx, float* chunkL, float* chunkR)
        {
            int posOffset = chunkIdx << audioChunkSizeBits;
            int clock = 256;
            int caseVal = 0;
            float audioVal = 1.0;
            for (int i = 0; i < audioChunkSize; i++)
            {
                float val = (((float)((i % clock) - (clock >> 1))) / (float)(clock));
                if ((i % clock) == 0)
                {
                    caseVal++;
                    if (caseVal == 4) caseVal = 0;
                }

                switch (caseVal)
                {
                    case 0:
                        audioDataL[posOffset + i] = 0 + audioVal;
                        audioDataR[posOffset + i] = 0 + val;
                        break;
                    case 1:
                        audioDataL[posOffset + i] = 0 - val;
                        audioDataR[posOffset + i] = 0 + audioVal;
                        break;
                    case 2:
                        audioDataL[posOffset + i] = 0 - audioVal;
                        audioDataR[posOffset + i] = 0 - val;
                        break;
                    case 3:
                        audioDataL[posOffset + i] = 0 + val;
                        audioDataR[posOffset + i] = 0 - audioVal;
                        break;
                }
            }
            audioDataP[chunkIdx] = 1;
        }


        void audioDataPut(int pos, float* dataL, float* dataR, int duration)
        {
            std::copy(dataL, dataL + duration, &audioDataL[pos]);
            std::copy(dataR, dataR + duration, &audioDataR[pos]);
        }

        void audioDataGet(int pos, float* dataL, float* dataR, int duration)
        {
            const float* srcL = &audioDataL[pos];
            const float* srcR = &audioDataR[pos];
            std::copy(srcL, srcL + duration, dataL);
            std::copy(srcR, srcR + duration, dataR);
        }

        void audioDataGetRev(int pos, float* dataL, float* dataR, int duration)
        {
            const float* srcL = &audioDataL[pos];
            const float* srcR = &audioDataR[pos];
            std::reverse_copy(srcL - duration, srcL, dataL);
            std::reverse_copy(srcR - duration, srcR, dataR);
        }
        
        int needLoadPtr;

        bool needLoad(int pos)
        {
            needLoadPtr = pos >> audioChunkSizeBits;
            return (audioDataP[needLoadPtr] == 0);
        }

};

#endif // AUDIODATA_H
