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
  const switchPosition = input => Number(Boolean(input & I.mode));
  const difficulty = held => clamp(((held >> 7) & 7) || 3, 1, 5);
  // ROM melodies, one note per 8 Hz clock pulse. The register holds the index.
  const FUR_ELISE = Object.freeze([76, 75, 76, 75, 76, 71, 74, 72, 69]);
  const RONDO_ALLA_TURCA = Object.freeze([71, 69, 68, 69, 72, 74, 72, 71, 72, 76, 77, 76, 75, 76]);

  const scoreDigits = ["75557", "26227", "71747", "71717", "55711", "74717", "34757", "71111", "75257", "75716"];
  const tallDigits = ["755557", "262227", "717447", "717117", "555711", "747117", "347557", "711111", "752557", "755716"];
  const compactTennisDigits = ["757", "262", "367", "737", "571", "637", "657", "712", "727", "731"];
  // Each character encodes one row, most significant pixel first.
  const narrowDigits = ["33333", "11111", "31323", "31313", "33311",
    "32313", "32333", "31111", "33333", "33313"];

  function drawDigit(rows, width, left, top) {
    let pattern = 0n;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < width; x++) {
        if (Number(rows[y]) & (1 << (width - 1 - x))) pattern |= pixel(left + x, top + y);
      }
    }
    return pattern;
  }

  function centeredScore(value) {
    if (value < 10) return drawDigit(tallDigits[value], 3, 2, 1);
    if (value < 100) {
      return drawDigit(tallDigits[Math.floor(value / 10)], 3, 0, 1) |
        drawDigit(tallDigits[value % 10], 3, 4, 1);
    }

    const digits = String(value).split("");
    // Keep loops open and leave a gap between the two uprights of a 4.
    const widths = digits.map(digit => "04689".includes(digit) ? 3 : digit === "1" ? 1 : 2);
    let spare = 6 - widths[0] - widths[1] - widths[2];
    for (let i = 1; i <= 2 && spare > 0; i++) {
      if (widths[i] === 2) {
        widths[i] = 3;
        spare--;
      }
    }
    // Drop the last digit when one gap is needed. When all eight columns
    // carry ink, raise the middle digit above its neighbors.
    const tops = spare === -2 ? [3, 0, 3] : spare === -1 ? [0, 0, 3] : [1, 1, 1];
    let left = Math.max(0, Math.floor(spare / 2));
    let pattern = 0n;
    for (let i = 0; i < digits.length; i++) {
      const rows = widths[i] === 3 ? scoreDigits : narrowDigits;
      pattern |= drawDigit(rows[digits[i]], widths[i], left, tops[i]);
      left += widths[i] + Number(tops[i] === tops[i + 1]);
    }
    return pattern;
  }

  function tennisCornerScore(score, bottom, compact) {
    const digits = compact ? compactTennisDigits : scoreDigits;
    const top = bottom ? 8 - digits[0].length : 0;
    const units = bottom ? 5 : score >= 10 ? 2 : 0;
    const pattern = drawDigit(digits[score % 10], 3, units, top);
    if (score < 10) return pattern;

    // A one-column tens digit leaves a dark column before the three-column units digit.
    return pattern | line(units - 2, top, digits[0].length, true);
  }

  const pongRAM = fields({
    x: 3, y: 3, rightward: 1, downward: 1,
    leftPaddle: 3, rightPaddle: 3, leftScore: 4, rightScore: 4,
    divider: 2, phase: 2, initialized: 1, jingle: 4, rally: 1, fraction: 3,
    competitive: 1, streak: 5, length: 3
  });
  // Rally borrows the CPU melody counter between serves. At 8 Hz the
  // score gets eight ticks, the player cue gets seven, then the court waits.
  const RALLY_READY = 8;
  const RALLY_COURT = 15;
  // The middle lies between columns 3 and 4. Give either receiver four steps.
  const serveX = rightward => rightward ? 3 : 4;
  const readyHeader = drawDigit("122", 2, 0, 0) | drawDigit("656", 3, 2, 0) | drawDigit("522", 3, 5, 0);
  function rallyCue(rightward) {
    const left = rightward ? 1 : 0;
    return readyHeader | drawDigit("7574", 3, left, 4) |
      (rightward ? drawDigit("6167", 3, 5, 4) : drawDigit("1111", 1, 4, 4));
  }
  const tennisBoot = (mode, length = 3) => pongRAM.pack({
    length,
    jingle: mode ? RALLY_READY : 0, competitive: Number(mode === 1), rally: Number(mode === 2),
    x: mode ? serveX(true) : 4, y: 4, rightward: 1, downward: 1,
    leftPaddle: mode ? (8 - length) >> 1 : 1, rightPaddle: mode ? (8 - length) >> 1 : 8 - length, phase: 1, initialized: 1
  });
  const paddleLength = s => clamp(s.length || 3, 1, 5);
  const pong = Object.freeze({
    id: "pong",
    title: "Tennis",
    boot: tennisBoot(0),
    setting: level => level === 1 ? "1 LED per paddle" : level + " LEDs per paddle",
    layout: pongRAM,
    modeLabels: Object.freeze(["CPU", "2 Player", "Rally"]),
    manual: "Use ↑ / ↓ for the left paddle. Press Z to serve. Your score is upper left and the CPU’s is lower right. Each point you win speeds up the ball. First to 15 wins.",
    alternateManual: "P1 plays left. P2 starts on the right. Press Z to serve and pass the machine after each hit. First to 15 wins.",
    thirdManual: "P1 plays left. P2 starts on the right. Press Z to serve, then pass the machine after each hit. Keep the streak alive together or play solo.",
    mode(word) {
      const s = pongRAM.unpack(word);
      return s.initialized ? (s.rally ? 2 : s.competitive) : 0;
    },
    restart(word) {
      return tennisBoot(this.mode(word), paddleLength(pongRAM.unpack(word)));
    },
    next(word, held, pressed, tick = true) {
      const s = pongRAM.unpack(word);
      if ((pressed & I.mode) || !s.initialized) {
        return tennisBoot(held & I.mode3 ? 2 : switchPosition(held), difficulty(held));
      }
      if (s.phase >= 2) {
        if (pressed & I.a) return this.restart(word);
        if (!tick || !s.jingle) return word;
        s.jingle = s.jingle < FUR_ELISE.length ? s.jingle + 1 : 0;
        return pongRAM.pack(s);
      }
      const rally = s.rally;
      const shared = rally || s.competitive;
      const length = paddleLength(s);
      const direction = axis(held, I.down, I.up);
      if (!shared || !s.rightward) s.leftPaddle = clamp(s.leftPaddle + direction, 0, 8 - length);
      if (shared && s.rightward) s.rightPaddle = clamp(s.rightPaddle + direction, 0, 8 - length);
      if (s.phase === 1) {
        if (pressed & I.a) {
          s.phase = 0;
          if (shared) s.jingle = s.streak = 0;
          if (rally) s.leftScore = s.rightScore = 0;
        } else if (tick && shared && s.jingle < RALLY_COURT) {
          s.jingle++;
        }
        return pongRAM.pack(s);
      }
      if (!tick) return pongRAM.pack(s);
      // Each cell takes 32 units. At 8 Hz one extra unit per tick adds 0.25 cells/s.
      const streak = rally ? (s.rightScore << 4) | s.leftScore : s.streak;
      const speed = shared ? 10 + Math.min(10, streak >> 1) : 8 + s.leftScore;
      const progress = s.divider * 8 + s.fraction + speed;
      s.divider = (progress >> 3) & 3;
      s.fraction = progress & 7;
      if (progress < 32) return pongRAM.pack(s);
      if (s.y === 0) s.downward = 1;
      if (s.y === 7) s.downward = 0;
      const nextY = s.y + (s.downward ? 1 : -1);
      const nextX = s.x + (s.rightward ? 1 : -1);
      // The CPU reacts on alternate columns in its own half, one row per reaction.
      // After two returns the CPU commits to one end for a shot. A long
      // paddle tracking on the impact tick could otherwise cover every angle.
      const committed = !shared && s.streak >= 2;
      if (committed && s.rightward && s.x <= 3) {
        // Guard the end where the player hit the ball, ignoring the new angle.
        const initialDown = s.x === 1 ? s.y >= 4 : s.streak === 3;
        s.streak = initialDown ? 3 : 2;
        s.rightPaddle = clamp(s.rightPaddle + (initialDown ? 1 : -1), 0, 8 - length);
      } else if (!shared && !committed && s.rightward && (s.x === 4 || s.x === 6)) {
        const target = length === 1 && s.x === 4 ? (s.downward ? 7 : 0) : nextY;
        const move = target < s.rightPaddle ? -1 : target >= s.rightPaddle + length ? 1 : 0;
        s.rightPaddle = clamp(s.rightPaddle + move, 0, 8 - length);
      }
      if (!shared && !s.rightward && s.x < 4) {
        const home = (8 - length) >> 1;
        s.rightPaddle += Math.sign(home - s.rightPaddle);
      }
      if (nextX > 0 && nextX < 7) {
        s.x = nextX;
        s.y = nextY;
      } else {
        const paddle = s.rightward ? s.rightPaddle : s.leftPaddle;
        if (nextY >= paddle && nextY < paddle + length) {
          s.rightward ^= 1;
          s.x = clamp(nextX, 1, 6);
          s.y = nextY;
          const hit = 2 * (nextY - paddle) - (length - 1);
          if (hit) s.downward = Number(hit > 0);
          if (rally) {
            const returns = Math.min(255, streak + 1);
            s.leftScore = returns & 15;
            s.rightScore = returns >> 4;
          } else if (s.competitive) s.streak = Math.min(20, streak + 1);
          else if (!s.rightward) s.streak = committed ? 0 : streak + 1;
        } else {
          s.phase = 1;
          s.divider = s.fraction = 0;
          s.streak = 0;
          if (shared) s.leftPaddle = s.rightPaddle = (8 - length) >> 1;
          if (rally) {
            s.jingle = s.leftScore || s.rightScore ? 0 : RALLY_READY;
          } else {
            if (s.rightward) s.leftScore = Math.min(15, s.leftScore + 1);
            else s.rightScore = Math.min(15, s.rightScore + 1);
            s.phase = s.leftScore === 15 ? 2 : s.rightScore === 15 ? 3 : 1;
            if (s.phase >= 2) s.jingle = 1;
          }
          s.x = serveX(s.rightward);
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
      if ((s.rally || s.competitive) && s.phase === 1) {
        if (s.rally && s.jingle < RALLY_READY && (s.leftScore || s.rightScore)) {
          return centeredScore((s.rightScore << 4) | s.leftScore);
        }
        if (s.jingle >= RALLY_READY && s.jingle < RALLY_COURT) {
          return rallyCue(s.rightward);
        }
      }
      if (s.phase && (s.phase >= 2 || s.jingle < RALLY_READY) && (s.leftScore || s.rightScore)) {
        // Two five-column scores would overlap on the middle two rows at full height.
        const compact = s.leftScore >= 10 && s.rightScore >= 10;
        return tennisCornerScore(s.leftScore, false, compact) |
          tennisCornerScore(s.rightScore, true, compact);
      }
      const length = paddleLength(s);
      return line(0, Math.min(s.leftPaddle, 8 - length), length, true) |
        line(7, Math.min(s.rightPaddle, 8 - length), length, true) | pixel(s.x, s.y);
    },
    readout(word) {
      const s = pongRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      if (s.rally || s.competitive) {
        const returns = (s.rightScore << 4) | s.leftScore;
        const paddle = s.rightward ? "RIGHT PADDLE" : "LEFT PADDLE";
        if (s.phase === 1 && s.jingle >= RALLY_READY && s.jingle < RALLY_COURT) {
          return `RDY P${s.rightward ? 2 : 1}  ·  ${paddle}  ·  Z TO SERVE`;
        }
        if (s.rally) return `RALLY ${returns}  ·  ${paddle}${s.phase ? "  ·  Z TO SERVE" : ""}`;
        const status = s.phase >= 2 ? `P${s.phase - 1} WINS · Z TO RESTART` : s.phase ? "Z TO SERVE" : paddle;
        return `P1 ${s.leftScore} / P2 ${s.rightScore} · ${status}`;
      }
      const winner = s.phase === 2 ? "YOU WIN" : "CPU WINS";
      const status = s.phase >= 2 ? `${winner} · Z TO RESTART` : s.phase === 1 ? "Z TO SERVE" : "IN PLAY";
      return `YOU ${s.leftScore}  /  CPU ${s.rightScore}  ·  ${status}`;
    }
  });

  const snakeRAM = fields({
    head: 6, body: 30, lengthMinusOne: 4, heading: 2, food: 6, random: 8,
    phase: 1, divider: 3, pending: 2, initialized: 1, wrap: 1
  });
  const DX = Object.freeze([0, 1, 0, -1]);
  const DY = Object.freeze([-1, 0, 1, 0]);
  const directions = Object.freeze([I.up, I.right, I.down, I.left]);
  const snakeBoot = Object.freeze([0, 1].map(wrap => snakeRAM.pack({
    head: 35, body: 15, lengthMinusOne: 2, heading: 1, food: 38,
    random: 93, pending: 1, initialized: 1, wrap
  })));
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
    setting: level => "Speed " + (6 - level),
    genre: "ARCADE",
    boot: snakeBoot[0],
    icon: line(1, 5, 4, false) | line(4, 3, 2, true) | pixel(6, 2),
    layout: snakeRAM,
    modeLabels: Object.freeze(["Walls", "Wraparound"]),
    manual: "Use the D-pad to steer. Eat the lone dot and grow to 16 segments. Stay clear of the walls and your own tail.",
    alternateManual: "Cross an edge to reappear on the other side. Eat the lone dot, grow to 16 segments, and avoid your tail.",
    mode(word) { return snakeRAM.unpack(word).wrap; },
    restart(word) { return snakeBoot[this.mode(word)]; },
    next(word, held, pressed, tick = true) {
      const s = snakeRAM.unpack(word);
      if ((pressed & I.mode) || !s.initialized) return snakeBoot[switchPosition(held)];
      if (s.phase) {
        if (pressed & I.a) return this.restart(word);
        if (!tick || !s.pending) return word;
        s.pending = 0;
        return snakeRAM.pack(s);
      }
      const turn = directions.findIndex(mask => Boolean(((pressed & 15) || held) & mask));
      if (turn !== -1 && turn !== ((s.heading + 2) & 3)) s.pending = turn;
      if (!tick) return snakeRAM.pack(s);
      s.divider++;
      if (s.divider < difficulty(held)) return snakeRAM.pack(s);
      s.divider = 0;
      const head = neighbor(s.head, s.pending, s.wrap);
      const segments = snakeBody(s);
      const growing = head === s.food;
      if (!growing) segments.pop();
      if (head < 0 || segments.includes(head)) {
        s.phase = 1;
        // Terminal phases use the direction queue for the second ending note.
        s.pending = 1;
      } else {
        s.heading = s.pending;
        s.head = head;
        s.body = ((s.body << 2) | ((s.heading + 2) & 3)) & 0x3fffffff;
        if (growing) {
          s.lengthMinusOne = Math.min(15, s.lengthMinusOne + 1);
          if (s.lengthMinusOne === 15) {
            s.phase = 1;
            s.pending = 1;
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
      if (s.phase && s.pending && !old.phase) return s.lengthMinusOne === 15 ? 76 : 62;
      if (s.phase && old.phase && old.pending && !s.pending) return s.lengthMinusOne === 15 ? 88 : 54;
      if (s.lengthMinusOne > old.lengthMinusOne) return 86;
    },
    video(word) {
      const s = snakeRAM.unpack(word);
      if (!s.initialized) return 0n;
      if (s.phase && !s.pending) return centeredScore(s.lengthMinusOne + 1);
      const food = s.lengthMinusOne === 15 ? 0n : spot(s.food);
      return snakeBody(s).reduce((image, cell) => image | spot(cell), food);
    },
    readout(word) {
      const s = snakeRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      const result = s.lengthMinusOne === 15 ? "FULL LENGTH · Z TO RESTART" : "COLLISION · Z TO RESTART";
      return `LENGTH ${s.lengthMinusOne + 1}/16${s.phase ? "  ·  " + result : ""}`;
    }
  });

  const breakoutRAM = fields({
    bricks: 12, x: 3, y: 3, rightward: 1, downward: 1,
    paddle: 3, lives: 3, divider: 1, phase: 2, initialized: 1, jingle: 4, shifting: 1, startingLives: 3
  });
  const breakoutBoot = (shifting, startingLives = 3) => breakoutRAM.pack({
    bricks: 4095, x: 3, y: 6, rightward: 1, paddle: 2, lives: startingLives, phase: 1, initialized: 1, shifting, startingLives
  });
  const breakout = Object.freeze({
    id: "breakout",
    title: "Brick Breaker",
    genre: "ARCADE",
    boot: breakoutBoot(0),
    setting: level => level === 1 ? "1 life" : level + " lives",
    icon: line(1, 0, 6, false) | line(1, 1, 2, false) | line(4, 1, 3, false) |
      pixel(2, 4) | line(2, 7, 3, false),
    layout: breakoutRAM,
    modeLabels: Object.freeze(["Fixed wall", "Shifting wall"]),
    manual: "Use ← / → to move the paddle. Press Z to launch. Clear all 12 bricks.",
    alternateManual: "Use ← / → and press Z to launch. Each paddle return shifts the top row right and the bottom row left. Bricks wrap at either end.",
    mode(word) { return breakoutRAM.unpack(word).shifting; },
    restart(word) { return breakoutBoot(this.mode(word), clamp(breakoutRAM.unpack(word).startingLives || 3, 1, 5)); },
    next(word, held, pressed, tick = true) {
      const s = breakoutRAM.unpack(word);
      if ((pressed & I.mode) || !s.initialized) return breakoutBoot(switchPosition(held), difficulty(held));
      if (s.phase >= 2) {
        if (pressed & I.a) return this.restart(word);
        if (!tick || !s.jingle) return word;
        s.jingle = s.jingle < RONDO_ALLA_TURCA.length ? s.jingle + 1 : 0;
        return breakoutRAM.pack(s);
      }
      if (s.phase === 1 && s.divider && !(pressed & (I.left | I.right | I.a))) return word;
      s.paddle = clamp(s.paddle + axis(held, I.right, I.left), 0, 5);
      if (s.phase === 1) {
        s.divider = 0;
        s.x = s.paddle + 1;
        s.y = 6;
        if (pressed & I.a) s.phase = 0;
        return breakoutRAM.pack(s);
      }
      if (!tick) return breakoutRAM.pack(s);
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
          if (s.shifting) {
            const top = s.bricks & 63;
            const bottom = s.bricks >> 6;
            s.bricks = (((bottom >> 1) | ((bottom & 1) << 5)) << 6) |
              (((top << 1) & 63) | (top >> 5));
          }
        } else {
          s.lives = Math.max(0, s.lives - 1);
          s.phase = s.lives ? 1 : 3;
          // While waiting to launch, the idle ball clock flags the score display.
          s.divider = 1;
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
      if (s.bricks !== old.bricks && (s.bricks & old.bricks) === s.bricks) return 84;
      if (old.phase === 1 && s.phase === 0) return 76;
      if (old.phase !== 0 || s.phase !== 0) return;
      if (old.downward && !s.downward && s.y === 6) return 81;
      if (s.rightward !== old.rightward || s.downward !== old.downward) return 69;
    },
    video(word) {
      const s = breakoutRAM.unpack(word);
      if (!s.initialized) return 0n;
      if (s.phase >= 2 || (s.phase === 1 && s.divider)) {
        const cleared = 12 - population(BigInt(s.bricks));
        // Shift the six-row number down one row, leaving a gap under the lives.
        let score = centeredScore(cleared) << 8n;
        const lives = Math.min(5, s.lives);
        const dots = [0, 0x08, 0x14, 0x54, 0x55, 0xad];
        score |= BigInt(dots[lives]);
        return score;
      }
      let image = line(Math.min(s.paddle, 5), 7, 3, false) | pixel(s.x, s.y);
      for (let bit = 0; bit < 12; bit++) {
        if (s.bricks & (1 << bit)) image |= pixel(1 + bit % 6, Math.floor(bit / 6));
      }
      return image;
    },
    readout(word) {
      const s = breakoutRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      if (s.phase === 1 && s.divider) {
        return `LIVES ${s.lives}  /  ${12 - population(BigInt(s.bricks))} CLEARED  ·  ← → AIM · Z TO LAUNCH`;
      }
      const status = ["IN PLAY", "Z TO LAUNCH", "CLEARED · Z TO RESTART", "GAME OVER · Z TO RESTART"][s.phase];
      return `LIVES ${s.lives}  /  BRICKS ${population(BigInt(s.bricks))}  ·  ${status}`;
    }
  });

  const glider = pixel(3, 2) | pixel(4, 3) | line(2, 4, 3, false);
  const seeds = Object.freeze([
    ["Block", pixel(3, 3) | pixel(4, 3) | pixel(3, 4) | pixel(4, 4)],
    ["Blinker", line(2, 3, 3, false)],
    ["Glider", glider],
    ["Beacon", 0x000030300c0c0000n],
    ["R-pentomino", pixel(3, 2) | pixel(4, 2) | pixel(2, 3) | pixel(3, 3) | pixel(3, 4)]
  ]);
  const LIFE_SCALE = Object.freeze([60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84]);
  const life = Object.freeze({
    id: "life",
    title: "Cellular Automaton",
    genre: "SIMULATION",
    boot: glider,
    setting: level => seeds[level - 1][0],
    seed: level => seeds[level - 1][1],
    layout: Object.freeze({ bits: 64, description: "64 cells · one bit per cell · edges wrap" }),
    modeLabels: Object.freeze(["Life", "Sparks"]),
    manual: "Tap Z for one generation or hold it to run. Edit the 64 cells in the memory monitor. The board wraps at the edges.",
    alternateManual: "Tap Z to advance. A dark cell lights up with exactly two live neighbors. Every lit cell goes dark on the next step.",
    next(word, held, pressed) {
      if (!((held | pressed) & I.a)) return word;
      const sparks = Boolean(held & I.mode);
      let result = 0n;
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          let neighbors = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if ((dx || dy) && lit(word, (x + dx) & 7, (y + dy) & 7)) neighbors++;
            }
          }
          const alive = lit(word, x, y);
          if (sparks ? !alive && neighbors === 2 : neighbors === 3 || (neighbors === 2 && alive)) {
            result |= pixel(x, y);
          }
        }
      }
      return result;
    },
    note(_before, after, input) {
      if (input & I.a) return LIFE_SCALE[population(after) % LIFE_SCALE.length];
    },
    video: word => word,
    readout: word => `POPULATION ${population(word)}  ·  Z ADVANCES GENERATION`
  });

  const WELL_WIDTH = 5;
  const WELL_HEIGHT = 8;
  const FULL_ROW = (1n << BigInt(WELL_WIDTH)) - 1n;
  // Four-by-four masks in clockwise order, with the top row in the low nibble.
  const DROP_SHAPES = Object.freeze([
    0x000f, 0x1111, 0x000f, 0x1111, // I
    0x0033, 0x0033, 0x0033, 0x0033, // O
    0x0027, 0x0232, 0x0072, 0x0131, // T
    0x0071, 0x0113, 0x0047, 0x0322, // J
    0x0074, 0x0311, 0x0017, 0x0223, // L
    0x0036, 0x0231, 0x0036, 0x0231, // S
    0x0063, 0x0132, 0x0063, 0x0132  // Z
  ]);
  const DROP_NAMES = "IOTJLSZ";
  const MINI_DROP_SHAPES = Object.freeze([
    0x0003, 0x0011, 0x0003, 0x0011,
    0x0007, 0x0111, 0x0007, 0x0111,
    0x0031, 0x0013, 0x0023, 0x0032,
    0x0001, 0x0001, 0x0001, 0x0001
  ]);
  const MINI_DROP_NAMES = Object.freeze(["DOMINO", "BAR", "CORNER", "PLUG"]);
  const MINI_DROP_SEQUENCE = Object.freeze([
    0, 2, 1, 2, 0, 3, 1, 0, 2, 2, 3, 1, 0, 1, 2, 0,
    3, 2, 0, 1, 1, 2, 0, 3, 2, 1, 0, 2, 3, 1, 2, 0
  ]);
  // A seven-bit LFSR cycles through all 127 nonzero states. Zero can come
  // from a manual RAM edit, so the next lock puts it back on the cycle.
  function nextDropSequence(sequence, mini) {
    if (mini) return (sequence + 1) & 31;
    return (((sequence << 1) & 127) | (((sequence >> 6) ^ (sequence >> 5)) & 1)) || 1;
  }
  const dropType = (sequence, mini) => mini ? MINI_DROP_SEQUENCE[sequence & 31] : sequence % DROP_NAMES.length;
  const dropShape = (s, rotation) =>
    (s.mini ? MINI_DROP_SHAPES : DROP_SHAPES)[dropType(s.sequence, s.mini) * 4 + rotation];
  const dropFields = fields({
    board: 40, columnAndTimer: 5, y: 3, rotation: 2,
    sequence: 7, cleared: 4, gameOver: 1, initialized: 1, mini: 1
  });
  // Five columns × six clock positions fit in five bits.
  const dropRAM = Object.freeze({
    ...dropFields,
    pack(s) {
      return dropFields.pack({ ...s, columnAndTimer: (s.x ?? 0) + WELL_WIDTH * (s.divider ?? 0) });
    },
    unpack(word) {
      const { columnAndTimer, ...s } = dropFields.unpack(word);
      return { ...s, x: columnAndTimer % WELL_WIDTH, divider: Math.floor(columnAndTimer / WELL_WIDTH) };
    }
  });
  const dropBoot = Object.freeze([0, 1].map(mini => dropRAM.pack({
    x: 1, sequence: mini ? 0 : 70, initialized: 1, mini
  })));

  function dropFootprint(s, x = s.x, y = s.y, rotation = s.rotation) {
    const shape = dropShape(s, rotation);
    let footprint = 0n;
    for (let i = 0; i < 16; i++) {
      if (!(shape & (1 << i))) continue;
      const column = x + i % 4;
      const row = y + Math.floor(i / 4);
      if (column < 0 || column >= WELL_WIDTH || row >= WELL_HEIGHT) return 0n;
      footprint |= 1n << BigInt(row * WELL_WIDTH + column);
    }
    return footprint;
  }

  // Read the next ROM shape without advancing the generator. Only turn
  // pieces wider than two lamps, keeping the preview flush with the top.
  function nextPiecePreview(s) {
    const next = { sequence: nextDropSequence(s.sequence, s.mini), mini: s.mini };
    let shape = dropShape(next, 0);
    if (shape & 0xcccc) shape = dropShape(next, 1);
    let image = 0n;
    for (let y = 0; shape; y++, shape >>>= 4) {
      image |= BigInt(shape & 3) << BigInt(8 * y + 6);
    }
    return image;
  }

  function lockDropPiece(s, board, footprint) {
    let compacted = 0n;
    let destination = WELL_HEIGHT - 1;
    const filled = board | footprint;
    for (let y = WELL_HEIGHT - 1; y >= 0; y--) {
      const row = (filled >> BigInt(y * WELL_WIDTH)) & FULL_ROW;
      if (row === FULL_ROW) continue;
      compacted |= row << BigInt(destination * WELL_WIDTH);
      destination--;
    }
    s.board = compacted;
    s.cleared = Math.min(15, s.cleared + destination + 1);
    s.sequence = nextDropSequence(s.sequence, s.mini);
    s.x = 1;
    s.y = 0;
    s.rotation = 0;
    s.gameOver = Number(Boolean(compacted & dropFootprint(s)));
    return dropRAM.pack(s);
  }

  const blockDrop = Object.freeze({
    id: "block-drop",
    title: "Block Drop",
    setting: level => "Starting speed " + (6 - level),
    boot: dropBoot[0],
    icon: pixel(5, 1) | line(4, 2, 2, false) | pixel(4, 3) |
      pixel(2, 4) | pixel(6, 4) | line(1, 5, 2, false) | pixel(6, 5) |
      line(1, 6, 3, false) | line(5, 6, 2, false) | line(1, 7, 6, false),
    layout: dropRAM,
    modeLabels: Object.freeze(["Standard", "Mini"]),
    manual: "Stack pieces on the left. The next piece appears at top right. Use ← / → to move, ↑ to rotate, ↓ to fall faster, and Z to drop.",
    alternateManual: "Stack dominoes, straight and bent triples, and single-square plugs. Watch the top right for the next piece. Gravity stays steady.",
    mode(word) { return dropRAM.unpack(word).mini; },
    restart(word) { return dropBoot[this.mode(word)]; },
    next(word, held, pressed, tick = true) {
      const s = dropRAM.unpack(word);
      if ((pressed & I.mode) || !s.initialized) return dropBoot[switchPosition(held)];
      if (s.gameOver) return pressed & I.a ? this.restart(word) : word;
      const board = BigInt(s.board);
      const fits = (x, y, rotation) => {
        const footprint = dropFootprint(s, x, y, rotation);
        return footprint !== 0n && !(board & footprint);
      };
      if (!fits(s.x, s.y, s.rotation)) return dropRAM.pack({ ...s, gameOver: 1 });

      const slide = axis(held | pressed, I.right, I.left);
      if (slide && fits(s.x + slide, s.y, s.rotation)) s.x += slide;
      if (pressed & I.up) {
        const rotation = (s.rotation + 1) & 3;
        const offsets = s.mini ? [0, -1, 1] : [0, -1, 1, -2, 2, -3];
        const offset = offsets.find(offset => fits(s.x + offset, s.y, rotation));
        if (offset !== undefined) {
          s.x += offset;
          s.rotation = rotation;
        }
      }
      if (pressed & I.a) {
        while (fits(s.x, s.y + 1, s.rotation)) s.y++;
      } else {
        if (!tick && !(pressed & I.down)) return dropRAM.pack(s);
        s.divider++;
        const acceleration = s.mini ? 0 : Math.floor(s.cleared / 5);
        const interval = Math.max(1, difficulty(held) + 1 - acceleration);
        if (!((held | pressed) & I.down) && s.divider < interval) return dropRAM.pack(s);
        if (fits(s.x, s.y + 1, s.rotation)) {
          s.divider = 0;
          s.y++;
          return dropRAM.pack(s);
        }
      }
      s.divider = 0;
      return lockDropPiece(s, board, dropFootprint(s));
    },
    note(before, after) {
      const old = dropRAM.unpack(before);
      const s = dropRAM.unpack(after);
      if (!old.initialized || !s.initialized || old.gameOver) return;
      if (s.gameOver) return 49;
      if (s.sequence !== old.sequence) {
        const pieceSize = population(BigInt(dropShape(old, old.rotation)));
        return population(BigInt(s.board)) < population(BigInt(old.board)) + pieceSize ? 91 : 64;
      }
    },
    video(word) {
      const s = dropRAM.unpack(word);
      if (!s.initialized) return 0n;
      if (s.gameOver) return centeredScore(s.cleared);
      const board = BigInt(s.board) | dropFootprint(s);
      let image = nextPiecePreview(s);
      for (let y = 0; y < WELL_HEIGHT; y++) {
        const row = (board >> BigInt(y * WELL_WIDTH)) & FULL_ROW;
        image |= row << BigInt(y * 8);
      }
      return image;
    },
    readout(word) {
      const s = dropRAM.unpack(word);
      if (!s.initialized) return "REGISTER CLEARED";
      const nextType = dropType(nextDropSequence(s.sequence, s.mini), s.mini);
      const next = (s.mini ? MINI_DROP_NAMES : DROP_NAMES)[nextType];
      return `ROWS ${s.cleared}/15  ·  ${s.gameOver ? "STACK JAM · Z TO RESTART" : `NEXT ${next}`}`;
    }
  });

  globalThis.A64_LIBRARY = Object.freeze([pong, snake, blockDrop, breakout, life]);
})();
