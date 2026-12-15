(function () {
  'use strict';
  // Philippine Standard Time clock (the original loads this from gwhs.i.gov.ph).
  function startClock() {
    var el = document.getElementById('pst-time');
    if (!el || typeof Intl === 'undefined') return;
    var fmt = new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: '2-digit',
      year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true
    });
    var tick = function () { el.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 1000);
  }
  // Some snapshots kept a stale iframe URL; normalize it.
  function fixFooter() {
    var frame = document.getElementById('footer-gwt-frame');
    if (frame && frame.src.indexOf('gwhs.i.gov.ph') !== -1) frame.src = '/_gov/gwhs.i.gov.ph/gwt-footer/footer-source.html';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { startClock(); fixFooter(); });
  } else { startClock(); fixFooter(); }
})();
