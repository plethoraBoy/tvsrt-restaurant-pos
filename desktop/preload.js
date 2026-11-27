const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("pos", { version: "1.0.0" });