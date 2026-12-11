"use strict";

(() => {
  const { INPUT, CLOCK_HZ, createMachine } = A64;
  const PULSE_MS = 1000 / CLOCK_HZ;
  const byId = id => document.getElementById(id);
  const screen = byId("screen");
  const context = screen.getContext("2d", { alpha: false });
  const ledGrid = byId("led-grid");
  const reflections = byId("reflections").getContext("2d");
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
  let modePosition = 0;
  const difficulty = byId("difficulty");
  let paused = false;
  let raw = false;
  let freshPresses = 0;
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
    drawReflections(lastImage ?? 0n);
  }

  // The inset screen occupies the middle two thirds of the optical overlay.
  // Each lamp lights its neighbors and throws a softer reflection onto nearby trim.
  function drawReflections(image) {
    const ctx = reflections;
    const hue = hueSlider.valueAsNumber;
    const level = brightnessSlider.valueAsNumber / 100;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (!image) return;
    function glow(x, y, radius, intensity) {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `hsla(${hue}, 100%, 53%, ${level * intensity})`);
      gradient.addColorStop(.45, `hsla(${hue}, 100%, 45%, ${level * intensity * .35})`);
      gradient.addColorStop(1, `hsla(${hue}, 100%, 38%, 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    for (let i = 0; i < 64; i++) {
      if (!(image & (1n << BigInt(i)))) continue;
      const column = i & 7;
      const row = i >> 3;
      const x = 99 + column * 30;
      const y = 88 + row * 26.25;
      const output = Number(leds[i].style.getPropertyValue("--lamp-output"));
      glow(x, y, 52, .16 * output);
      if (column === 0 || column === 7) glow(column ? 339 : 69, y, 47, .17 * output);
      if (row === 0 || row === 7) glow(x, row ? 299 : 61, 43, .17 * output);
    }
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
    }
  }
  function hold(device, mask) {
    if (heldByDevice.has(device)) return;
    speaker.unlock();
    if (mask === INPUT.a) {
      const cap = byId("action-key");
      cap.classList.remove("struck");
      void cap.offsetWidth;
      cap.classList.add("struck");
    }
    if (powered && rom && !paused && !(heldInput() & mask)) {
      const before = machine.word;
      const input = mask | modeInput();
      machine.press(rom, input);
      freshPresses |= mask;
      draw();
      if (speaker.enabled) speaker.play(rom.note(before, machine.word, input));
    }
    heldByDevice.set(device, mask);
    refreshController();
  }
  function release(device) {
    heldByDevice.delete(device);
    refreshController();
  }
  function clearInput() {
    freshPresses = 0;
    heldByDevice.clear();
    refreshController();
  }
  function announce(value) {
    byId("announcement").textContent = value;
  }
  // The shell remembers the hardware on the desk, never the register.
  const storageKey = "absolute64.hardware.v1";
  function saveHardware() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        power: powered, sound: speaker.enabled, mode: modePosition,
        difficulty: difficulty.valueAsNumber, cartridge: rom?.id ?? null
      }));
    } catch { /* Storage may be disabled for local files. */ }
  }
  const selectedMode = () => Math.min(modePosition, (rom?.modeLabels.length ?? 3) - 1);
  function modeInput() {
    const mode = [0, INPUT.mode, INPUT.mode3][selectedMode()];
    return mode | (difficulty.valueAsNumber * INPUT.level);
  }
  const leaflets = {
    pong: [
      "For the ball coming to your side, operate UP or DOWN. Press the round key to deliver the ball. The person receiving the ball shall have possession of the whole machine.",
      "1. CPU — Play with the apparatus. Each point obtained by you increases the speed. 2. TWO PERSONS — First obtaining 15 points wins. 3. RALLY — Count together the number of good returns. In 2 and 3, P2 begins at right. After striking, immediately transfer the apparatus to the other person.",
      "The figure indicates the length of your bat in lamps. At 1 the bat is very short. At 5 it is very convenient. The computer is supplied with a bat of equal length."
    ],
    snake: [
      "Direct the head by the four direction keys. On eating the solitary light, one section of body is supplied. At the length of 16 the snake has eaten sufficiently.",
      "1. WALLS — The head must not strike the boundary. 2. WRAPAROUND — On going out of one side, the head comes in again from the opposite side. In both cases do not eat your own person.",
      "At 1 the snake travels with greatest haste. At 5 it waits five clock beats for each movement. Ordinary speed is obtained at 3."
    ],
    "block-drop": [
      "Send the falling article to LEFT or RIGHT. UP turns it round. DOWN hastens the descent. Press the round key for immediate settlement. A row having no vacancy is taken away. At upper right the next article is shown, turned sideways if necessary.",
      "1. STANDARD — Seven articles of four squares each are supplied. Speed increases every five rows. 2. MINI — Small articles are supplied including one single square for the filling of inconvenient places.",
      "1 gives the quickest starting speed. 5 allows the longest consideration. In MINI the selected speed continues even when many rows have been disposed of."
    ],
    breakout: [
      "Move the bat by LEFT and RIGHT. Press the round key for dispatch of ball. Remove all twelve bricks. On losing the ball, the upper lights indicate the remaining lives and the figure below indicates bricks already removed.",
      "1. FIXED WALL — The bricks keep their proper places. 2. SHIFTING WALL — Each time the bat returns the ball, the two floors move in contrary directions.",
      "The selected number of lives is delivered at the beginning of play. A change of this switch commences a new game. Lives remaining in the former game cannot be carried over."
    ],
    life: [
      "Press the round key once for one generation. Hold for continued generations. The right side adjoins the left side. The top adjoins the bottom. Individual lamps may be arranged in the memory panel.",
      "1. LIFE — Three neighbours produce a new cell. Two or three maintain an existing cell. 2. SPARKS — Two neighbours light a vacant place. All formerly shining lamps go out.",
      "In this cassette the difficulty switch has another employment. Select 1 Block, 2 Blinker, 3 Glider, 4 Beacon or 5 R-pentomino. Press Restart to supply the selected pattern. Moving the switch alone does not disturb the present generation."
    ]
  };
  function showLeaflet(cartridge) {
    const [play, modes, setting] = leaflets[cartridge.id];
    byId("manual-title").textContent = cartridge.title;
    byId("manual-play").textContent = play;
    byId("manual-switches").textContent = cartridge?.modeLabels.length === 2 ?
      modes.replace("2. ", "2–3. ") : modes;
    byId("manual-level").textContent = setting;
  }
  function updateModePanel() {
    const label = rom?.modeLabels?.[selectedMode()];
    const manual = rom ? [rom.manual, rom.alternateManual, rom.thirdManual][selectedMode()] : "Select a cartridge to start.";
    const instructions = rom?.seed ? manual + " Restart loads the selected pattern." : manual;
    const level = difficulty.valueAsNumber;
    const setting = rom?.setting(level) ?? "Difficulty " + level;
    byId("difficulty-position").textContent = setting;
    difficulty.setAttribute("aria-valuetext", level + " · " + setting);
    const mode = byId("game-mode");

    mode.value = modePosition;
    mode.setAttribute("aria-valuetext", label ?? "Mode " + (modePosition + 1));
    byId("mode-position").textContent = label ?? "Mode " + (modePosition + 1);
    byId("instructions").textContent = instructions;

    return { label, instructions };
  }
  function draw() {
    const word = machine.word;
    const image = !powered ? 0n : raw ? word : A64Contacts.display(machine.video(rom));
    if (image !== lastImage) {
      lastImage = image;
      paint(context, image);
      drawReflections(image);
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
    const status = !powered ? "POWER OFF" : A64Contacts.fault && !raw ? "BAD CONTACT · CHECK CARTRIDGE" : (paused ? "PAUSED  ·  " : "") + gameStatus;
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
    byId("power").value = Number(powered);
    byId("power").setAttribute("aria-valuetext", powered ? "On" : "Off");

    for (const id of ["pause", "invert", "factory-reset"]) byId(id).disabled = !powered;
    byId("restart").disabled = !powered || !rom;

    for (const button of bitButtons) button.disabled = !powered;
    // The standby-backed register retains the exact same word with video off.
    setPaused(false);
  }
  function exchangePaper(cartridge, startup) {
    const paper = document.querySelector(".operating-notes");
    paper.getAnimations().forEach(animation => animation.cancel());
    paper.inert = !cartridge;
    const animate = !startup && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rest = { translate: "0px", opacity: 1 };
    const away = { translate: "min(5vw, 48px) 3px", opacity: 0 };
    function arrive() {
      paper.hidden = !cartridge;
      if (!cartridge) return;
      showLeaflet(cartridge);
      A64Paper.print(paper, cartridge.id);
      if (animate) paper.animate([away, rest], { duration: 155, easing: "ease-out" });
    }
    if (animate && !paper.hidden) {
      const exit = paper.animate([rest, away], {
        duration: cartridge ? 85 : 125, easing: "ease-in", fill: "forwards"
      });
      exit.onfinish = () => {
        exit.cancel();
        arrive();
      };
    } else arrive();
  }
  function insert(cartridge, startup = false) {
    if (!startup && rom) globalThis.A64Foley?.play("remove");
    exchangePaper(cartridge, startup);
    speaker.stop();
    rom = cartridge;
    A64Contacts.connect(rom?.id, slots.get(rom)?.dataset.dragInsert === "true");
    if (rom) {
      if (!startup) speaker.unlock();
      if (rom.seed) machine.boot({ boot: rom.seed(difficulty.valueAsNumber) });
      else machine.boot(rom);
      if (rom.mode) machine.clock(rom, modeInput(), INPUT.mode);
    }
    const { instructions } = updateModePanel();
    byId("allocation").textContent = rom ?
      `Memory map · ${rom.layout.bits} of 64 bits assigned` : "Raw display · one bit per lamp";
    const fields = byId("fields");
    fields.replaceChildren();
    for (const [key, width] of rom?.layout.fields ?? [["Display cells", 64]]) {
      const row = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = key.replace(/([A-Z])/g, " $1").toLowerCase();
      const count = document.createElement("dd");
      count.textContent = width;
      row.append(term, count);
      fields.append(row);
    }
    byId("cartridge-slot").hidden = !rom;
    cartridgeLabel.textContent = rom?.title ?? "";
    if (rom) paint(byId("cartridge-mark").getContext("2d"), cartridgePreview(rom));
    byId("eject").disabled = !rom;
    for (const [candidate, button] of slots) button.setAttribute("aria-pressed", String(candidate === cartridge));
    setPower(powered);
    if (startup) return;
    saveHardware();
    if (rom) {
      focusScreen();
      announce(`${rom.title} inserted. ${instructions}`);
      globalThis.A64Foley?.play("seat");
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
    button.addEventListener("click", () => {
      if (cartridge !== rom || button.dataset.dragInsert === "true" || A64Contacts.fault) insert(cartridge);
      else focusScreen();
    });
    slots.set(cartridge, button);
    byId("slots").append(button);
  }

  function clockCartridge(held = 0, edge = 0) {
    const before = machine.word;
    const input = held | modeInput();
    machine.clock(rom, input, edge);
    if (speaker.enabled) speaker.play(rom.note(before, machine.word, input | edge));
  }

  byId("power").addEventListener("input", event => {
    setPower(Boolean(event.target.valueAsNumber));
    if (powered) {
      speaker.unlock();
      speaker.play(79);
    }
  });
  byId("sound").setAttribute("aria-valuetext", "On");
  byId("sound").addEventListener("input", event => {
    speaker.setEnabled(Boolean(event.target.valueAsNumber));
    event.target.setAttribute("aria-valuetext", speaker.enabled ? "On" : "Off");
    if (powered) speaker.play(76);
  });
  byId("pause").addEventListener("click", () => setPaused(!paused));
  difficulty.addEventListener("input", () => {
    updateModePanel();
  });
  difficulty.addEventListener("change", () => {
    if (!rom) return;
    if (!rom.seed) {
      speaker.stop();
      machine.clock(rom, modeInput(), INPUT.mode);
      setPaused(false);
    }
    announce(byId("difficulty-position").textContent);
  });
  byId("game-mode").addEventListener("change", event => {
    modePosition = event.target.valueAsNumber;
    if (!rom) return updateModePanel();
    speaker.stop();
    machine.clock(rom, modeInput(), INPUT.mode);
    if (rom.mode) setPaused(false);
    else draw();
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
    else if (rom.seed) machine.boot({ boot: rom.seed(difficulty.valueAsNumber) });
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
  updateModePanel();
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
    if (!mask || (event.code.startsWith("Arrow") && event.target.closest?.('input[type="range"]')) ||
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
        // The controller already delivered the leading edge synchronously.
        clockCartridge(heldInput() & ~freshPresses);
        freshPresses = 0;
        nextPulse += PULSE_MS;
        if (nextPulse < now) nextPulse = now + PULSE_MS;
        draw();
      }
    }
    requestAnimationFrame(frame);
  }
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch {}
  powered = saved?.power !== false;
  if (saved?.sound === false) speaker.setEnabled(false);
  byId("sound").value = Number(speaker.enabled);
  byId("sound").setAttribute("aria-valuetext", speaker.enabled ? "On" : "Off");
  if ([0, 1, 2].includes(saved?.mode)) modePosition = saved.mode;
  difficulty.value = [1, 2, 3, 4, 5].includes(saved?.difficulty) ? saved.difficulty : 3;
  const initial = saved?.cartridge === null ? null :
    A64_LIBRARY.find(cart => cart.id === saved?.cartridge) ?? A64_LIBRARY[0];
  if (initial) A64Contacts.clean(initial.id);
  insert(initial, true);
  document.querySelector(".device-controls").addEventListener("change", saveHardware);
  requestAnimationFrame(frame);
})();
