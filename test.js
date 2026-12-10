"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./machine.js");
require("./cartridges.js");

const { INPUT, WORD_MASK, createMachine, fields, pixel, population } = A64;
const [pong, snake, breakout, life] = A64_LIBRARY;

test("there is one writable 64-bit word for CPU, video, and manual edits", () => {
  const hardware = createMachine();
  const rom = Object.freeze({
    boot: (1n << 64n) | 1n,
    next: word => word + 1n,
    video: word => word << 1n
  });
  hardware.boot(rom);
  assert.equal(hardware.word, 1n);
  assert.equal(hardware.video(), 1n);
  assert.equal(hardware.video(rom), 2n);
  assert.equal(hardware.word, 1n, "the video signal must not modify the word");
  hardware.invert();
  assert.equal(hardware.word, WORD_MASK ^ 1n);
  hardware.flipBit(0);
  assert.equal(hardware.word, WORD_MASK);
  hardware.clock(rom);
  assert.equal(hardware.word, 0n);
  hardware.flipBit(63);
  assert.equal(hardware.video(), pixel(7, 7));
  assert.equal(hardware.video(rom), 0n, "video also has exactly 64 pixel bits");
  hardware.reset();
  assert.equal(hardware.word, 0n);
  assert.throws(() => hardware.flipBit(64), RangeError);
  assert.throws(() => fields({ x: 33, y: 32 }), RangeError);
});

test("Tennis can be won against the CPU and its victory tune lives in the register", () => {
  const hardware = createMachine();
  hardware.boot(pong);
  assert.equal(hardware.video(pong), pixel(0, 1) | pixel(0, 2) | pixel(4, 4) | pixel(7, 6) | pixel(7, 7));
  let previous;
  for (let tick = 0; tick < 600; tick++) {
    previous = hardware.word;
    hardware.clock(pong, INPUT.up | INPUT.a, INPUT.a);
    if (pong.readout(hardware.word).includes("YOU WIN")) break;
  }
  assert.match(pong.readout(hardware.word), /YOU 15  \/  CPU 0  ·  YOU WIN/);
  const melody = [pong.note(previous, hardware.word)];
  const restored = createMachine();
  for (let bit = 0; bit < 64; bit++) {
    if (hardware.word & (1n << BigInt(bit))) restored.flipBit(bit);
  }
  for (let i = 0; i < 9; i++) {
    previous = hardware.word;
    hardware.clock(pong);
    restored.clock(pong);
    assert.equal(restored.word, hardware.word);
    melody.push(pong.note(previous, hardware.word));
  }
  assert.deepEqual(melody, [76, 75, 76, 75, 76, 71, 74, 72, 69, undefined]);
  hardware.clock(pong, INPUT.a, INPUT.a);
  assert.equal(hardware.word, pong.boot);
});

test("the Tennis CPU moves by itself and returns balls for points", () => {
  const hardware = createMachine();
  hardware.boot(pong);
  assert.equal(pong.mode(hardware.word), 0);
  hardware.clock(pong, INPUT.a, INPUT.a);
  for (let i = 0; i < 4; i++) hardware.clock(pong);
  assert.ok(hardware.video(pong) & pixel(7, 5), "CPU moves without a second controller");
  for (let i = 0; i < 200; i++) hardware.clock(pong, INPUT.a, INPUT.a);
  assert.match(pong.readout(hardware.word), /CPU [1-9]/);
});

test("Rally hands the D-pad to the receiver immediately after a return", () => {
  const hardware = createMachine();
  hardware.boot(pong);
  hardware.clock(pong, 0, INPUT.mode);
  assert.equal(pong.mode(hardware.word), 1);
  hardware.clock(pong, INPUT.up);
  assert.ok(hardware.video(pong) & pixel(7, 5));
  assert.ok(hardware.video(pong) & pixel(0, 1));
  hardware.clock(pong, INPUT.down);
  hardware.clock(pong, INPUT.a, INPUT.a);
  for (let i = 0; i < 6; i++) hardware.clock(pong);
  assert.match(pong.readout(hardware.word), /RALLY 1  ·  LEFT PADDLE/);
  hardware.clock(pong, INPUT.down);
  assert.ok(hardware.video(pong) & pixel(0, 3));
  assert.ok(hardware.video(pong) & pixel(7, 7));
  hardware.restart(pong);
  assert.match(pong.readout(hardware.word), /RALLY 0  ·  RIGHT PADDLE  ·  A TO SERVE/);
  hardware.clock(pong, 0, INPUT.mode);
  assert.equal(hardware.word, pong.boot);
});

test("Growing Snake grows after eating, refuses reverse, and detects walls", () => {
  const hardware = createMachine();
  hardware.boot(snake);
  let previous;
  for (let tick = 0; tick < 9; tick++) {
    previous = hardware.word;
    hardware.clock(snake, INPUT.left, INPUT.left);
  }
  assert.match(snake.readout(hardware.word), /^LENGTH 4\/16$/);
  assert.equal(snake.note(previous, hardware.word), 86);
  for (let tick = 0; tick < 6; tick++) {
    previous = hardware.word;
    hardware.clock(snake);
  }
  assert.match(snake.readout(hardware.word), /COLLISION/);
  assert.equal(snake.note(previous, hardware.word), 62);
  previous = hardware.word;
  assert.ok(previous & pixel(7, 7));
  hardware.clock(snake);
  assert.equal(hardware.word, previous ^ pixel(7, 7));
  assert.equal(snake.note(previous, hardware.word), 54);
  assert.equal(snake.note(hardware.word, hardware.word), undefined);
  hardware.clock(snake, INPUT.a, INPUT.a);
  assert.equal(hardware.word, snake.boot);
});

test("Brick Breaker launches, breaks bricks, and loses lives on paddle misses", () => {
  const hardware = createMachine();
  hardware.boot(breakout);
  hardware.clock(breakout, INPUT.a, INPUT.a);
  for (let tick = 0; tick < 44; tick++) hardware.clock(breakout, INPUT.left);
  assert.doesNotMatch(breakout.readout(hardware.word), /BRICKS 12/);
  assert.match(breakout.readout(hardware.word), /LIVES 2/);
});

test("clearing Brick Breaker's last brick clocks the ROM jingle to completion", () => {
  const hardware = createMachine();
  hardware.boot(breakout);
  const input = { R: INPUT.right, L: INPUT.left, A: INPUT.a };
  // A winning run from the shipped boot word, one input letter per clock pulse.
  const run = "ARRRAAAAAAAAAAAAAAAAAALALLLLAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARRRRRAAAAAAAAAAAALLLLL";
  let previous;
  for (const button of run) {
    previous = hardware.word;
    hardware.clock(breakout, input[button], input[button]);
  }
  assert.match(breakout.readout(hardware.word), /BRICKS 0  ·  CLEARED/);
  const melody = [breakout.note(previous, hardware.word)];
  for (let i = 0; i < 14; i++) {
    previous = hardware.word;
    hardware.clock(breakout);
    melody.push(breakout.note(previous, hardware.word));
  }
  assert.deepEqual(melody, [71, 69, 68, 69, 72, 74, 72, 71, 72, 76, 77, 76, 75, 76, undefined]);
});

test("Cellular Automaton uses all 64 bits directly and advances a toroidal blinker", () => {
  const hardware = createMachine();
  for (const bit of [31, 24, 25]) hardware.flipBit(bit);
  const original = hardware.word;
  assert.equal(hardware.video(life), original);
  hardware.clock(life);
  assert.equal(hardware.word, original);
  hardware.clock(life, 0, INPUT.a);
  assert.equal(hardware.word, pixel(0, 2) | pixel(0, 3) | pixel(0, 4));
  assert.equal(life.note(original, hardware.word, INPUT.a), 67);
  assert.equal(life.note(original, 0n, INPUT.a), 60);
  assert.equal(life.note(hardware.word, hardware.word, 0), undefined);
  hardware.clock(life, INPUT.a);
  assert.equal(hardware.word, original);
  assert.equal(population(hardware.word), 3);
});

test("every cartridge handles arbitrary register edits without extra state", () => {
  for (const rom of A64_LIBRARY) {
    const hardware = createMachine();
    hardware.boot(rom);
    for (let bit = 0; bit < 64; bit++) {
      hardware.flipBit(bit);
      hardware.invert();
      const video = hardware.video(rom);
      assert.ok(typeof video === "bigint" && video >= 0n && video <= WORD_MASK);
      const word = hardware.word;
      const input = 1 << (bit % 6);
      hardware.clock(rom, input, input);
      assert.equal(hardware.word, A64.u64(rom.next(word, input, input)));
      assert.equal(hardware.video(rom), A64.u64(rom.video(hardware.word)));
    }
  }
});
