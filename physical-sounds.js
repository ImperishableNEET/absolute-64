"use strict";

// Physical handling lives outside the cartridge, like moving the real switches.
// Media elements let a downloaded copy play its sibling WAVs under file://.
(() => {
  const sounds = new Map();
  const base = new URL("assets/foley/", document.currentScript.src);
  for (const name of ["seat", "remove", "shake", "away", "switch", "step"]) {
    const url = new URL(name + ".wav", base);
    if (url.protocol !== "file:" && name !== "switch" && name !== "step") url.search = "v=2";
    const clip = new Audio(url.href);
    clip.preload = "auto";
    sounds.set(name, clip);
  }

  // Loading is silent. A user gesture only plays its own mechanical cue.
  let pendingSeat;
  function cancelSeat() {
    clearTimeout(pendingSeat);
    pendingSeat = undefined;
  }
  window.addEventListener("blur", cancelSeat);
  window.addEventListener("pagehide", cancelSeat);
  function play(name) {
    if (name === "remove" && pendingSeat !== undefined) return cancelSeat();
    if (name === "seat") cancelSeat();
    if (name === "seat" && !sounds.get("remove").paused) {
      pendingSeat = setTimeout(() => {
        pendingSeat = undefined;
        start("seat");
      }, 135);
      return;
    }
    start(name);
  }

  function start(name) {
    const clip = sounds.get(name);
    if (!clip) return;
    clip.currentTime = 0;
    clip.play().catch(() => {});
  }

  globalThis.A64Foley = Object.freeze({ play });
})();
