# OsciView overview and purpose

You can find some songs purposed to display on oscilloscope working in X\-Y mode\. Such recording is especially prepared to create a readable pictures on the oscilloscope screen, even combined with listenable music or sounds\.

The working principle is very simple: The song is always stereo, has two channels and the visual relys on controlled spot deflection\. The first channel deflects the spot horizontally, the second channel deflects the spot vertically\. The line brightness depends on movement speed, the spot intensity is constant\. The author of record prepares deflection in both direction for show the desired picture, the oscilloscope acts as a vector display with constant spot intensity\. The figure decays immediately, so the drawing must be repeated quickly, the fact can makes possibility to create the animation with arbitrary framerate\.

The **OsciView** simulates the oscilloscope screen in X\-Y mode and plays the recorded song or shows the live audio through audio input device\. Additionally, the **OsciView** can show the regular, simple time\-based drawing, purposed for show mono sounds or show regular song not intended to display on oscilloscope\. Then, you can examine, if the stereo song is really stereo\.

**OsciView** is the HTML/JavaScript/WebAssembly application, which runs offline, no installation is necessary\. None of data is sent to internet during working and using\.

Audio file format and codec support depends on web browser, the application uses **WebAudio** interface for reading the audio tracks\. For large files with uncompressed audio or lossless compressed audio with very high samplerate, the most recommended file format is uncompresed mono/stereo WAV PCM/MS\-ADPCM/IMA\-ADPCM\. There is only format, which is programatically splitted into smaller chunks while reading and downsampling, do the out\-of\-memory crash risk is reduced\.

# Live audio

The **OsciView** allows to visualize the audio recorded by the device, usually the microphone or playback from other software\. There is the item **Live audio**, which acts as regular song, but has the following differences:


* Records sound instead of producing sound\.
* Infinite playback time\.
* No difference between play forward and play backward\.
* Limited seek ability\.
* If you use **0** as playback samplerate and use above **1** as resample factor, the actual playback samplerate will equal default device samplerate divided by resample factor\. The resample factor works the same as regular songs if you provide any playback samplerate\.

The **Live audio** has the same properties and abilities like every other song:


* Customizable name\.
* Playback samplerate and resample factor, even you can provide **0** as samplerate to use default samplerate\.
* Visualization attributes:
  * Left\-Right <\-> Mid\-Side
  * Left <\-> Right
  * Left inversion
  * Right inversion
* Pause ability and display still image\.
* Seek backward a few seconds within internal buffer\.

During browsing the list, the **Live audio** item is treated as every song, but has infinite playback time\. Like regular songs, you can provide resample factor when desired playback rate is lower than input samplerate\.

If you want to visualize live audio, just click the **Play forward** or **Play backward** button in the **Player** panel or **List** panel\.

# Technology limitations

OsciView uses the WebAudio for recording and playback and uses the IndexedDB as song storage\. There are limitations and restrictions:


* Application can nor read any local fire directly\. Every file must be "uploaded" manually and it will be stored within internal database\. You can "upload" several files or single folder at once\. The "upload" does not mean sending data to server, its means just storing within the webpage\.
* The actual samplerate can not be read from audio file, because the WebAudio does not provide this ability\. You have to manually input playback samplerate, which can be differ than actual samplerate\. In most cases, the most recommended samplerate is 44100Hz or 48000Hz even if the audio in file is recorded with much higher samplerate, for instance 192000Hz\.
* The resample within file reading, for instance 192kHz read as 48kHz playback may slightly distort the visuals\. In such case, you should input higher resample factor as integer number, for reduce distortions, but the memory requirement will be higher and the application out\-of\-memory crash risk is higher, especially with files in other formats than WAV PCM\. The actual samplerate used for file read will equal to playback samplerate multiplied with resample factor\.
* Files can not be read partially, so the first playback will take a while \(usually up to about 15 second, depending on song length, playback samplerate and resample factor\)\.
* On some devices and some web browsers, the possible playback samplerates may vary\.

# The interface

The **OsciView** interface has the button panels switched in cyclic with gray button\. The left gray button switches into the previous panel, the right gray button switches into the next panel\.

The panels and buttons are following:


* **Player** \- Playback, pause and seek through the song and change items in the list\.
  * **Prev** \- Previous item on the list
  * **Long seek backward** \- seeks backward as following:
    * During playback: 524288 samples, about 11 seconds with 44100 or 48000Hz
    * During pause: 4096 samples, about 90 milliseconds with 44100 or 48000Hz
  * **Short seek backward** \- seeks backward as following:
    * During playback: 65536 samples, about 1\.4 seconds with 44100 or 48000Hz
    * During pause: 128 samples
  * **Play backward** \- Starts the playback backward \(song\) or recording \(Live audio\)\. During playback, the button pauses playback and shows still image\.
  * **Stop** \- Stops the playback or recording\.
  * **Play forward** \- Starts the playback backward \(song\) or recording \(Live audio\)\. During playback, the button pauses playback and shows still image\.
  * **Short seek forward** \- seeks forward as following:
    * During playback: 65536 samples, about 14 seconds with 44100 or 48000Hz
    * During pause: 128 samples
  * **Long seek forward** \- seeks forward as following:
    * During playback: 524288 samples, about 11 seconds with 44100 or 48000Hz
    * During pause: 4096 samples, about 90 milliseconds with 44100 or 48000Hz
  * **Prev** \- Next item on the list
* **Item** \- Properties of the current item\.
  * **Prev**, **Next** \- The same function as buttons in **Player** panel\.
  * **Play/Stop** \- Depends on current state:
    * Not playing \- The same function as **Play forward** in **Player** panel\.
    * Playing \- The same function as **Stop** in **Player** panel\.
  * **Smp** \- Set the item name, playback samplerate and resample factor\. The resample factor does not affect the **Live audio**\.
  * **LR<\->MS** \- Switch between Left\-Right and Mid\-Side channel visualization\. Does not affect the audible playback\.
  * **L<\->R** \- Swap audio channels\. Does not affect the audible playback\.
  * **L** \- Invert the left channel\.
  * **R** \- Invert the right channel\.
  * **All** \- Apply the current properties \(samplerate, resample factor, attributes\) to all items in the current bank\.
* **List** \- Manages the song list\.
  * **Prev**, **Next** \- The same function as buttons in **Player** panel\.
  * **Play/Stop** \- Depends on current state:
    * Not playing \- The same function as **Play forward** in **Player** panel\.
    * Playing \- The same function as **Stop** in **Player** panel\.
  * **MvUp** \- Move the current item up, you can not move into before the **Live audio** item\.
  * **MvDn** \- Move the current item down, you can not move the **Live audio** item\.
  * **Add** \- Add new items it\. files or folder or live audio\.
  * **Rem** \- Remove the current file from the list\.
  * **Clear** \- Clear the whole list, the **Live audio** always survives\.
* **Bank** \- Select one of ten available banks\. Efery bank has own list of items\.
* **Scope1** \- The first part of oscilloscope working parameters:
  * **S\-**, **S\+** \- **Step** \- The value change step\. This parameter does not affect the visual, but sets the value change amount of these parameters: Level black, Level white, Time, Gain, Ratio\.
  * **LB\-**, **LB\+** \- Level black\.
  * **LW\-**, **LW\+** \- Level white\.
  * **DT\-**, **DT\+** \- **Decay Time** \- The time of screen persistence\.
  * **TB\-**, **TB\+** \- **Time Base** \- The time base as the part of the buffer amount, works as following:
    * **Base < 0** \- The horizontal deflection \- usually the left channel or the side channel depending on item properties set in the **Item** panel\.
    * **Base = 0** \- The X\-Y mode\.
    * **Base > 0** \- The vertical deflection \- usually the right channel or the mid channel depending on item properties set in the **Item** panel\.
* **Scope2** \- The second part of oscilloscope working parameters:
  * **Z\-**, **Z\+** \- **Zoom** \- The image zoom\.
  * **AR\-**, **AR\+** \- **Aspect Ratio** \- The aspect ratio of the image, the ratio of horizontal amplitude to vertical amplitude\.
  * **DP\-**, **DP\+** \- **Decay period** \- The single decay period in samples\. If the value exceeds the buffer length, the buffer length is used as value\. The parameter does not affect the persistence time, but adjusts the decay smoothness:
    * **Lower value** \- more accurate, more performance required\.
    * **Higher value** \- less accurate, more performance required\.
  * **W\-**, **W\+** \- **Window** \- The image average window length in decay periods\. The parameter may reduce the image flicker on certain songs\.
  * **F\-**, **F\+** \- **Focus** \- The focus of spot\. Usable on hi\-res device screens\.
* **System** \- The system settings\.
  * **Deci\-**, **Deci\+** \- The image resolution decimate:
    * **Lower value** \- higher image resolution, more performance required\.
    * **Higher value** \- lower image resolution, less performance required\.
  * **Buf\-**, **Buf\+** \- The audio buffer in samples per single visual frame\.
    * **Lower value** \- higher framerate, more performance required\.
    * **Higher value** \- lower framerate, less performance required\.
  * **Vol\-**, **Vol\+** \- The playback volume in percent\.
  * **PLM** \- **Playback list mode** \- Three\-state switch, determines, what happens after song finish, not matters to **Live audio**:
    * **Loop** \- infinity loop of single song\.
    * **Forward** \- move to next song, after the last item moves to the second item, omitting **Live audio**\.
    * **Backward** \- move to previuos song, after the second item moves to the last item, omitting **Live audio**\.
  * **Full** \- Fullscreen display\.
  * **Reset** \- Reset the settings and clear the list, requires the **OsciView** restart\.

# File reading and playback

For the file playback, you should add any file\(s\) or folder using the **Add** button on the **List** panel\. After selecting files or folder, you will be asked for playback samplerate, resample factor and display attributes\.

You can add the additional **Live audio** items, which will be treated as file\.

## Playback samplerate

The playback samplerate may differ from the actual file samplerate, reading the actual file samplerate is not possible due to WebAudio limitations\. You can input **0** as samplerate to use the default playback samplerate\.

In most cases, there are recommendations:


* If the file samplerate is not known, input **0Hz** as samplerate\. The actual playback samplerate depends on web browser implementation and will be **44100Hz** or **48000Hz** in most cases\.
* If the file samplerate is known and is lower than **48000Hz**, input the actual file samplerate\. The upsampling is possible, but does not increase the animation accuracy, in some cases may slightly distort the image\.
* If the file samplerate is known and is much higher than **48000Hz**, for instance **88200Hz**, **96000Hz**, **176400Hz**, **192000Hz**, the best results is achieved if the playback samplerate is just integer divisor of file samplerate\. Of course, you can input any playback samplerate, even much high samplerate which equals to file samplerate\. Using very high playback samplerate like **88200Hz** or above will require much more performance\.

## Resample factor

In most cases, reading file with playback samplerate, even if the file has much higher samplerate, generates enough good image accuracy\. Assume that case:


* Desired playback samplerate: **48000Hz**\.
* Actual file samplerate: **192000Hz**\.

Of course, you can open and decode the file directly as **48000Hz**\. The audio will be downsampled 4 times within the AudioContext\. But, in most implementations, the downsampling uses the lowpass filter, in which the Gibbs phenomenon occurs, so the visual image may be slightly distorted\.

For reduce the distortions, you can just use the Resample factor\. If you use the resample factor 4, the song audio will also be read as 48000Hz, but the process will be different and consists of the following steps:


* The reading samplerate from file if the playback samplerate multiplied by resample factor\. In this example, the read samplerate will be just **192000Hz**, which fits to actual file sample rate\.
* The file will be read with **192000Hz** samplerate\.
* The audio stream samplerate will be reduced 4 times by averaging four samples into one sample instead of lowpass filter\.
* The averaged stream has the **48000Hz** as desired playback samplerate\.

The averaging does not have the Gibbs phenomenon, so the image distortion will be less\.

## Change playback properties

After adding the file, you can everytime change the playback parameters\. For this, you can use the **Smp** button in the Item panel\. You will be asked for three features:


* Item name
* Playback samplerate
* Resample factor

The other buttons switches the display attributes and can by used during playback:


* **LR<\->MS** \- Switch between Left\-Right and Mid\-Side channel visualization\.
* **L<\->R** \- Swap audio channels\.
* **L** \- Invert the left channel\.
* **R** \- Invert the right channel\.

These switches changes the visual only\. The audible sound will not affected\.

You can apply the current properties for all items in the list by clicking the **All** button in the **Item** panel\.

## Audio stream caching

After adding file, the first playback will take up to 15 seconds to decoding the audio file, then the audio stream will be saved into the database\. The next playback will take about second for reading from the cache\.

On certain cases \(device with small amount of memory and large file\), attempt to save audio stream may crash application or web browser during out\-of\-memory\. If the crash happens, the saving audio is blocked and every playback will take up to 15 seconds\.

Every parameter change using **Smp** button on Item panel \(even without actually value changing\) will reset the block and at next playback, **OsciView** will attempt to save the audio stream\.

# Adjust the oscilloscope parameters

The most important element of the **OsciView** is the oscilloscope view and parameters\. The parameters are on the **Scope1** and **Scope2** panels\. You can adjust them for best results\.

Some values are decimal and can be adjusted across several orders of magnitude\. For these values, you can change the change step by **S\-** and **S\+** buttons\. These buttons does not affect the visuals directly and affects the change step of parameters described as decimal value\.

The other buttons in the both panels affects the visual and may be adjusted even during playback and pause\.

You can adjust the following parameters:


* **Level black** and **Level while** \- decimal \- **LB\-**, **LB\+**, **LW\-**, **LW\+** \- There is linear function between actual pixel value amount of display value and visual brigtness\. Every audio sample adds the 1\.0 value to whole screen, divided into the pixels \(the longer line, the darker line, but whole line value is always 1\.0\)\. The levels has the following meaning:
  * **Level black** \- the minimum value, which is interpreted as black\.
  * **Level while** \- the maximum value, which is interpreted as white\.
* **Decay Time** \- decimal \- **DT\-**, **DT\+** \- The time constant in milliseconds \(regardless the playback samplerate\), in which the screen decays to **1/e** of the value\. The value adjust the screen persistence and will affect the figure flickering and motion blur\.
* **Time Base** \- integer \- **TB\-**, **TB\+** \- Enable/disables and adjusts the time base instead of XY mode\. The value has the following meaning:
  * **Zero** \- The XY mode\.
  * **Non\-Zero** \- The time\-base mode\. The value is the fraction of buffer will be displayed\. The higher absolute value means, that shorter fragment will be displayed and you can observe the more details\. There is not any trigger and you should use the **Play forward** or **Play backward** to pause the recording or playback and use the four **Seek** buttons to move the currently displayed audio fragment\. The value sign has the following meaning:
    * **Negative** \- Display **left channel** within Left\-Right attribute or the **side channel** within Mid\-Side channel\. If the swap channel is enabled, the will display right or mid channel\.
    * **Positive** \- Display **right channel** within Left\-Right attribute or the **mid channel** within Mid\-Side channel\. If the swap channel is enabled, the will display left or side channel\.
* **Zoom** \- decimal \- **Z\-**, **Z\+** \- Zooms the visuals, you should adjust the zoom to the audio amplitude, but the larger display image will take more performance\.
* **Aspect Ratio** \- decimal \- **AR\-**, **AR\+** \- Sets the image aspect ratio as the horizontal to vertical ratio\.
* **Decay period** \- integer \- **DP\-**, **DP\+** \- There is not a visual parameter, but there is the computation parameter, which affect the performance and visual\. The number is amount of audio samples, between the decay is calculated\. For best results, set the lowest possible value without audio distortion and performance overweight\.
* **Window** \- integer \- **W\-**, **W\+** \- Sets the rendering window, ie\. the number of decay periods which will used to render the visuals\. In most cases, the best results gives the value **1**, but in some songs, the visualized figures may flicker\. Increasing the Window value reduces the flickering\.
* **Focus** \- integer \- **F\-**, **F\+** \- Adjusts the spot focus, which affects the spot size\. In the very high screen resolutions, increasing the focus may improve visuals visibility\.

# System settings

In the **System** panel, there are the some system settings, which are saved into the database:

## Screen decimation

You can decimate the screen resolution using the **Deci\-** and **Deci\+** buttons\. The 1 value gives the most accurate visuals, but requires more performance\. If the screen of your device has very high resolution, set the decimate to 2 or above to reduce performance requirements\. In most cases, use the value from 1 to 4, adjusted experimentally\.

## Audio buffer

The **Buf\-** and **Buf\+** changes the audio buffer which is used for the single rendering frame\. For best results, use the smallest buffer size as possible without audio distortion\. Increasing the buffer decreases the visuals framerate\.

## Volume

Set the playback volume using the **Vol\-** and **Vol\+** buttons\. The performance requirement will not be affected\.

## Playback list mode

If the song playback reaches the end, there will occur one of the following events depending on mode set by **PLM** button:


* **Loop** \- infinity loop of single song\.
* **Forward** \- move to next song, after the last item moves to the second item, omitting **Live audio**\.
* **Backward** \- move to previuos song, after the second item moves to the last item, omitting **Live audio**\.

The mode does not affect to **Live audio** working\.

## Fullscreen display

The button **Full** switches the web browser fullscreen mode\. To exit from fullscreen, click the **Full** again\.

## Reset settings and list

You can clear database by the **Reset** button\. The **Reset** will be have the following results:


* Remove all files\.
* Set the **Live audio** name and samplerate to default\.
* Set the **System** settings to default\.
* Set the **Osci1/Osci2** parameters to default\.

# Performance and smoothly

If the playback **audio distorts, stutters, or becomes choppy**, you should reduce the problem using the settings across the following table and test the results:

| Panel | Button\(s\) | Change recommendation |
| --- | --- | --- |
| System | Deci\-, Deci\+ | Increase decimate |
| System | Buf\-, Buf\+ | Increase buffer |
| Scope2 | Z\-, Z\+ | Decrease zoom |
| Scope2 | DP\-, DP\+ | Increase decay period |
| Scope2 | W\-, W\+ | Decrease window |
| Scope2 | F\-, F\+ | Decrease focus |

## Playback samplerate

The playback samplerate affects the performance requirements, so the recommended highest playback samplerate is 44100Hz or 48000Hz\. If you want to ply the file with very high samplerate, for instance 192000Hz, you should use 48000Hz instead of 96000Hz or 192000Hz\.

But, if you use 192000Hz as playback samplerate instead of 48000Hz, you should make following changes:


* **System** panel \- Increase buffer size four times by clicking **Buf\+** two times\.
* **Scope2** panel \- Increase decay period four times by clicking **DP\+** two times\.

Now, if playback is fluent, you can try to adjust these settings from table above in opposite direction to achieve best results\.




