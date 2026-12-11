"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
require("./machine.js");
require("./cartridges.js");

const { INPUT, WORD_MASK, createMachine, fields, pixel, population } = A64;
const [pong, snake, blockDrop, breakout, life] = A64_LIBRARY;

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
  assert.equal(hardware.video(pong), pixel(0, 1) | pixel(0, 2) | pixel(0, 3) | pixel(4, 4) | pixel(7, 5) | pixel(7, 6) | pixel(7, 7));
  hardware.clock(pong, 2 * INPUT.level, INPUT.mode);
  const start = hardware.word;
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
  assert.equal(hardware.word, start);
});

test("the Tennis CPU moves by itself and returns balls for points", () => {
  const hardware = createMachine();
  hardware.boot(pong);
  assert.equal(pong.mode(hardware.word), 0);
  hardware.clock(pong, INPUT.a, INPUT.a);
  for (let i = 0; i < 4; i++) hardware.clock(pong);
  assert.ok(hardware.video(pong) & pixel(7, 5), "CPU moves without a second controller");
  for (let i = 0; i < 200; i++) hardware.clock(pong, INPUT.down | INPUT.a, INPUT.a);
  assert.match(pong.readout(hardware.word), /CPU [1-9]/);
});

test("CPU Tennis gains one step per 32 ticks for every player point", () => {
  for (let leftScore = 0; leftScore < 15; leftScore++) {
    let state = { ...pong.layout.unpack(pong.boot), leftScore, rightScore: 14, phase: 0 };
    let steps = 0;
    for (let tick = 0; tick < 32; tick++) {
      // Keep the ball away from the paddles while measuring its clock.
      const before = pong.layout.pack({ ...state, x: 3 });
      state = pong.layout.unpack(pong.next(before, 0, 0));
      if (state.x === 4) steps++;
    }
    assert.equal(steps, 8 + leftScore);
  }
});

test("Rally shows the score, then the receiving player, then waits for a serve", () => {
  for (const rightward of [0, 1]) {
    const miss = pong.layout.pack({ initialized: 1, rally: 1, rightward, leftScore: 3,
      x: rightward ? 6 : 1, y: 5, downward: 1, divider: 3 });
    let word = pong.next(miss, 0, 0);
    assert.equal(pong.layout.unpack(word).x, rightward ? 3 : 4);
    const score = pong.video(word);
    for (let tick = 0; tick < 8; tick++) {
      assert.equal(pong.video(word), score);
      word = pong.next(word, 0, 0);
    }
    assert.ok(pong.readout(word).startsWith(rightward ? "RDY P2" : "RDY P1"));
    assert.equal(pong.video(word), rightward ? 0xe26e8a6e004d55aen : 0x11171517004d55aen);
    const cue = pong.video(word);
    assert.equal(cue & 0xff000000n, 0n);
    const blankEdge = rightward ? 0x0101010100000000n : 0x8080808000000000n;
    assert.equal(cue & blankEdge, 0n);
    for (let tick = 0; tick < 7; tick++) {
      assert.equal(pong.video(word), cue);
      word = pong.next(word, 0, 0);
    }
    assert.equal(population(pong.video(word)), 7);
    assert.equal(pong.next(word, 0, 0), word);
    assert.equal(pong.layout.unpack(pong.next(word, INPUT.a, INPUT.a)).phase, 0);
  }
});

test("Rally hands the D-pad to the receiver immediately after a return", () => {
  const hardware = createMachine();
  hardware.boot(pong);
  hardware.clock(pong, INPUT.mode3, INPUT.mode);
  assert.equal(pong.mode(hardware.word), 2);
  assert.match(pong.readout(hardware.word), /RDY P2/);
  for (let i = 0; i < 7; i++) hardware.clock(pong);
  for (let i = 0; i < 2; i++) hardware.clock(pong, INPUT.down);
  assert.ok(hardware.video(pong) & pixel(7, 5));
  assert.ok(hardware.video(pong) & pixel(0, 3));
  hardware.clock(pong, INPUT.down);
  hardware.clock(pong, INPUT.a, INPUT.a);
  for (let i = 0; i < 12; i++) hardware.clock(pong);
  assert.match(pong.readout(hardware.word), /RALLY 0  ·  RIGHT PADDLE/);
  hardware.clock(pong);
  assert.match(pong.readout(hardware.word), /RALLY 1  ·  LEFT PADDLE/);
  hardware.clock(pong, INPUT.down);
  assert.ok(hardware.video(pong) & pixel(0, 4));
  assert.ok(hardware.video(pong) & pixel(7, 7));
  hardware.restart(pong);
  assert.match(pong.readout(hardware.word), /RDY P2  ·  RIGHT PADDLE  ·  Z TO SERVE/);
  hardware.clock(pong, 0, INPUT.mode);
  assert.equal(hardware.word, pong.boot);
});

test("2 Player awards points, hands off, and ends at 15 without resetting the score on serve", () => {
  const { pack, unpack } = pong.layout;
  const start = pong.next(pong.boot, INPUT.mode, INPUT.mode);
  assert.equal(pong.mode(start), 1);
  for (const rightward of [0, 1]) {
    const miss = pack({ ...unpack(start), rightward, phase: 0, divider: 3, jingle: 0,
      x: rightward ? 6 : 1, y: 5, downward: 1, streak: 10 });
    let word = pong.next(miss, 0, 0);
    for (let i = 0; i < 8; i++) word = pong.next(word, 0, 0);
    assert.ok(pong.readout(word).startsWith(rightward ? "RDY P2" : "RDY P1"));
    assert.equal(pong.video(word), rightward ? 0xe26e8a6e004d55aen : 0x11171517004d55aen);
    const served = unpack(pong.next(word, INPUT.a, INPUT.a));
    assert.deepEqual([served.leftScore, served.rightScore, served.streak], [rightward, 1 - rightward, 0]);
    const final = pong.next(pack({ ...unpack(miss), leftScore: 14, rightScore: 14 }), 0, 0);
    assert.ok(pong.readout(final).includes(rightward ? "P1 WINS" : "P2 WINS"));
    assert.equal(pong.next(final, INPUT.a, INPUT.a), start);
  }
});

test("both shared modes gain a quarter step every two hits up to five steps per second", () => {
  for (const rally of [0, 1]) {
    for (const count of [0, 1, 2, 12, 19, 20, 25]) {
      let s = { initialized: 1, rally, competitive: 1 - rally, rightward: 1,
        streak: rally ? 0 : count, leftScore: count & 15, rightScore: count >> 4 };
      let steps = 0;
      for (let tick = 0; tick < 32; tick++) {
        s = pong.layout.unpack(pong.next(pong.layout.pack({ ...s, x: 3 }), 0, 0));
        if (s.x === 4) steps++;
      }
      assert.equal(steps, 10 + Math.min(10, count >> 1));
    }
  }
});

test("the five switch positions set reach, lives, snake speed and gravity", () => {
  for (let level = 1; level <= 5; level++) {
    const input = level * INPUT.level;
    const boot = rom => rom.next(rom.boot, input, INPUT.mode);
    const court = pong.video(boot(pong));
    assert.equal(population(court & 0x0101010101010101n), level);
    assert.equal(population(court & 0x8080808080808080n), level);
    for (let row = 0; row < 8; row++) {
      const approaching = pong.layout.pack({ initialized: 1, length: level, rightPaddle: 1,
        x: 6, y: row ? row - 1 : 1, downward: Number(row > 0), rightward: 1, divider: 3 });
      const result = pong.layout.unpack(pong.next(approaching, 0, 0));
      const covered = row >= result.rightPaddle && row < result.rightPaddle + level;
      assert.equal(result.leftScore, Number(!covered));
      assert.ok(result.rightPaddle <= 8 - level);
    }
    assert.equal(breakout.layout.unpack(breakout.restart(boot(breakout))).lives, level);
    const score = breakout.layout.pack({ initialized: 1, phase: 1, divider: 1, lives: level });
    assert.equal(population(breakout.video(score) & 255n), level);
    for (const [rom, ticks, key] of [[snake, level, "head"], [blockDrop, level + 1, "y"]]) {
      let word = boot(rom);
      const initial = rom.layout.unpack(word)[key];
      for (let i = 0; i < ticks; i++) {
        assert.equal(rom.layout.unpack(word)[key], initial);
        word = rom.next(word, input, 0);
      }
      assert.notEqual(rom.layout.unpack(word)[key], initial);
    }
  }
  assert.equal(life.seed(3), life.boot);
  assert.equal(new Set([1, 2, 3, 4, 5].map(life.seed)).size, 5);
});

test("Tennis renders scores from the latch between serves and returns to the court on serve", () => {
  const waiting = pong.layout.unpack(pong.boot);
  const cpuScore = pong.layout.pack({ ...waiting, leftScore: 15, rightScore: 14, phase: 2 });
  const rallyScore = pong.layout.pack({ ...waiting, leftScore: 15, rightScore: 15, rally: 1 });
  const rows = word => {
    const pattern = pong.video(word);
    return Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 8 }, (_, x) => pattern & pixel(x, y) ? "#" : ".").join(""));
  };
  assert.deepEqual(rows(cpuScore), [
    "#.##....", "#..##...", "#.###...", "........",
    "........", "...#.#.#", "...#.###", "...#...#"
  ]);
  assert.deepEqual(rows(pong.layout.pack({ ...waiting, rightScore: 1 })), [
    "###.....", "#.#.....", "#.#.....", "#.#...#.",
    "###..##.", "......#.", "......#.", ".....###"
  ]);
  assert.deepEqual(rows(pong.layout.pack({ ...waiting, leftScore: 7, rightScore: 10 })), [
    "###.....", "..#.....", "..#.....", "..##.###",
    "..##.#.#", "...#.#.#", "...#.#.#", "...#.###"
  ]);
  assert.deepEqual(rows(rallyScore), [
    "........", "##.##.##", ".#.#..#.", "##.##.##",
    "#...#..#", "##.##.##", "........", "........"
  ]);
  const rallyTwelve = pong.layout.pack({ ...waiting, leftScore: 12, rally: 1 });
  assert.deepEqual(rows(rallyTwelve), [
    "........", ".#..###.", "##....#.", ".#..###.",
    ".#..#...", ".#..#...", "###.###.", "........"
  ]);
  const served = pong.next(rallyScore, INPUT.a, INPUT.a);
  assert.match(pong.readout(served), /^RALLY 0/);
  assert.equal(population(pong.video(served)), 7);
});

test("Rally distinguishes every count, widens looped digits and lights the middle of 3", () => {
  const display = n => pong.video(pong.layout.pack({
    initialized: 1, rally: 1, phase: 1, leftScore: n & 15, rightScore: n >> 4
  }));
  const scores = Array.from({ length: 255 }, (_, i) => display(i + 1));
  assert.equal(new Set(scores).size, 255);
  for (const score of scores.slice(0, 99)) {
    assert.equal(score & 0xff000000000000ffn, 0n);
    for (let y = 1; y <= 6; y++) assert.ok(score & (255n << BigInt(y * 8)));
  }
  assert.ok(display(223) & pixel(6, 3));
  for (const n of [218, 219]) {
    assert.equal((display(n) >> 16n) & 255n, 0b10101010n);
    const middle = n === 218 ? 0b01001011n : 0b11101011n;
    assert.equal((display(n) >> 24n) & 255n, middle);
  }
  assert.ok(display(188) & pixel(7, 7));
  for (const n of [166, 206, 226, 249]) {
    const rows = n === 249 ? [7n, 5n, 7n, 4n, 3n] : [6n, 1n, 7n, 5n, 7n];
    rows.forEach((row, i) => assert.equal((display(n) >> BigInt((3 + i) * 8 + 5)) & 7n, row));
  }
  for (const x of [2, 5]) {
    const top = x === 2 ? 0 : 3;
    const four = [5n, 5n, 7n, 4n, 4n];
    four.forEach((row, i) => assert.equal((display(244) >> BigInt((top + i) * 8 + x)) & 7n, row));
  }
  for (const [count, x, y] of [[100, 2, 0], [100, 5, 3], [200, 2, 0], [200, 5, 3],
    [208, 2, 0], [209, 2, 0], [250, 5, 3]]) {
    const rows = [7n, 5n, 5n, 5n, 7n];
    rows.forEach((row, i) => assert.equal((display(count) >> BigInt((y + i) * 8 + x)) & 7n, row));
  }
});

test("Snake, Block Drop and Brick Breaker score from the existing register", () => {
  const score = n => pong.video(pong.layout.pack({
    initialized: 1, rally: 1, phase: 1, leftScore: n & 15, rightScore: n >> 4
  }));
  for (const mode of [0, 1]) {
    const win = snake.layout.pack({initialized: 1, wrap: mode, phase: 1, lengthMinusOne: 15});
    assert.equal(snake.video(win), score(16));
    const jam = blockDrop.layout.pack({initialized: 1, mini: mode, gameOver: 1, cleared: 15});
    assert.equal(blockDrop.video(jam), score(15));
    const miss = breakout.layout.pack({initialized: 1, shifting: mode, bricks: 3,
      lives: 3, x: 1, y: 6, downward: 1, paddle: 4, divider: 1});
    const waiting = breakout.next(miss, 0, 0);
    assert.equal(breakout.video(waiting), (score(10) << 8n) | pixel(2, 0) | pixel(4, 0));
    assert.equal(breakout.next(waiting, INPUT.left, 0), waiting);
    const aim = breakout.next(waiting, INPUT.left, INPUT.left);
    assert.equal(breakout.layout.unpack(aim).phase, 1);
    assert.ok(breakout.video(aim) & pixel(3, 7));
    assert.equal(breakout.layout.unpack(breakout.next(waiting, INPUT.a, INPUT.a)).phase, 0);
  }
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
  assert.equal(snake.layout.unpack(previous).pending, 1);
  hardware.clock(snake);
  assert.equal(hardware.word, snake.layout.pack({ ...snake.layout.unpack(previous), pending: 0 }));
  assert.equal(snake.note(previous, hardware.word), 54);
  assert.equal(snake.note(hardware.word, hardware.word), undefined);
  hardware.clock(snake, INPUT.a, INPUT.a);
  assert.equal(hardware.word, snake.boot);
});

test("Wraparound Snake crosses an edge and preserves its mode within 64 bits", () => {
  const hardware = createMachine();
  hardware.boot(snake);
  hardware.clock(snake, INPUT.mode, INPUT.mode);
  const wrapBoot = hardware.word;
  assert.equal(snake.layout.bits, 64);
  assert.equal(snake.mode(wrapBoot), 1);
  for (let tick = 0; tick < 15; tick++) hardware.clock(snake, INPUT.mode);
  assert.equal(snake.readout(hardware.word), "LENGTH 4/16");
  assert.equal(snake.layout.unpack(hardware.word).head, 32);
  hardware.restart(snake);
  assert.equal(hardware.word, wrapBoot);
  hardware.clock(snake, 0, INPUT.mode);
  assert.equal(hardware.word, snake.boot);
});

test("Block Drop rotates, stays inside the well, and boots Mini with a domino", () => {
  const hardware = createMachine();
  const { layout } = blockDrop;
  assert.equal(layout.bits, 64);
  hardware.boot(blockDrop);
  hardware.clock(blockDrop, INPUT.left, INPUT.up);
  assert.equal(layout.unpack(hardware.word).rotation, 1);
  assert.ok(hardware.video(blockDrop) & pixel(0, 3), "the vertical I is four cells tall");
  hardware.clock(blockDrop, INPUT.left);
  assert.equal(layout.unpack(hardware.word).x, 0);
  assert.equal(layout.unpack(hardware.word).y, 0);
  hardware.clock(blockDrop);
  hardware.clock(blockDrop);
  assert.equal(layout.unpack(hardware.word).y, 1);
  hardware.clock(blockDrop, INPUT.mode, INPUT.mode);
  assert.match(blockDrop.readout(hardware.word), /NEXT CORNER/);
  assert.ok(hardware.video(blockDrop) & pixel(2, 0));
  assert.equal(hardware.video(blockDrop) & pixel(3, 0), 0n);
  hardware.clock(blockDrop, INPUT.mode);
  hardware.clock(blockDrop, INPUT.mode);
  assert.equal(layout.unpack(hardware.word).y, 0);
  hardware.clock(blockDrop, INPUT.mode);
  hardware.clock(blockDrop, INPUT.mode);
  assert.equal(layout.unpack(hardware.word).y, 1);
  assert.equal(blockDrop.mode(hardware.word), 1);
});

test("Block Drop Mini clears a row from boot using the original three-piece opening", () => {
  const hardware = createMachine();
  hardware.clock(blockDrop, INPUT.mode, INPUT.mode);
  const moves = [INPUT.left, INPUT.a, INPUT.right, INPUT.a, INPUT.up,
    INPUT.right, INPUT.right, INPUT.right, INPUT.a];
  const notes = [];
  for (const move of moves) {
    const before = hardware.word;
    hardware.clock(blockDrop, INPUT.mode | move, move);
    const note = blockDrop.note(before, hardware.word);
    if (note !== undefined) notes.push(note);
  }
  assert.match(blockDrop.readout(hardware.word), /ROWS 1\/15/);
  assert.deepEqual(notes, [64, 64, 91]);
  hardware.clock(blockDrop, 0, INPUT.mode);
  assert.equal(hardware.word, blockDrop.boot);
});

test("Block Drop clears multiple rows on one drop and compacts cells above them", () => {
  const { layout } = blockDrop;
  const before = layout.pack({
    board: (0b11110n << 35n) | (0b11110n << 30n),
    sequence: 70, rotation: 1, initialized: 1, cleared: 14
  });
  const after = blockDrop.next(before, 0, INPUT.a);
  const s = layout.unpack(after);
  assert.equal(s.board, 2 ** 35 + 2 ** 30);
  assert.equal(s.cleared, 15);
  assert.equal(s.sequence, 13);
  assert.equal(blockDrop.note(before, after), 91, "clear sound works at the score cap");
});

test("Block Drop detects a blocked spawn and restarts in the selected mode", () => {
  const { layout } = blockDrop;
  const before = layout.pack({ board: 2, x: 3, y: 6, sequence: 0, initialized: 1, mini: 1 });
  const after = blockDrop.next(before, 0, INPUT.a);
  assert.equal(layout.unpack(after).gameOver, 1);
  assert.match(blockDrop.readout(after), /STACK JAM/);
  assert.equal(blockDrop.next(after, 0, INPUT.a), blockDrop.restart(before));
});

test("Block Drop generates all seven four-cell shapes from a single seven-bit sequence", () => {
  const { layout } = blockDrop;
  const well = 0x1f1f1f1f1f1f1f1fn;
  const states = new Set();
  const shapes = new Set();
  let { sequence } = layout.unpack(blockDrop.boot);
  while (!states.has(sequence)) {
    states.add(sequence);
    const word = layout.pack({ sequence, x: 1, initialized: 1 });
    const shape = blockDrop.video(word) & well;
    assert.equal(population(shape), 4);
    shapes.add(shape);
    sequence = layout.unpack(blockDrop.next(word, 0, INPUT.a)).sequence;
  }
  assert.equal(states.size, 127);
  assert.equal(shapes.size, 7);
});

test("Block Drop previews the actual next piece across both sequences with a dark gutter", () => {
  const { pack, unpack } = blockDrop.layout;
  for (const mini of [0, 1]) {
    for (let sequence = 0; sequence < (mini ? 32 : 128); sequence++) {
      const word = pack({ sequence, mini, x: 1, initialized: 1, board: 17n << 35n });
      const image = blockDrop.video(word);
      assert.equal(image & 0x2020202020202020n, 0n);
      assert.equal(image >> 56n, 17n);
      const spawned = unpack(blockDrop.next(word, 0, INPUT.a));
      assert.equal(spawned.gameOver, 0);
      // Render just the newly spawned piece against an empty left wall.
      const empty = pack({ ...spawned, board: 0, x: 0 });
      const well = 0x1f1f1f1f1f1f1f1fn;
      let expected = blockDrop.video(empty) & well;
      if (expected & 0x1c1c1c1cn) {
        expected = blockDrop.video(blockDrop.next(empty, 0, INPUT.up, false)) & well;
      }
      assert.equal(image & 0xc0c0c0c0c0c0c0c0n, expected << 6n);
    }
  }
});

test("Block Drop clears four rows when an I piece fills the remaining column", () => {
  const { layout } = blockDrop;
  let board = 0n;
  for (let y = 4; y < 8; y++) board |= 0b11110n << BigInt(y * 5);
  const before = layout.pack({ board, sequence: 70, rotation: 1, initialized: 1 });
  const after = blockDrop.next(before, 0, INPUT.a);
  assert.equal(layout.unpack(after).cleared, 4);
  assert.equal(layout.unpack(after).board, 0);
  assert.equal(blockDrop.note(before, after), 91);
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

test("Shifting Wall rotates both rows on a paddle return and plays the paddle note", () => {
  const bricks = (0b001001 << 6) | 0b100010;
  const { layout } = breakout;
  const before = layout.pack({
    bricks, x: 3, y: 6, rightward: 1, downward: 1, paddle: 2,
    lives: 3, divider: 1, initialized: 1, shifting: 1
  });
  const after = breakout.next(before, INPUT.mode, 0);
  assert.equal(layout.bits, 38);
  assert.equal(layout.unpack(after).bricks, (0b100100 << 6) | 0b000101);
  assert.equal(breakout.note(before, after), 81);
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

test("Sparks reads the switch pin on the next generation without writing a mode bit", () => {
  const hardware = createMachine();
  hardware.flipBit(26);
  hardware.flipBit(28);
  const before = hardware.word;
  assert.equal(life.layout.bits, 64);
  hardware.clock(life, INPUT.mode, INPUT.mode);
  assert.equal(hardware.word, before);
  assert.equal(life.next(before, INPUT.a, INPUT.a), 0n);
  hardware.clock(life, INPUT.mode | INPUT.a, INPUT.a);
  assert.equal(hardware.word, pixel(3, 2) | pixel(3, 3) | pixel(3, 4));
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


test("button edges update the register without ticking game timers", () => {
  const hardware = createMachine();
  for (const [rom, key, field] of [
    [pong, INPUT.down, "leftPaddle"], [breakout, INPUT.left, "paddle"],
    [blockDrop, INPUT.up, "rotation"], [snake, INPUT.down, "pending"]
  ]) {
    hardware.boot(rom);
    const before = rom.layout.unpack(hardware.word);
    hardware.press(rom, key);
    const after = rom.layout.unpack(hardware.word);
    assert.notEqual(after[field], before[field], rom.title);
    assert.equal(after.divider, before.divider);
    assert.equal(after.y, before.y);
    assert.equal(after.head, before.head);
  }
  hardware.boot(life);
  hardware.press(life, INPUT.a);
  assert.equal(hardware.word, life.next(life.boot, INPUT.a, INPUT.a));
});

test("the CPU can be beaten at every matching paddle length", () => {
  for (let length = 1; length <= 5; length++) {
    let word = pong.next(pong.boot, length * INPUT.level, INPUT.mode);
    let seed = 1234;
    for (let tick = 0; tick < 4000; tick++) {
      const s = pong.layout.unpack(word);
      if (s.phase >= 2) break;
      let target = s.y - (length >> 1);
      if (s.x === 1) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const row = s.y + (s.downward ? 1 : -1);
        target = (row < 0 ? 1 : row > 7 ? 6 : row) - Math.floor(seed / 2 ** 32 * length);
      }
      const direction = target < s.leftPaddle ? INPUT.up : target > s.leftPaddle ? INPUT.down : 0;
      word = pong.next(word, direction, INPUT.a);
    }
    assert.equal(pong.layout.unpack(word).leftScore, 15, "length " + length);
  }
});

test("handling audio starts silently and cancels a superseded seat", () => {
  const played = [];
  const handlers = {};
  let delayed;
  const scope = {
    URL,
    document: { currentScript: { src: "file:///absolute64/physical-sounds.js" } },
    window: { addEventListener(name, fn) { handlers[name] = fn; } },
    Audio: class {
      constructor(url) { this.name = new URL(url).pathname.split("/").pop(); this.paused = true; }
      play() { this.paused = false; played.push(this.name); return Promise.resolve(); }
    },
    setTimeout(fn) { delayed = fn; return 1; },
    clearTimeout() { delayed = undefined; }
  };
  require("node:vm").runInNewContext(
    require("node:fs").readFileSync(require.resolve("./physical-sounds.js"), "utf8"), scope);
  handlers.pointerdown?.();
  handlers.keydown?.();
  assert.deepEqual(played, []);
  const { play } = scope.A64Foley;
  play("remove");
  play("seat");
  play("remove");
  assert.equal(delayed, undefined);
  assert.deepEqual(played, ["remove.wav"]);
  play("seat");
  handlers.blur();
  assert.equal(delayed, undefined);
  play("seat");
  delayed();
  assert.deepEqual(played, ["remove.wav", "seat.wav"]);
});
