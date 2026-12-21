#ifndef WASMENGINE_H
#define WASMENGINE_H

#ifdef __cplusplus
extern "C" {
#endif

/**
 * Tick function - processes a duration with left and right channel data
 * @param duration - time duration in milliseconds
 * @param dataLeft - pointer to left channel data array
 * @param dataRight - pointer to right channel data array
 * @return 0 on success
 */
int tick(int duration, float *dataLeft, float *dataRight);

/**
 * Resize function - sets the display dimensions
 * @param width - new width in pixels
 * @param height - new height in pixels
 */
void resize(int width, int height);

/**
 * Repaint function - renders canvas data
 * @param canvasData - pointer to canvas pixel data (RGBA)
 */
void repaint(unsigned char *canvasData);

/**
 * Oscilloscope configuration function
 * @param op - operation string (e.g., "scale", "trigger", "channel")
 * @param val - operation value
 * @return "hello world" string
 */
const char* osci(const char* op, int val);

/**
 * Main entry point - called automatically after module load
 */
int main();

#ifdef __cplusplus
}
#endif

#endif // WASMENGINE_H
