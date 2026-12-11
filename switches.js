"use strict";

// The plastic grip moves continuously. Only a seated detent changes an input pin.
for (const input of document.querySelectorAll(".device-controls input")) {
  const housing = document.createElement("span");
  const grip = document.createElement("span");
  housing.className = "housing";
  grip.className = "grip";
  grip.setAttribute("aria-hidden", "true");
  input.before(housing);
  housing.append(input, grip);
  const min = Number(input.min);
  const stops = Number(input.max) - min;
  const position = () => (input.valueAsNumber - min) / stops;
  const move = ratio => housing.style.setProperty("--travel", ratio);
  let drag;
  move(position());

  function travel(event) {
    const track = input.getBoundingClientRect();
    const width = grip.getBoundingClientRect().width;
    return (event.clientX - track.left - width / 2) / (track.width - width);
  }
  function finish(event) {
    if (drag?.id !== event.pointerId) return;
    const target = event.type === "pointerup" ?
      Math.round((travel(event) - drag.offset) * stops) + min : input.valueAsNumber;
    drag = null;
    housing.classList.remove("sliding");
    const before = input.value;
    input.value = target;
    move(position());
    if (before !== input.value) {
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  input.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0) return;
    event.preventDefault();
    input.setPointerCapture(event.pointerId);
    const center = grip.getBoundingClientRect();
    const held = event.clientX >= center.left && event.clientX <= center.right;
    drag = { id: event.pointerId, offset: held ? travel(event) - position() : 0 };
    housing.classList.add("sliding");
    if (!held) move(Math.max(0, Math.min(1, travel(event))));
  });
  input.addEventListener("pointermove", event => {
    if (drag?.id === event.pointerId) move(Math.max(0, Math.min(1, travel(event) - drag.offset)));
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) input.addEventListener(type, finish);
  input.addEventListener("input", () => move(position()));
  input.addEventListener("change", () => globalThis.A64Foley?.play(stops === 1 ? "switch" : "step"));
}
