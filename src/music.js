// Musique de fond : lecteur YouTube invisible, en boucle, piloté par le réglage du son du jeu.
// « Tannhäuser Gate », Coldfire Ambient SciFi (https://www.youtube.com/watch?v=I3P0EyjZgAc).
const VIDEO = 'I3P0EyjZgAc';
const LEVEL = 1; // le réglage « Musique » (0,6 par défaut) la garde sous les bruitages

let player = null, ready = false, wanted = false, vol = 0.35, level = 0.6, muted = false;

export function init(prefs) {
  vol = prefs.vol; level = prefs.music ?? 0.6;
  muted = prefs.muted;
  const host = document.createElement('div');
  host.id = 'music';
  host.innerHTML = '<div id="music-player"></div>';
  document.body.appendChild(host);
  window.onYouTubeIframeAPIReady = () => {
    player = new window.YT.Player('music-player', {
      width: 200, height: 113, videoId: VIDEO,
      playerVars: { autoplay: 0, controls: 0, loop: 1, playlist: VIDEO, disablekb: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: () => { ready = true; apply(); if (wanted) player.playVideo(); },
      },
    });
  };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(s);
  // Le navigateur n'autorise la lecture qu'après un geste de l'utilisateur.
  const start = () => { wanted = true; if (ready) player.playVideo(); };
  window.addEventListener('pointerdown', start, { once: true });
  window.addEventListener('keydown', start, { once: true });
}

function apply() {
  if (!ready) return;
  player.setVolume(Math.round(vol * level * LEVEL * 100));
  if (muted) player.mute(); else player.unMute();
}
export function setVolume(v) { vol = v; apply(); }
export function setLevel(v) { level = v; apply(); }
export function setMuted(m) { muted = m; apply(); }
