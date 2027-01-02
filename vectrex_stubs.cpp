#include "vectrex_vecx.h"

std::vector<vectrex::vector_t> lastFrame;
float * VecScreenV;
int VecScreenW;
int VecScreenH;

namespace vectrex {

extern long vector_draw_cnt;

unsigned char *movieBuffer = nullptr;

char *getMoviePath()
{
    static char path[1] = "";
    return path;
}

float * screenGetX()
{
    return screenSampleX.data();
}

float * screenGetY()
{
    return screenSampleY.data();
}

float * screenGetZ()
{
    return screenSampleZ.data();
}

float * screenGetS()
{
    return screenSampleS.data();
}

int screenGetC()
{
    return screenSampleC;
}

void screenDone(int renderedSamples)
{
    screenSampleX.erase(screenSampleX.begin(), screenSampleX.begin() + renderedSamples);
    screenSampleY.erase(screenSampleY.begin(), screenSampleY.begin() + renderedSamples);
    screenSampleZ.erase(screenSampleZ.begin(), screenSampleZ.begin() + renderedSamples);
    screenSampleS.erase(screenSampleS.begin(), screenSampleS.begin() + renderedSamples);
    screenSampleC -= renderedSamples;
}

void osint_render(void)
{

}

}
