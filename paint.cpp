static int paintSize = 1;
static int paintSize2 = 1;
static int paintArea = 1;
static float paintAreaF = 1;

static int paintMinX = -100;
static int paintMaxX = 100;
static int paintMinY = -100;
static int paintMaxY = 100;

static int paintOffset = 0;

typedef void (*PixelFunc)(int x, int y, float v);
static PixelFunc pixelFuncUsed = nullptr;


// Optymalizacja: atrybut inline dla często wywoływanych funkcji
static inline void setPixel1(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY) * screenW) + x + screenX;
    screenData[ptr] += v;
}

static inline void setPixel2(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY) * screenW) + x + screenX - 1;   // (x-1, y)

    screenData[ptr] += v;
    ptr += 2;
    screenData[ptr] += v;
    ptr -= 1;
    screenData[ptr] += v;

    ptr -= screenW;
    screenData[ptr] += v;
    ptr += screenW;
    ptr += screenW;
    screenData[ptr] += v;
}

static inline void setPixel3(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY) * screenW) + x + screenX - 1;   // (x-1, y)

    screenData[ptr] += v;
    ptr += 2;
    screenData[ptr] += v;
    ptr -= 1;
    screenData[ptr] += v;

    ptr -= screenW;
    screenData[ptr] += v;
    ptr -= 1;
    screenData[ptr] += v;
    ptr += 2;
    screenData[ptr] += v;

    ptr += screenW;
    ptr += screenW;
    screenData[ptr] += v;
    ptr -= 1;
    screenData[ptr] += v;
    ptr -= 1;
    screenData[ptr] += v;
}

static inline void setPixel4(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 2) * screenW) + x + screenX;   // (x, y-2)

    screenData[ptr] += v;

    ptr += screenW - 1;                                      // (x-1, y-1)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;                                      // (x-2, y)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;                                      // (x-1, y+1)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 1;                                      // (x, y+2)
    screenData[ptr] += v;
}

static inline void setPixel5(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 2) * screenW) + x + screenX - 1;   // (x-1, y-2)

    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;                                          // (x-2, y-1)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 4;                                          // (x-2, y)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 4;                                          // (x-2, y+1)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;                                          // (x-1, y+2)
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
    ptr++;
    screenData[ptr] += v;
}

static inline void setPixel6(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 3) * screenW) + x + screenX - 0;

    screenData[ptr] += v;

    ptr += screenW - 2;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 4;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 4;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 2;
    screenData[ptr] += v;
}

static inline void setPixel7(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 3) * screenW) + x + screenX - 1;

    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 6;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 6;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 3;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;
}

static inline void setPixel8(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 4) * screenW) + x + screenX;

    screenData[ptr] += v;

    ptr += screenW - 2;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 6;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 7;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 7;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 6;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 2;
    screenData[ptr] += v;
}

static inline void setPixel9(int x, int y, float v)
{
    int ptr = paintOffset + ((y + screenY - 4) * screenW) + x + screenX - 2;

    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 7;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 8;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 8;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 8;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 8;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 7;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;

    ptr += screenW - 5;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v; ptr++;
    screenData[ptr] += v;
}

static const PixelFunc pixelFuncs[] = {setPixel1, setPixel2, setPixel3, setPixel4, setPixel5, setPixel6, setPixel7, setPixel8, setPixel9};

static void paintPrepare(int s, int boundX, int boundY)
{
    paintMinX = 0 - boundX - 1 + s;
    paintMaxX = 0 + boundX + 1 - s;
    paintMinY = 0 - boundY - 1 + s;
    paintMaxY = 0 + boundY + 1 - s;

    paintSize = s;
    paintSize2 = paintSize * paintSize;
    pixelFuncUsed = pixelFuncs[paintSize - 1];

    paintArea = 0;
    int r = s / 2;
    for (int dy = -r; dy <= r; ++dy)
        for (int dx = -r; dx <= r; ++dx)
            if (4 * (dx * dx + dy * dy) <= s * s)
                ++paintArea;
    paintAreaF = paintArea;
}


static inline void setLineH(int x0, int y0, int x1, int y1, float v1, float v2)
{
    int dx = x1 - x0;
    int dy = y1 - y0;
    int yi = 1;
    if (dy < 0) { yi = -1; dy = -dy; }

    int D = 2 * dy - dx;
    int y = y0;

    // Optymalizacja: użycie tablicy funkcji zamiast if/else chain
    // paintSize jest w zakresie 1-5, więc używamy indexu paintSize - 1
    const PixelFunc pixelFunc = pixelFuncUsed;
    
    pixelFunc(x0, y, v2);
    if (D > 0) { y += yi; D -= 2 * dx; }
    D += 2 * dy;
    for (int x = x0 + 1; x < x1; ++x)
    {
        pixelFunc(x, y, v1);
        if (D > 0) { y += yi; D -= 2 * dx; }
        D += 2 * dy;
    }
    pixelFunc(x1, y, v2);
}

static inline void setLineV(int x0, int y0, int x1, int y1, float v1, float v2)
{
    int dx = x1 - x0;
    int dy = y1 - y0;
    int xi = 1;
    if (dx < 0) { xi = -1; dx = -dx; }

    int D = 2 * dx - dy;
    int x = x0;

    // Optymalizacja: użycie tablicy funkcji zamiast if/else chain
    const PixelFunc pixelFunc = pixelFuncUsed;
    
    pixelFunc(x, y0, v2);
    if (D > 0) { x += xi; D -= 2 * dy; }
    D += 2 * dx;
    for (int y = y0 + 1; y < y1; ++y)
    {
        pixelFunc(x, y, v1);
        if (D > 0) { x += xi; D -= 2 * dy; }
        D += 2 * dx;
    }
    pixelFunc(x, y1, v2);
}






// Optymalizacja: atrybut inline dla często wywoływanych funkcji
static inline int DivRound(int a, int b)
{
    if (b < 0) { a = -a; b = -b; }
    return a >= 0 ? (a + b / 2) / b : -((-a + b / 2) / b);
}

constexpr int INSIDE = 0, LEFT = 1, RIGHT = 2, BOTTOM = 4, TOP = 8;

static inline int setLineOutCode(int x, int y)
{
    int code = INSIDE;
    if (x < paintMinX)      code |= LEFT;
    else if (x > paintMaxX) code |= RIGHT;
    if (y < paintMinY)      code |= BOTTOM;
    else if (y > paintMaxY) code |= TOP;
    return code;
}

static inline void setLine(int x0, int y0, int x1, int y1, float v)
{
    const int n  = std::max(std::abs(x1 - x0), std::abs(y1 - y0)) + 1;
    const float vp = v / (n * paintAreaF);
    //int dx = x2 - x1;
    //int dy = y2 - y1;
    //float dist = std::sqrt(float(dx*dx + dy*dy))) + 1.0;

    int c0 = setLineOutCode(x0, y0);
    int c1 = setLineOutCode(x1, y1);
    
    for (;;) {
        if ((c0 & c1) != 0) return;
        if ((c0 | c1) == 0) break;

        // wybierz koniec leżący na zewnątrz
        const bool first = (c0 != 0);
        int& x  = first ? x0 : x1;
        int& y  = first ? y0 : y1;
        const int xo = first ? x1 : x0;     // drugi koniec
        const int yo = first ? y1 : y0;
        const int c  = first ? c0 : c1;

        if (c & TOP) {
            x += DivRound((xo - x) * (paintMaxY - y), (yo - y));
            y = paintMaxY;
        } else if (c & BOTTOM) {
            x += DivRound((xo - x) * (paintMinY - y), (yo - y));
            y = paintMinY;
        } else if (c & RIGHT) {
            y += DivRound((yo - y) * (paintMaxX - x), (xo - x));
            x = paintMaxX;
        } else { // LEFT
            y += DivRound((yo - y) * (paintMinX - x), (xo - x));
            x = paintMinX;
        }

        if (first) c0 = setLineOutCode(x0, y0);
        else       c1 = setLineOutCode(x1, y1);
    }


    if (std::abs(y1 - y0) < std::abs(x1 - x0))
    {
        if (x0 > x1) { std::swap(x0, x1); std::swap(y0, y1); }
        setLineH(x0, y0, x1, y1, vp, vp / 2.0f);
    }
    else
    {
        if (y0 > y1) { std::swap(x0, x1); std::swap(y0, y1); }
        setLineV(x0, y0, x1, y1, vp, vp / 2.0f);
    }
}

