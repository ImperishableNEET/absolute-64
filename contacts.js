"use strict";

// Dirt belongs to the removable plastic cartridge, outside the emulated register.
globalThis.A64Contacts = (() => {
  const dusty = new Set(A64_LIBRARY.filter(() => Math.random() < .08).map(rom => rom.id));
  let fault = false;
  let shaking;

  function showDust(flight) {
    if (!dusty.has(flight.dataset.cartridge)) return;
    const dust = document.createElement("div");
    dust.className = "pin-dust";
    for (let i = 0; i < 32; i++) {
      const speck = document.createElement("i");
      speck.style.left = (i % 3 * 33 + Math.random() * 23) + "%";
      speck.style.top = Math.random() * 80 + "%";
      speck.style.transform = `rotate(${Math.random() * 180}deg) scale(${.45 + Math.random()})`;
      dust.append(speck);
    }
    flight.append(dust);
    shaking = { flight, dust, turns: 0 };
  }
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.classList?.contains("cart-flight")) showDust(node);
      }
    }
    if (!shaking?.flight.isConnected) shaking = null;
  }).observe(document.body, { childList: true });

  window.addEventListener("pointermove", event => {
    if (!shaking || !event.isPrimary) return;
    const s = shaking;
    const now = event.timeStamp;
    if (!s.last || now - s.last > 450) {
      s.x = event.clientX;
      s.y = event.clientY;
      s.last = now;
      s.turns = 0;
      s.direction = 0;
      return;
    }
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    const direction = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 2 * Math.sign(dy);
    if (direction === -s.direction) s.turns++;
    s.direction = direction;
    s.x = event.clientX;
    s.y = event.clientY;
    s.last = now;
    if (s.turns < 2) return;
    globalThis.A64Foley?.play("shake");
    dusty.delete(s.flight.dataset.cartridge);
    s.dust.classList.add("dislodged");
    shaking = null;
  });

  return Object.freeze({
    clean(id) { dusty.delete(id); },
    get fault() { return fault; },
    connect(id, dragged) { fault = dragged && dusty.has(id); },
    display(image) {
      if (!fault) return image;
      // A missing data line duplicates alternate columns on the LED matrix.
      const columns = image & 0x5555555555555555n;
      return columns | (columns << 1n) | 0x0008000000080000n;
    }
  });
})();
