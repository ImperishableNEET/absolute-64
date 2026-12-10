"use strict";

(() => {
  const { INPUT: I, pixel, lit, fields, population } = A64;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const axis = (input, positive, negative) => Number(Boolean(input & positive)) - Number(Boolean(input & negative));
  const line = (x, y, length, vertical) => {
    let pattern = 0n;
    for (let i = 0; i < length; i++) {
      pattern |= pixel(x + (vertical ? 0 : i), y + (vertical ? i : 0));
    }
    return pattern;
  };
  const xy = position => [position & 7, position >> 3];
  const spot = position => 1n << BigInt(position);
  // ROM melodies, one note per 8 Hz clock pulse. The register holds the index.
  const FUR_ELISE = Object.freeze([76, 75, 76, 75, 76, 71, 74, 72, 69]);
  const RONDO_ALLA_TURCA = Object.freeze([71, 69, 68, 69, 72, 74, 72, 71, 72, 76, 77, 76, 75, 76]);

  const pongRAM = fields({
    x: 3, y: 3, rightward: 1, downward: 1,
    leftPaddle: 3, rightPaddle: 3, leftScore: 4, rightScore: 4,
    divider: 2, phase: 2, initialized: 1, jingle: 4, rally: 1
  });
  const tennisBoot = Object.freeze([0, 1].map(rally => pongRAM.pack({
    x: 4, y: 4, rightward: 1, downward: 1, leftPaddle: 1, rightPaddle: 6, phase: 1, initialized: 1, rally
  })));
  const pong = Object.freeze({
    id: "pong",
    title: "Tennis",
    boot: tennisBoot[0],
    layout: pongRAM,
    manual: "Press A to serve. Use ↑ / ↓ to move.",
    mode(word) {
      const s = pongRAM.unpack(word);
      return s.initialized ? s.rally : 0;
    },
    restart(word) {
      return tennisBoot[this.mode(word)];
    },
    next(word, held, pressed) {
      if (pressed & I.mode) return tennisBoot[1 - this.mode(word)];
      const s = pongRAM.unpack(word);
      if (!s.initialized) return tennisBoot[0];
      if (s.phase >= 2) {
        if (pressed & I.a) return this.restart(word);
        if (!s.jingle) return word;
        s.jingle = s.jingle < FUR_ELISE.length ? s.jingle + 1 : 0;
        return pongRAM.pack(s);
      }
      const rally = s.rally;
      const direction = axis(held, I.down, I.up);
      if (!rally || !s.rightward) s.leftPaddle = clamp(s.leftPaddle + direction, 0, 6);
      if (rally && s.rightward) s.rightPaddle = clamp(s.rightPaddle + direction, 0, 6);
      if (s.phase === 1) {
        if (pressed & I.a) {
          s.phase = 0;
          if (rally) s.leftScore = s.rightScore = 0;
        }
        return pongRAM.pack(s);
      }
      s.divider = (s.divider + 1) & (rally ? 1 : 3);
      if (s.divider) return pongRAM.pack(s);
      if (s.y === 0) s.downward = 1;
      if (s.y === 7) s.downward = 0;
      const nextY = s.y + (s.downward ? 1 : -1);
      const nextX = s.x + (s.rightward ? 1 : -1);
      // The CPU reacts on alternate columns in its own half, one row per reaction.
      if (!rally && s.rightward && (s.x === 4 || s.x === 6)) {
        const move = nextY < s.rightPaddle ? -1 : nextY > s.rightPaddle + 1 ? 1 : 0;
        s.rightPaddle = clamp(s.rightPaddle + move, 0, 6);
      }
      if (!rally && !s.rightward && s.x < 4) {
        s.rightPaddle += Math.sign(3 - s.rightPaddle);
      }
      if (nextX > 0 && nextX < 7) {
        s.x = nextX;
        s.y = nextY;
      } else {
        const paddle = s.rightward ? s.rightPaddle : s.leftPaddle;
        if (nextY === paddle || nextY === paddle + 1) {
          s.rightward ^= 1;
          s.x = clamp(nextX, 1, 6);
          s.y = nextY;
          s.downward = Number(nextY !== paddle);
          if (rally) {
            const returns = Math.min(255, ((s.rightScore << 4) | s.leftScore) + 1);
            s.leftScore = returns & 15;
            s.rightScore = returns >> 4;
          }
        } else {
          s.phase = 1;
          if (!rally) {
            if (s.rightward) s.leftScore = Math.min(15, s.leftScore + 1);
            else s.rightScore = Math.min(15, s.rightScore + 1);
            s.phase = s.leftScore === 15 ? 2 : s.rightScore === 15 ? 3 : 1;
            if (s.phase >= 2) s.jingle = 1;
          }
          s.x = s.rightward ? 3 : 4;
          s.y = 3;
          s.downward = (s.leftScore + s.rightScore) & 1;
        }
      }
      return pongRAM.pack(s);
    },
    note(before, after) {
      const old = pongRAM.unpack(before);
      const s = pongRAM.unpack(after);
      if (!old.initialized || !s.initialized) return;
      if (s.phase >= 2 && s.jingle !== old.jingle) return FUR_ELISE[s.jingle - 1];
      if (old.phase === 0 && s.phase === 1) return 66;
      if (old.phase === 1 && s.phase === 0) return 76;
      if (old.phase !== 0 || s.phase !== 0) return;
      if (s.rightward !== old.rightward) return 81;
      if (s.downward !== old.downward) return 69;
    },
    video(word) {
      const s = pongRAM.unpack(word);
      if (!s.initialized) return 0n;
      return line(0, Math.min(s.leftPaddle, 6), 2, true) |
        line(7, Math.min(s.rightPaddle, 6), 2, true) | pixel(s.x, s.y);
    },
    readout(word) {
      const s = pongRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      if (s.rally) {
        const returns = (s.rightScore << 4) | s.leftScore;
        const paddle = s.rightward ? "RIGHT PADDLE" : "LEFT PADDLE";
        return `RALLY ${returns}  ·  ${paddle}${s.phase ? "  ·  A TO SERVE" : ""}`;
      }
      const winner = s.phase === 2 ? "YOU WIN" : "CPU WINS";
      const status = s.phase >= 2 ? `${winner} · A TO RESTART` : s.phase === 1 ? "A TO SERVE" : "IN PLAY";
      return `YOU ${s.leftScore}  /  CPU ${s.rightScore}  ·  ${status}`;
    }
  });

  const snakeRAM = fields({
    head: 6, body: 30, lengthMinusOne: 4, heading: 2, food: 6, random: 8,
    phase: 2, divider: 2, pending: 2, initialized: 1, finalNote: 1
  });
  const DX = Object.freeze([0, 1, 0, -1]);
  const DY = Object.freeze([-1, 0, 1, 0]);
  const directions = Object.freeze([I.up, I.right, I.down, I.left]);
  const snakeBoot = snakeRAM.pack({
    head: 35, body: 15, lengthMinusOne: 2, heading: 1, food: 38,
    random: 93, pending: 1, initialized: 1
  });
  function neighbor(position, direction, wrap = false) {
    const [x, y] = xy(position);
    const nextX = x + DX[direction];
    const nextY = y + DY[direction];
    if (wrap) return ((nextY & 7) << 3) | (nextX & 7);
    return nextX < 0 || nextX > 7 || nextY < 0 || nextY > 7 ? -1 : nextY * 8 + nextX;
  }
  function snakeBody(s) {
    const segments = [s.head];
    for (let i = 0; i < s.lengthMinusOne; i++) {
      segments.push(neighbor(segments[i], (s.body >>> (2 * i)) & 3, true));
    }
    return segments;
  }
  function placeFood(s, head, segments) {
    s.random = s.random || 93;
    s.random ^= (s.random << 7) & 255;
    s.random ^= s.random >> 5;
    s.random ^= (s.random << 3) & 255;
    let cell = s.random & 63;
    while (cell === head || segments.includes(cell)) cell = (cell + 1) & 63;
    return cell;
  }
  const snake = Object.freeze({
    id: "snake",
    title: "Growing Snake",
    genre: "ARCADE",
    boot: snakeBoot,
    layout: snakeRAM,
    manual: "Use the D-pad to steer. Eat the lone dot and grow to 16 segments. Stay clear of the walls and your own tail.",
    next(word, held, pressed) {
      const s = snakeRAM.unpack(word);
      if (!s.initialized) return snakeBoot;
      if (s.phase) {
        if (pressed & I.a) return snakeBoot;
        if (!s.finalNote) return word;
        s.finalNote = 0;
        return snakeRAM.pack(s);
      }
      const turn = directions.findIndex(mask => Boolean(((pressed & 15) || held) & mask));
      if (turn !== -1 && turn !== ((s.heading + 2) & 3)) s.pending = turn;
      s.divider++;
      if (s.divider < 3) return snakeRAM.pack(s);
      s.divider = 0;
      const head = neighbor(s.head, s.pending);
      const segments = snakeBody(s);
      const growing = head === s.food;
      if (!growing) segments.pop();
      if (head < 0 || segments.includes(head)) {
        s.phase = 1;
        s.finalNote = 1;
      } else {
        s.heading = s.pending;
        s.head = head;
        s.body = ((s.body << 2) | ((s.heading + 2) & 3)) & 0x3fffffff;
        if (growing) {
          s.lengthMinusOne = Math.min(15, s.lengthMinusOne + 1);
          if (s.lengthMinusOne === 15) {
            s.phase = 2;
            s.finalNote = 1;
          } else s.food = placeFood(s, head, segments);
        }
        const usedTrail = 2 * s.lengthMinusOne;
        s.body &= (1 << usedTrail) - 1;
      }
      return snakeRAM.pack(s);
    },
    note(before, after) {
      const old = snakeRAM.unpack(before);
      const s = snakeRAM.unpack(after);
      if (!old.initialized || !s.initialized) return;
      if (s.phase && s.finalNote && !old.phase) return s.phase === 2 ? 76 : 62;
      if (s.phase && old.finalNote && !s.finalNote) return s.phase === 2 ? 88 : 54;
      if (s.lengthMinusOne > old.lengthMinusOne) return 86;
    },
    video(word) {
      const s = snakeRAM.unpack(word);
      if (!s.initialized) return 0n;
      const food = s.phase === 2 ? 0n : spot(s.food);
      return snakeBody(s).reduce((image, cell) => image | spot(cell), food);
    },
    readout(word) {
      const s = snakeRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      const result = s.phase === 2 ? "FULL LENGTH · A TO RESTART" : "COLLISION · A TO RESTART";
      return `LENGTH ${s.lengthMinusOne + 1}/16${s.phase ? "  ·  " + result : ""}`;
    }
  });

  const breakoutRAM = fields({
    bricks: 12, x: 3, y: 3, rightward: 1, downward: 1,
    paddle: 3, lives: 2, divider: 1, phase: 2, initialized: 1, jingle: 4
  });
  const breakoutBoot = breakoutRAM.pack({
    bricks: 4095, x: 3, y: 6, rightward: 1, paddle: 2, lives: 3, phase: 1, initialized: 1
  });
  const breakout = Object.freeze({
    id: "breakout",
    title: "Brick Breaker",
    genre: "ARCADE",
    boot: breakoutBoot,
    layout: breakoutRAM,
    manual: "Use ← / → to move the paddle. Press A to launch. Clear all 12 bricks in three lives.",
    next(word, held, pressed) {
      const s = breakoutRAM.unpack(word);
      if (!s.initialized) return breakoutBoot;
      if (s.phase >= 2) {
        if (pressed & I.a) return breakoutBoot;
        if (!s.jingle) return word;
        s.jingle = s.jingle < RONDO_ALLA_TURCA.length ? s.jingle + 1 : 0;
        return breakoutRAM.pack(s);
      }
      s.paddle = clamp(s.paddle + axis(held, I.right, I.left), 0, 5);
      if (s.phase === 1) {
        s.x = s.paddle + 1;
        s.y = 6;
        if (pressed & I.a) s.phase = 0;
        return breakoutRAM.pack(s);
      }
      s.divider ^= 1;
      if (s.divider) return breakoutRAM.pack(s);
      if (s.x === 0) s.rightward = 1;
      if (s.x === 7) s.rightward = 0;
      if (s.y === 0) s.downward = 1;
      let x = s.x + (s.rightward ? 1 : -1);
      let y = Math.min(7, s.y + (s.downward ? 1 : -1));
      const brick = y <= 1 && x >= 1 && x <= 6 ? 1 << (y * 6 + x - 1) : 0;
      if (s.bricks & brick) {
        s.bricks ^= brick;
        s.downward ^= 1;
        if (!s.bricks) {
          s.phase = 2;
          s.jingle = 1;
        }
      } else if (y === 7 && s.downward) {
        if (x >= s.paddle && x <= s.paddle + 2) {
          s.downward = 0;
          if (x === s.paddle) s.rightward = 0;
          if (x === s.paddle + 2) s.rightward = 1;
          y = 6;
        } else {
          s.lives = Math.max(0, s.lives - 1);
          s.phase = s.lives ? 1 : 3;
          s.downward = 0;
          x = s.paddle + 1;
          y = 6;
        }
      }
      s.x = x;
      s.y = y;
      return breakoutRAM.pack(s);
    },
    note(before, after) {
      const old = breakoutRAM.unpack(before);
      const s = breakoutRAM.unpack(after);
      if (!old.initialized || !s.initialized) return;
      if (s.phase === 2 && s.jingle !== old.jingle) return RONDO_ALLA_TURCA[s.jingle - 1];
      if (s.lives < old.lives) return s.phase === 3 ? 52 : 58;
      if (s.bricks < old.bricks) return 84;
      if (old.phase === 1 && s.phase === 0) return 76;
      if (old.phase !== 0 || s.phase !== 0) return;
      if (old.downward && !s.downward && s.y === 6) return 81;
      if (s.rightward !== old.rightward || s.downward !== old.downward) return 69;
    },
    video(word) {
      const s = breakoutRAM.unpack(word);
      if (!s.initialized) return 0n;
      let image = line(Math.min(s.paddle, 5), 7, 3, false) | pixel(s.x, s.y);
      for (let bit = 0; bit < 12; bit++) {
        if (s.bricks & (1 << bit)) image |= pixel(1 + bit % 6, Math.floor(bit / 6));
      }
      return image;
    },
    readout(word) {
      const s = breakoutRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      const status = ["IN PLAY", "A TO LAUNCH", "CLEARED · A TO RESTART", "GAME OVER · A TO RESTART"][s.phase];
      return `LIVES ${s.lives}  /  BRICKS ${population(BigInt(s.bricks))}  ·  ${status}`;
    }
  });

  const glider = pixel(3, 2) | pixel(4, 3) | line(2, 4, 3, false);
  const LIFE_SCALE = Object.freeze([60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84]);
  const life = Object.freeze({
    id: "life",
    title: "Cellular Automaton",
    genre: "SIMULATION",
    boot: glider,
    layout: Object.freeze({ bits: 64, description: "64 cells · one bit per cell · edges wrap" }),
    manual: "Tap A for one generation or hold it to run. Edit the 64 cells in the memory monitor. The board wraps at the edges.",
    next(word, held, pressed) {
      if (!((held | pressed) & I.a)) return word;
      let result = 0n;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          let neighbors = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if ((dx || dy) && lit(word, (x + dx) & 7, (y + dy) & 7)) neighbors++;
            }
          }
          if (neighbors === 3 || (neighbors === 2 && lit(word, x, y))) result |= pixel(x, y);
        }
      }
      return result;
    },
    note(_before, after, input) {
      if (input & I.a) return LIFE_SCALE[population(after) % LIFE_SCALE.length];
    },
    video: word => word,
    readout: word => `POPULATION ${population(word)}  ·  A ADVANCES GENERATION`
  });

  globalThis.A64_LIBRARY = Object.freeze([pong, snake, breakout, life]);
})();
