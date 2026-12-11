"use strict";

// Each leaflet has its own fixed printing and handling history.
globalThis.A64Paper = (() => {
  const stock = {
    // seed, wear, height of cross-fold, turned corner in pixels
    pong:         [109, .92, 51, 18],
    snake:        [241, .65, 62, 0],
    "block-drop": [307, .38, 46, 10],
    breakout:     [433, .79, 56, 15],
    life:         [521, .16, 40, 0]
  };
  function print(paper, id) {
    if (paper.dataset.edition === id) return;
    paper.dataset.edition = id;
    let [seed, wear, fold, corner] = stock[id];
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    paper.style.setProperty("--wear", wear);
    paper.style.setProperty("--fold", fold + "%");
    paper.style.setProperty("--ear", corner + "px");
    paper.style.setProperty("--slant", (179.1 + random() * 1.8) + "deg");
    // A single fine paper-grain tile, plus sparse ink and lint across the sheet.
    const tile = document.createElement("canvas");
    tile.width = 213;
    tile.height = 179;
    const ctx = tile.getContext("2d");
    const grain = ctx.createImageData(tile.width, tile.height);
    for (let i = 0; i < grain.data.length; i += 4) {
      const light = random() > .64;
      grain.data.set(light ? [255, 253, 241, random() * 47] : [99, 69, 33, random() * 14], i);
    }
    ctx.putImageData(grain, 0, 0);
    paper.style.setProperty("--grain", "url(" + tile.toDataURL() + ")");
    const marks = [];
    for (let i = 0; i < 15 + wear * 65; i++) {
      const x = (random() * 100).toFixed(2);
      const y = (random() * 100).toFixed(2);
      const r = (.35 + random() * .85).toFixed(2);
      marks.push("radial-gradient(circle at " + x + "% " + y +
        "%, rgba(57,40,18," + (.15 + random() * .55) + "), transparent " + r + "px)");
    }
    paper.style.setProperty("--flecks", marks.join(","));
  }
  return Object.freeze({ print });
})();
