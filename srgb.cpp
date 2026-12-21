int srgbByteToValueLUT[256];
unsigned char srgbValueToByteLUT[65536];

constexpr bool srgbUseGamma = false;

void srgbInit()
{
    for (int i = 0; i < 256; i++)
    {
        double i_ = i;
        i_ = i_ / 255.0;
        if constexpr(srgbUseGamma)
        {
            i_ = pow(i_, 2.2);
        }
        else
        {
            if (i_ <= 0.04045)
            {
                i_ = i_ / 12.92;
            }
            else
            {
                i_ = pow((i_ + 0.055) / 1.055, 2.4);
            }
        }
        i_ = i_ * 65535.0;
        srgbByteToValueLUT[i] = (int)round(i_);
    }


    for (int i = 0; i < 65536; i++)
    {
        double i_ = i;
        i_ = i_ / 65535.0;
        if constexpr(srgbUseGamma)
        {
            i_ = pow(i_, 1.0 / 2.2);
        }
        else
        {
            if (i_ <= 0.0031308)
            {
                i_ = i_ * 12.92;
            }
            else
            {
                i_ = 1.055 * pow(i_, 1.0 / 2.4) - 0.055;
            }
        }
        i_ = i_ * 255.0;
        srgbValueToByteLUT[i] = (unsigned char)((int)round(i_));
    }
}

