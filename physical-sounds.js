"use strict";

// Physical handling lives outside the cartridge, like moving the real switches.
// Media elements let a downloaded copy play its sibling WAVs under file://.
(() => {
  const sounds = new Map();
  const base = new URL("assets/foley/", document.currentScript.src);
  for (const name of ["seat", "remove", "shake", "away", "switch", "step"]) {
    const clip = new Audio(new URL(name + ".wav", base).href);
    clip.preload = "auto";
    sounds.set(name, clip);
  }

  function unlock() {
    // Prime the actual elements during a gesture for mobile autoplay policies.
    for (const clip of sounds.values()) {
      if (!clip.paused) continue;
      clip.play().catch(() => {});
      clip.pause();
      clip.currentTime = 0;
    }
    for (const event of gestures) window.removeEventListener(event, unlock, true);
  }
  const gestures = ["pointerdown", "keydown", "touchend"];
  for (const event of gestures) window.addEventListener(event, unlock, true);

  function play(name) {
    const clip = sounds.get(name);
    if (!clip) return;
    clip.currentTime = 0;
    clip.play().catch(() => {});
  }

  globalThis.A64Foley = Object.freeze({ play });
})();
