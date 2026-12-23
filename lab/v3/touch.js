// The Lab controls use pointer events directly. Suppress the browser's
// tap gesture without synthesizing clicks or filtering rapid presses.
(() => {
  const studio = document.getElementById("studio");
  function preventGameTap(event) {
    if (studio && !document.body.classList.contains("match")) return;
    if (event.cancelable) event.preventDefault();
  }
  const surfaces =
    "body > canvas, #joy, #hold, #jump, aside, footer, #notice, .brand";
  for (const surface of document.querySelectorAll(surfaces)) {
    for (const type of ["touchstart", "touchend"]) {
      surface.addEventListener(type, preventGameTap, { passive: false });
    }
  }
})();
