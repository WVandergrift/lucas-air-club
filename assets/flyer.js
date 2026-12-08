(async () => {
  const image = document.getElementById('original');
  const card = document.getElementById('flyer-card');
  const view = document.getElementById('flyer-view');
  const stack = document.getElementById('planes');
  const hint = document.getElementById('motion-hint');
  const button = document.getElementById('tilt');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // Outlines in the original flyer's 1199 × 1312 coordinate system.
  // Each printed piece is removed from the background before it is lifted.
  const pieces = [
    {depth: .72, points: [[331,252],[328,118],[456,104],[460,88],[531,86],[495,58],[491,13],[545,3],[568,21],[612,6],[670,12],[704,57],[712,91],[746,94],[786,88],[864,102],[879,133],[867,176],[839,199],[815,201],[805,253],[435,267],[392,267],[393,249]]},
    {depth: .59, points: [[347,277],[839,249],[846,295],[354,322]]},
    {depth: 1.14, points: [[192,364],[321,332],[624,310],[857,294],[927,301],[947,318],[974,313],[982,341],[952,355],[973,363],[956,377],[993,373],[974,405],[843,421],[791,435],[831,462],[862,504],[846,544],[794,550],[993,542],[1057,556],[1028,582],[1055,594],[1033,610],[1043,631],[1007,648],[463,677],[185,683],[171,661],[204,647],[171,642],[183,614],[156,606],[177,592],[339,567],[397,559],[328,545],[331,502],[350,489],[374,489],[352,473],[230,484],[192,478],[207,462],[163,456],[191,435],[183,428],[215,403],[186,397],[225,377]]},
    {depth: .47, points: [[105,679],[1085,677],[1097,694],[1097,787],[1076,800],[124,804],[103,788]]},
    {depth: .8, points: [[143,804],[1041,802],[1053,830],[1053,1007],[1027,1025],[163,1025],[140,1004]]},
    {depth: .54, points: [[100,1031],[1100,1029],[1112,1046],[1112,1279],[1090,1290],[106,1290],[88,1277],[88,1052]]},
  ];
  function canvas(width, height) {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    return el;
  }
  function outline(context, points) {
    context.beginPath();
    context.moveTo(...points[0]);
    points.slice(1).forEach(point => context.lineTo(...point));
    context.closePath();
  }
  try { await image.decode(); } catch { return; }
  const w = image.naturalWidth, h = image.naturalHeight;
  const base = canvas(w, h);
  const bg = base.getContext('2d');
  if (!bg) return;
  bg.drawImage(image, 0, 0);
  bg.globalCompositeOperation = 'destination-out';
  for (const piece of pieces) {
    const xs = piece.points.map(p => p[0]), ys = piece.points.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
    const layer = canvas(width, height);
    const ctx = layer.getContext('2d');
    ctx.translate(-x, -y);
    outline(ctx, piece.points);
    ctx.clip();
    ctx.drawImage(image, 0, 0);
    outline(bg, piece.points);
    bg.fill();
    Object.assign(layer.style, {left: x/w*100+'%', top: y/h*100+'%', width: width/w*100+'%', height: height/h*100+'%'});
    piece.layer = layer;
  }
  // Pull surrounding park colors into the cutouts. Only the thin strips
  // uncovered by parallax ever show; there is no second copy of the lettering.
  const pyramid = [base];
  let level = base;
  while (level.width > 1 || level.height > 1) {
    const smaller = canvas(Math.ceil(level.width/2), Math.ceil(level.height/2));
    smaller.getContext('2d').drawImage(level, 0, 0, smaller.width, smaller.height);
    pyramid.push(smaller);
    level = smaller;
  }
  const clean = canvas(w, h);
  const cleanCtx = clean.getContext('2d');
  cleanCtx.fillStyle = '#101924';
  cleanCtx.fillRect(0, 0, w, h);
  pyramid.reverse().forEach(el => cleanCtx.drawImage(el, 0, 0, w, h));
  clean.style.cssText = 'inset:0;width:100%;height:100%';
  stack.append(clean, ...pieces.map(piece => piece.layer));
  card.classList.add('ready');

  let targetX = 0, targetY = 0, x = 0, y = 0, frame = 0;
  function draw() {
    x += (targetX-x)*.2; y += (targetY-y)*.2;
    if (Math.abs(targetX-x) < .002) x = targetX;
    if (Math.abs(targetY-y) < .002) y = targetY;
    const distance = Math.min(12, card.clientWidth*.023);
    card.style.setProperty('--rx', (-y*6).toFixed(2)+'deg');
    card.style.setProperty('--ry', (x*7.5).toFixed(2)+'deg');
    card.style.setProperty('--glow', (Math.max(Math.abs(x),Math.abs(y))*.4).toFixed(3));
    card.style.setProperty('--gx', (50-x*50)+'%');
    card.style.setProperty('--gy', (45-y*45)+'%');
    for (const {layer,depth} of pieces) {
      layer.style.transform = 'translate('+ (x*distance*depth).toFixed(2)+'px,'+(y*distance*depth).toFixed(2)+'px)';
    }
    frame = x !== targetX || y !== targetY ? requestAnimationFrame(draw) : 0;
  }
  function aim(dx, dy) {
    targetX = clamp(dx, -1, 1); targetY = clamp(dy, -1, 1);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  let tracking = null, dragged = false, sensorMode = false;
  function pointerAim(event) {
    const rect = view.getBoundingClientRect();
    aim((event.clientX-rect.left)/rect.width*2-1, (event.clientY-rect.top)/rect.height*2-1);
  }
  view.addEventListener('pointerdown', event => {
    dragged = false;
    tracking = {id:event.pointerId, x:event.clientX, y:event.clientY};
  });
  view.addEventListener('pointermove', event => {
    if (motion.matches || sensorMode) return;
    if (event.pointerType === 'mouse') pointerAim(event);
    if (tracking?.id === event.pointerId) {
      const dx = event.clientX-tracking.x, dy = event.clientY-tracking.y;
      if (Math.hypot(dx,dy) > 8) dragged = true;
      if (event.pointerType !== 'mouse' && dragged) aim(dx/70,dy/70);
    }
  });
  function release() { tracking = null; if (!sensorMode) aim(0,0); }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  view.addEventListener('pointerleave', () => { if (!tracking && !sensorMode) aim(0,0); });
  view.addEventListener('click', e => { if (dragged && e.detail) { e.preventDefault(); dragged=false; } }, true);

  const available = window.isSecureContext && 'DeviceOrientationEvent' in window &&
    (navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches);
  document.querySelector('.motion-controls').hidden = false;
  button.hidden = !available;
  function idleHint() {
    return motion.matches ? 'Still view · reduced motion' : matchMedia('(hover:hover)').matches ? 'Move your pointer to explore in 3D' : 'Drag the flyer to explore in 3D';
  }
  hint.textContent = idleHint();
  let baseline = null, sensorTimeout;
  function stop(message = idleHint()) {
    sensorMode = false; baseline = null;
    clearTimeout(sensorTimeout);
    window.removeEventListener('deviceorientation', orientation);
    button.setAttribute('aria-pressed','false');
    button.textContent = 'Enable phone tilt';
    hint.textContent = message;
    aim(0,0);
  }
  function orientation(event) {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    clearTimeout(sensorTimeout);
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    if (!baseline || baseline.angle !== angle) baseline = {beta:event.beta, gamma:event.gamma, angle};
    const delta = (value, base) => ((value-base+540)%360-180)/20;
    const dx = delta(event.gamma,baseline.gamma), dy = delta(event.beta,baseline.beta);
    const rad = angle*Math.PI/180;
    aim(dx*Math.cos(rad)+dy*Math.sin(rad),dy*Math.cos(rad)-dx*Math.sin(rad));
    hint.textContent = 'Tilt your phone to explore';
  }
  button.addEventListener('click', async () => {
    if (sensorMode) {stop();return;}
    button.disabled = true;
    try {
      const sensor = window.DeviceOrientationEvent;
      if (typeof sensor.requestPermission === 'function' && await sensor.requestPermission() !== 'granted') {
        stop('Tilt permission is off. Drag to explore.'); return;
      }
      sensorMode = true; baseline = null;
      button.setAttribute('aria-pressed','true');
      button.textContent = 'Turn off tilt';
      hint.textContent = 'Move your phone gently…';
      window.addEventListener('deviceorientation',orientation);
      sensorTimeout = setTimeout(() => stop('No tilt signal. Drag to explore.'),3500);
    } catch {stop('Tilt unavailable. Drag to explore.');}
    finally {button.disabled = false;}
  });
  motion.addEventListener('change', () => stop());
  document.addEventListener('visibilitychange', () => {if (document.hidden) stop();});
})();
