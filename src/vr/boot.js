import './vr.css';
function unavailable() {
  document.getElementById('vr-status').textContent =
    'VR needs a working WebGL 2 context. Return to the site to use the 2D skyline.';
  document.getElementById('vr-form').hidden = true;
  document.body.style.background = 'linear-gradient(#04081777,#04081799),url(/og-image.jpg) center/cover';
}
try {
  if (!document.createElement('canvas').getContext('webgl2')) unavailable();
  else await import('./main.js');
} catch {
  unavailable();
}
