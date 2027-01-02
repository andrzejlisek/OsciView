#ifndef RESAMPLE_H
#define RESAMPLE_H


class resample
{
    private:
        float factorF;
        int factor;
        int factorCounter;
        int resampleAlg;
        int resampleBuf;
    public:
        float processX = 0;
        float processY = 0;
        float processZ = 0;
        float processS = 0;
        void prepare(int factor_, int resampleAlg_, int resampleBuf_)
        {
            factorCounter = 0;
            processX = 0;
            processY = 0;
            processZ = 0;
            processS = 0;
            factor = factor_;
            factorF = factor;
            resampleAlg = resampleAlg_;
            resampleBuf = resampleBuf_;
        }
        bool process(float sampleX, float sampleY, float sampleZ, float sampleS)
        {
            if (factorCounter == 0)
            {
                processX = sampleX;
                processY = sampleY;
                processZ = sampleZ;
                processS = sampleS;
            }
            else
            {
                processX = processX + sampleX;
                processY = processY + sampleY;
                processZ = processZ + sampleZ;
                processS = processS + sampleS;
            }
            factorCounter++;
            if (factorCounter == factor)
            {
                processX = processX / factorF;
                processY = processY / factorF;
                processS = processS / factorF;
                factorCounter = 0;
                return true;
            }
            else
            {
                return false;
            }
        }
        bool processSnd(float sampleS)
        {
            if (factorCounter == 0)
            {
                processS = sampleS;
            }
            else
            {
                processS = processS + sampleS;
            }
            factorCounter++;
            if (factorCounter == factor)
            {
                processS = processS / factorF;
                factorCounter = 0;
                return true;
            }
            else
            {
                return false;
            }
        }
};

#endif // RESAMPLE_H
