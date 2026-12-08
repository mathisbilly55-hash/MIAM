// MIAM - applique le thème avant l'affichage, pour éviter un éclair blanc ou noir.
(function () {
  // Auto : clair entre ces deux heures (en minutes), sombre le reste du temps. Réglable dans Profil.
  var from = 420, to = 1080, pick = 'dark', shown = '';
  function mins(t) { var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t || ''); return m ? m[1] * 60 + +m[2] : null; }
  function text(n) { return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
  try { var h = (localStorage.getItem('miam-theme-hours') || '').split('-'), a = mins(h[0]), b = mins(h[1]); if (a !== null && b !== null && a !== b) { from = a; to = b; } } catch (e) { /* heures par défaut */ }
  try { pick = localStorage.getItem('miam-theme') || 'dark'; } catch (e) { /* réglage par défaut */ }
  function paint() {
    var d = new Date(), n = d.getHours() * 60 + d.getMinutes();
    var day = from < to ? n >= from && n < to : n >= from || n < to; // une plage peut passer minuit
    var t = pick === 'auto' ? (day ? 'light' : 'dark') : pick;
    if (t === shown) return;
    shown = t;
    document.documentElement.dataset.miam = t;
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t === 'light' ? '#f2f2f7' : '#000000';
  }
  // Le changement se fait aussi pendant l'utilisation, et au retour dans l'application.
  setInterval(paint, 20000);
  document.addEventListener('visibilitychange', paint);
  window.addEventListener('pageshow', paint);
  window.miamTheme = { get: function () { return pick; }, set: function (v) { pick = v; try { localStorage.setItem('miam-theme', v); } catch (e) { /* sans gravité */ } paint(); },
    hours: function () { return [text(from), text(to)]; },
    setHours: function (x, y) { var p = mins(x), q = mins(y); if (p === null || q === null || p === q) return false; from = p; to = q; try { localStorage.setItem('miam-theme-hours', x + '-' + y); } catch (e) { /* sans gravité */ } paint(); return true; } };
  paint();
})();
