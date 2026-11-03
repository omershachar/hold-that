// Entry point. The game needs WebGL; when a machine cannot give it one (no GPU driver, a locked-down
// browser, hardware acceleration switched off) the renderer throws while the game loads. Instead of a black
// page, say what happened and what usually fixes it.
import('./main.js').catch(err => {
  const webgl = /WebGL/i.test(String(err && err.message));
  const plate = document.createElement('div'); plate.className = 'overlay'; plate.setAttribute('role', 'alert');
  plate.innerHTML = `<div class="plate"><div class="eyebrow">Battle Room</div><h2>${webgl ? 'No 3D graphics here' : 'The game failed to start'}</h2>
    <p>${webgl ? 'This browser could not open a WebGL context, which the room needs to draw. Turn on hardware acceleration (browser settings), update the graphics driver, or try another browser.' : 'Something went wrong while loading. Reloading usually fixes it.'}</p>
    <p class="dim"></p><div class="actions"><button class="btn" type="button">Reload</button></div></div>`;
  plate.querySelector('.dim').textContent = String(err && err.message || err).slice(0, 300);
  plate.querySelector('button').addEventListener('click', () => location.reload());
  for (const el of document.querySelectorAll('body > *')) if (el.id !== 'c') el.hidden = true;
  document.body.appendChild(plate);
  console.error(err);
});
