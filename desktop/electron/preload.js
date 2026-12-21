'use strict';
/* Nothing is exposed on purpose: the UI talks to http://127.0.0.1 only.
   Keeping the bridge empty is what makes contextIsolation + sandbox meaningful. */
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('flashdroid', {
  desktop: true,
  platform: process.platform,
});
