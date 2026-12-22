FLASHDROID (Windows)

1. Unzip this folder somewhere permanent (e.g. C:\Users\you\Flashdroid).
2. Install Node.js 22.15+ from https://nodejs.org  (LTS installer, tick "add to PATH").
3. Double-click Flashdroid.bat.

A minimised "FLASHDROID backend" console window holds the local server; close it to
stop FLASHDROID. The UI opens in a Chrome/Edge app window at http://127.0.0.1:8756.

SmartScreen / Defender
----------------------
The .bat is a plain text script, not a signed binary. If Windows warns, choose
"More info" -> "Run anyway". You can read the whole script in Notepad first.

USB drivers
-----------
Fastboot needs the Google USB driver, and WinUSB bound to "Android Bootloader
Interface" (use Zadig if fastboot is not detected). ADB needs the ADB driver.
The in-app Drivers page lists the exact steps.
