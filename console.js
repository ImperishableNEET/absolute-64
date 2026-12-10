"use strict";

(() => {
  const { INPUT, CLOCK_HZ, createMachine } = A64;
  const PULSE_MS = 1000 / CLOCK_HZ;
  const byId = id => document.getElementById(id);
  const screen = byId("screen");
  const context = screen.getContext("2d", { alpha: false });
  const ledGrid = byId("led-grid");
  const arcade = ledGrid.closest(".arcade");
  // Centers measured on the square photographic atlas. Rows 0–1 are the
  // unpowered lenses, and rows 2–3 are their powered counterparts.
  const lensX = [163, 471, 779, 1088];
  const lensY = [171, 477, 784, 1090];
  const atlasPosition = center => `${100 * (center - 148) / (1254 - 296)}%`;
  const leds = Array.from({ length: 64 }, (_, index) => {
    const led = document.createElement("span");
    led.className = "led";
    const sample = (index + 3 * (index >> 3)) % 8;
    const x = atlasPosition(lensX[sample & 3]);
    const row = sample >> 2;
    const spread = index * 29 % 64 / 63;
    led.style.setProperty("--lens-off", `${x} ${atlasPosition(lensY[row])}`);
    led.style.setProperty("--lens-on", `${x} ${atlasPosition(lensY[row + 2])}`);
    led.style.setProperty("--lamp-x", `${(index * 13 % 17 - 8) / 12}px`);
    led.style.setProperty("--lamp-y", `${(index * 19 % 13 - 6) / 12}px`);
    led.style.setProperty("--lamp-turn", `${index * 11 % 29 - 14}deg`);
    led.style.setProperty("--lamp-size", String(.95 + (index * 7 % 19) / 190));
    led.style.setProperty("--lamp-hue", `${index * 11 % 9 - 4}deg`);
    led.style.setProperty("--lamp-plastic", String(.73 + (index * 5 % 17) / 65));
    led.style.setProperty("--lamp-output", String(.82 + spread * .36));
    led.style.setProperty("--lamp-cycle", `${1.9 + (index * 37 % 61) / 15}s`);
    led.style.setProperty("--lamp-delay", `-${(index * 53 % 83) / 20}s`);
    return led;
  });
  const hueSlider = byId("led-hue");
  const brightnessSlider = byId("led-brightness");
  ledGrid.append(...leds);
  const controller = [...document.querySelectorAll("[data-input]")];
  const logicalKeys = new Map([
    ["ArrowUp", INPUT.up], ["ArrowRight", INPUT.right],
    ["ArrowDown", INPUT.down], ["ArrowLeft", INPUT.left],
    ["KeyZ", INPUT.a], ["Space", INPUT.a]
  ]);
  const heldByDevice = new Map();
  const slots = new Map();
  const bitButtons = [];
  const speaker = A64Speaker.createSpeaker();
  let rom = null;
  const machine = createMachine();
  let powered = true;
  // A physical switch position is an input pin, independent of the RAM latch.
  let alternate = false;
  let paused = false;
  let raw = false;
  let pressed = 0;
  let lastWord;
  let lastImage;
  let nextPulse;

  const cartridgePreview = cartridge => cartridge.icon ?? cartridge.video(cartridge.boot);
  const cartridgeLabel = byId("cartridge-label");
  const cartridgeTitle = cartridgeLabel.parentElement;
  const fitCartridgeTitle = new ResizeObserver(() => {
    if (cartridgeLabel.offsetWidth) {
      const scale = Math.min(1, cartridgeTitle.clientWidth / cartridgeLabel.offsetWidth);
      cartridgeLabel.style.setProperty("--title-scale", scale);
    }
  });
  fitCartridgeTitle.observe(cartridgeTitle);
  fitCartridgeTitle.observe(cartridgeLabel);

  function paint(context, pattern) {
    context.fillStyle = "#000000";
    context.fillRect(0, 0, 8, 8);
    context.fillStyle = "#ffffff";
    for (let i = 0; i < 64; i++) {
      if (pattern & (1n << BigInt(i))) context.fillRect(i & 7, i >> 3, 1, 1);
    }
  }
  function tuneDisplay() {
    const hue = hueSlider.valueAsNumber;
    const brightness = brightnessSlider.valueAsNumber;
    const level = brightness / 100;
    arcade.style.setProperty("--led-hue", `${hue}deg`);
    ledGrid.style.setProperty("--led-exposure", String(.34 + .98 * level));
    ledGrid.style.setProperty("--led-glow", String(.78 * level));
    byId("led-hue-value").value = `${hue}°`;
    byId("led-brightness-value").value = `${brightness}%`;
  }
  function heldInput() {
    let held = 0;
    for (const mask of heldByDevice.values()) held |= mask;
    return held;
  }
  function refreshController() {
    const held = heldInput();
    for (const button of controller) {
      button.classList.toggle("active", Boolean(held & INPUT[button.dataset.input]));
      button.disabled = !rom || !powered || paused;
    }
  }
  function hold(device, mask) {
    if (!powered || paused || !rom || heldByDevice.has(device)) return;
    speaker.unlock();
    pressed |= mask & ~heldInput();
    heldByDevice.set(device, mask);
    refreshController();
  }
  function release(device) {
    heldByDevice.delete(device);
    refreshController();
  }
  function clearInput() {
    pressed = 0;
    heldByDevice.clear();
    refreshController();
  }
  function announce(value) {
    byId("announcement").textContent = value;
  }
  function modeInput() {
    return alternate ? INPUT.mode : 0;
  }
  function updateModePanel() {
    const label = rom?.modeLabels?.[Number(alternate)];
    const instructions = rom ? (alternate ? rom.alternateManual : rom.manual) : "Select a cartridge to start.";
    byId("mode-position").textContent = label ?? "—";
    byId("game-mode").setAttribute("aria-pressed", String(alternate));
    byId("instructions").textContent = instructions;
    return { label, instructions };
  }
  function draw() {
    const word = machine.word;
    const image = !powered ? 0n : (raw ? word : machine.video(rom));
    if (image !== lastImage) {
      lastImage = image;
      paint(context, image);
      for (let i = 0; i < leds.length; i++) {
        leds[i].classList.toggle("is-lit", Boolean(image & (1n << BigInt(i))));
      }
    }
    if (word !== lastWord) {
      lastWord = word;
      byId("word").value = `0x${word.toString(16).padStart(16, "0").toUpperCase()}`;
      for (let i = 0; i < bitButtons.length; i++) {
        bitButtons[i].setAttribute("aria-pressed", String(Boolean(word & (1n << BigInt(i)))));
      }
    }
    const gameStatus = rom ? rom.readout(word) : "NO CARTRIDGE";
    const status = !powered ? "POWER OFF" : (paused ? "PAUSED  ·  " : "") + gameStatus;
    if (byId("readout").textContent !== status) byId("readout").textContent = status;
  }
  function setPaused(value) {
    paused = powered && value;
    if (paused) speaker.stop();
    byId("pause").setAttribute("aria-pressed", String(paused));
    byId("pause").textContent = paused ? "Run" : "Pause";
    byId("step").disabled = !powered || !paused || !rom;
    nextPulse = undefined;
    clearInput();
    draw();
  }
  function setPower(value) {
    powered = value;
    if (!powered) speaker.stop();
    byId("power").setAttribute("aria-pressed", String(powered));
    byId("lamp").classList.toggle("off", !powered);
    for (const id of ["pause", "invert", "factory-reset"]) byId(id).disabled = !powered;
    byId("restart").disabled = !powered || !rom;
    byId("game-mode").disabled = !powered || !rom?.modeLabels;
    for (const button of bitButtons) button.disabled = !powered;
    // The standby-backed register retains the exact same word with video off.
    setPaused(false);
  }
  function insert(cartridge) {
    speaker.stop();
    rom = cartridge;
    if (rom) {
      speaker.unlock();
      if (rom.resetModeOnInsert) alternate = false;
      machine.boot(rom);
      if (alternate && rom.mode) machine.clock(rom, modeInput(), INPUT.mode);
    }
    const { instructions } = updateModePanel();
    byId("allocation").textContent = rom ?
      `${rom.layout.bits}/64 bits assigned by this cartridge · ${rom.layout.description}` :
      "The empty slot displays each bit as one pixel.";
    byId("cartridge-slot").hidden = !rom;
    cartridgeLabel.textContent = rom?.title ?? "";
    if (rom) paint(byId("cartridge-mark").getContext("2d"), cartridgePreview(rom));
    byId("eject").disabled = !rom;
    for (const [candidate, button] of slots) button.setAttribute("aria-pressed", String(candidate === cartridge));
    setPower(cartridge ? true : powered);
    if (rom) {
      focusScreen();
      announce(`${rom.title} inserted. ${instructions}`);
      speaker.play(88);
    } else {
      announce("Cartridge ejected.");
    }
  }

  function focusScreen() {
    screen.focus({ preventScroll: true });
    const bounds = screen.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      screen.closest(".deck").scrollIntoView({ block: "start" });
    }
  }

  for (let i = 0; i < 64; i++) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Bit ${i}`);
    button.setAttribute("aria-pressed", "false");
    button.title = `Bit ${i}`;
    button.addEventListener("click", () => {
      if (!powered) return;
      machine.flipBit(i);
      setPaused(true);
    });
    bitButtons.push(button);
    byId("bits").append(button);
  }
  for (const cartridge of A64_LIBRARY) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cart";
    button.dataset.cartridge = cartridge.id;
    button.setAttribute("aria-pressed", "false");
    const thumbnail = document.createElement("canvas");
    thumbnail.width = 8;
    thumbnail.height = 8;
    thumbnail.setAttribute("aria-hidden", "true");
    paint(thumbnail.getContext("2d"), cartridgePreview(cartridge));
    const title = document.createElement("strong");
    title.textContent = cartridge.title;
    button.append(thumbnail, title);
    button.addEventListener("click", () => insert(cartridge));
    slots.set(cartridge, button);
    byId("slots").append(button);
  }

  function clockCartridge(held = 0, edge = 0) {
    const before = machine.word;
    const input = held | modeInput();
    machine.clock(rom, input, edge);
    if (speaker.enabled) speaker.play(rom.note(before, machine.word, input | edge));
  }

  byId("power").addEventListener("click", () => {
    setPower(!powered);
    if (powered) {
      speaker.unlock();
      speaker.play(79);
    }
  });
  byId("sound").addEventListener("click", event => {
    speaker.setEnabled(!speaker.enabled);
    const button = event.currentTarget;
    button.setAttribute("aria-pressed", String(speaker.enabled));
    button.textContent = speaker.enabled ? "Sound on" : "Sound off";
    speaker.play(76);
  });
  byId("pause").addEventListener("click", () => setPaused(!paused));
  byId("game-mode").addEventListener("click", () => {
    if (!powered || !rom?.modeLabels) return;
    speaker.stop();
    alternate = !alternate;
    machine.clock(rom, modeInput(), INPUT.mode);
    if (rom.mode) setPaused(false);
    else draw();
    focusScreen();
    const { label, instructions } = updateModePanel();
    announce(`${label} selected. ${instructions}`);
  });
  byId("step").addEventListener("click", () => {
    speaker.unlock();
    clockCartridge();
    draw();
  });
  byId("eject").addEventListener("click", () => insert(null));
  byId("restart").addEventListener("click", () => {
    speaker.stop();
    if (rom.mode) machine.clock(rom, modeInput(), INPUT.mode);
    else machine.restart(rom);
    setPaused(false);
  });
  byId("invert").addEventListener("click", () => {
    machine.invert();
    setPaused(true);
    announce("All 64 bits inverted. The clock is paused.");
  });
  byId("factory-reset").addEventListener("click", () => {
    machine.reset();
    setPaused(true);
    announce("All 64 bits cleared. The clock is paused.");
  });
  byId("video-mode").addEventListener("click", () => {
    raw = !raw;
    byId("video-mode").setAttribute("aria-pressed", String(raw));
    byId("video-mode").textContent = raw ? "Cartridge video" : "View raw RAM";
    draw();
  });
  hueSlider.addEventListener("input", tuneDisplay);
  brightnessSlider.addEventListener("input", tuneDisplay);
  tuneDisplay();
  for (const button of controller) {
    const mask = INPUT[button.dataset.input];
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      hold(event.pointerId, mask);
    });
    for (const kind of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(kind, event => release(event.pointerId));
    }
    button.addEventListener("click", event => {
      if (event.detail === 0) {
        hold("controller-click", mask);
        release("controller-click");
      }
    });
  }
  window.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Escape" && powered && !event.repeat) {
      setPaused(!paused);
      return;
    }
    const mask = logicalKeys.get(event.code);
    if (!mask || !rom || !powered || paused || event.target.closest?.('input[type="range"]') ||
        (event.code === "Space" && event.target.closest?.("button"))) return;
    event.preventDefault();
    if (!event.repeat) hold(event.code, mask);
  });
  window.addEventListener("keyup", event => release(event.code));
  window.addEventListener("blur", () => {
    if (powered && rom) setPaused(true);
    else clearInput();
  });

  // The browser models the external oscillator and controller. The cartridge
  // never sees host time, input history, or anything beyond the current pulse.
  function frame(now) {
    if (powered && rom && !paused) {
      nextPulse ??= now + PULSE_MS;
      if (now >= nextPulse) {
        clockCartridge(heldInput() | pressed, pressed);
        pressed = 0;
        nextPulse += PULSE_MS;
        if (nextPulse < now) nextPulse = now + PULSE_MS;
        draw();
      }
    }
    requestAnimationFrame(frame);
  }
  setPower(true);
  requestAnimationFrame(frame);
})();
