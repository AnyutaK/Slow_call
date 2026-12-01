// No account, analytics, or phone-number storage. Music uses bundled audio files.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';
  const number = $('number'), dial = $('dial'), wheel = $('wheel');
  const receiver = $('receiver'), status = $('status');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const MAX_DIGITS = 15;
  let value = '', drag = null, busy = false, rotation = 0;
  let animation = 0;
  const music = $('jazz');
  const tracks = [
    {title:'Lobby Time', file:'lobby-time.mp3', isrc:'USUAN1600054'},
    {title:'Jazz Brunch', file:'jazz-brunch.mp3', isrc:'USUAN1700074'},
    {title:'Bossa Antigua', file:'bossa-antigua.mp3', isrc:'USUAN1700069'},
    {title:'George Street Shuffle', file:'george-street-shuffle.mp3', isrc:'USUAN1300035'}
  ];
  let currentTrack = 0, musicRequested = false, musicLoading = false, musicAttempt = 0;
  const trackButtons = [];
  music.volume = 0.25;

  function element(name, attrs, parent) {
    const node = document.createElementNS(svgNS, name);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
    parent.appendChild(node);
    return node;
  }
  function polar(angle, radius) {
    const radians = angle * Math.PI / 180;
    return {x:180 + Math.cos(radians)*radius, y:180 + Math.sin(radians)*radius};
  }
  function announce(message) { status.textContent = message; }
  function normalise(text) {
    const plus = text.trim().startsWith('+');
    const digits = text.replace(/\D/g, '').slice(0, MAX_DIGITS);
    return (plus ? '+' : '') + digits;
  }
  function sync() {
    number.value = value;
    const available = /\d/.test(value) && !busy && !drag;
    receiver.setAttribute('aria-disabled', String(!available));
    if (available) receiver.setAttribute('href', `tel:${value}`);
    else receiver.removeAttribute('href');
    $('backspace').disabled = !value || busy || !!drag;
    $('clear').disabled = !value || busy || !!drag;
    number.readOnly = busy || !!drag;
  }
  function updateMusic() {
    const active = musicRequested || !music.paused;
    $('sound').setAttribute('aria-pressed', String(active));
    $('sound').innerHTML = `<span aria-hidden="true">♫</span> ${active ? 'Pause' : 'Play'} jazz`;
  }
  function trackCaption() {
    return `${currentTrack + 1} / ${tracks.length} · ${tracks[currentTrack].title}`;
  }
  function updateTrack() {
    $('music-status').textContent = trackCaption();
    $('music-track-credit').textContent = `“${tracks[currentTrack].title}” — Kevin MacLeod`;
    $('music-track-credit').setAttribute('href', `https://incompetech.com/music/royalty-free/index.html?isrc=${tracks[currentTrack].isrc}`);
    trackButtons.forEach((button, index) => {
      if (index === currentTrack) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }
  function pauseMusic() {
    musicAttempt++;
    musicRequested = false;
    musicLoading = false;
    music.pause();
    $('music-status').textContent = trackCaption();
    updateMusic();
  }
  async function playMusic() {
    const attempt = ++musicAttempt;
    musicRequested = true;
    musicLoading = true;
    $('music-status').textContent = 'Loading jazz…';
    updateMusic();
    try {
      // Start from a user gesture. No autoplay and no oscillator sound effects.
      await music.play();
      if (attempt !== musicAttempt) return;
      musicLoading = false;
      $('music-status').textContent = trackCaption();
    } catch (error) {
      if (attempt !== musicAttempt) return;
      musicRequested = false;
      musicLoading = false;
      $('music-status').textContent = error.name === 'NotAllowedError'
        ? 'Tap Play jazz to allow music.'
        : 'Music could not load. Keep the audio folder beside index.html.';
    }
    updateMusic();
  }
  function toggleMusic() {
    if (musicRequested || !music.paused) { pauseMusic(); return; }
    return playMusic();
  }
  function selectTrack(index, shouldPlay = musicRequested || !music.paused) {
    pauseMusic(); // Invalidate any pending play promise before replacing its source.
    currentTrack = (index + tracks.length) % tracks.length;
    music.src = `audio/${tracks[currentTrack].file}`;
    music.load();
    updateTrack();
    if (shouldPlay) return playMusic();
  }
  tracks.forEach((track, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.textContent = `${String(index + 1).padStart(2, '0')}   ${track.title}`;
    button.setAttribute('aria-label', `Play ${track.title}`);
    button.addEventListener('click', () => {
      selectTrack(index, true);
      $('playlist-menu').removeAttribute('open');
      $('playlist-menu').querySelector('summary').focus();
    });
    trackButtons.push(button);
    item.appendChild(button);
    $('playlist').appendChild(item);
  });
  $('music-prev').addEventListener('click', () => selectTrack(currentTrack - 1));
  $('music-next').addEventListener('click', () => selectTrack(currentTrack + 1));
  $('playlist-menu').addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      $('playlist-menu').removeAttribute('open');
      $('playlist-menu').querySelector('summary').focus();
    }
  });
  music.addEventListener('ended', () => {
    if (music.ended && musicRequested && !document.hidden) selectTrack(currentTrack + 1, true);
  });
  music.addEventListener('pause', () => {
    // Source changes queue pause events. Do not let an old event cancel the
    // next track while it loads, or interrupt automatic advancement at the end.
    if (!music.paused || musicLoading || music.ended) return;
    musicRequested = false;
    updateMusic();
  });
  music.addEventListener('error', () => {
    musicAttempt++;
    musicRequested = false;
    musicLoading = false;
    music.pause();
    $('music-status').textContent = 'Music could not load. Keep the audio folder beside index.html.';
    updateMusic();
  });
  $('music-volume').addEventListener('input', event => {
    music.volume = Math.max(0, Math.min(1, Number(event.target.value) / 100));
  });
  window.addEventListener('pagehide', pauseMusic);
  updateTrack();
  function setRotation(degrees) {
    rotation = degrees;
    wheel.setAttribute('transform', `rotate(${degrees} 180 180)`);
    // The SVG transform handles the pivot; CSS transform-origin must not add one.
  }
  function animateTo(target, duration, done) {
    const startValue = rotation;
    const start = performance.now();
    const frame = now => {
      const t = Math.min((now - start) / duration, 1);
      setRotation(startValue + (target - startValue) * t);
      if (t < 1) animation = requestAnimationFrame(frame);
      else {animation = 0; done();}
    };
    animation = requestAnimationFrame(frame);
  }
  function canAppend() {
    if (value.replace(/\D/g, '').length >= MAX_DIGITS) {
      announce('That’s 15 digits. Delete a digit before adding another.');
      return false;
    }
    return true;
  }
  function appendDigit(digit) {
    if (canAppend()) {
      value += digit;
      announce(`${digit} added. Keep dialing, or lift the receiver.`);
    }
    sync();
  }
  function returnDial(digit, commit) {
    busy = true; sync();
    const duration = reduceMotion.matches ? 60 : Math.max(180, rotation * 3);
    announce(commit ? 'Winding back…' : 'Turn all the way to the stop to add a digit.');
    animateTo(0, duration, () => {
      busy = false;
      if (commit) appendDigit(digit);
      else sync();
    });
  }
  function autoDial(digit, limit) {
    if (busy || drag || !canAppend()) return;
    busy = true; sync(); announce(`Dialing ${digit}…`);
    animateTo(limit, reduceMotion.matches ? 60 : Math.max(170, limit * 1.1), () => returnDial(digit, true));
  }
  function pointerAngle(event) {
    const rect = dial.getBoundingClientRect();
    return Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;
  }
  function release(event, cancelled = false) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    const current = drag;
    drag = null;
    if (dial.hasPointerCapture(current.pointerId)) dial.releasePointerCapture(current.pointerId);
    // A tap is an accessible shortcut; any deliberate partial spin must reach the stop.
    if (!cancelled && !current.moved) {
      autoDial(current.digit, current.limit);
    } else {
      returnDial(current.digit, !cancelled && rotation >= current.limit - 7);
    }
  }

  // Fine concentric machining marks and bevels remain decorative: the original
  // circular SVG coordinate system and the digit hit areas are preserved.
  for (let radius = 82; radius < 134; radius += 1.4) {
    element('circle', {cx:180, cy:180, r:radius, fill:'none', stroke:'#665842', 'stroke-width':.25, opacity:.14}, $('machined-lines'));
  }
  '1234567890'.split('').forEach((digit, index) => {
    const angle = -45 - index * 30, limit = 60 + index * 30;
    const point = polar(angle, 112), labelPoint = polar(angle, 153);
    const label = element('text', {x:labelPoint.x, y:labelPoint.y + 4, 'text-anchor':'middle', class:'digit-label', 'aria-hidden':'true'}, $('labels'));
    label.textContent = digit;
    const letters = element('text', {x:labelPoint.x, y:labelPoint.y + 13, 'text-anchor':'middle', class:'digit-letters', 'aria-hidden':'true'}, $('labels'));
    letters.textContent = ['','ABC','DEF','GHI','JKL','MNO','PQRS','TUV','WXYZ','OPERATOR'][index];
    element('circle', {cx:point.x, cy:point.y, r:19, fill:'black'}, $('hole-mask'));
    element('circle', {cx:point.x, cy:point.y, r:20.5, fill:'url(#holeWell)', stroke:'url(#holeBevel)', 'stroke-width':3}, $('finger-finishes'));
    element('circle', {cx:point.x, cy:point.y, r:18.6, fill:'none', stroke:'#141712', 'stroke-width':.65, opacity:.6}, $('finger-finishes'));
    const hole = element('circle', {cx:point.x, cy:point.y, r:19, class:'finger', role:'button', tabindex:'0', 'aria-label':`Dial ${digit}`, 'data-digit':digit}, $('finger-holes'));
    hole.addEventListener('pointerdown', event => {
      if (busy || drag || (event.pointerType === 'mouse' && event.button !== 0) || !canAppend()) return;
      event.preventDefault();
      drag = {digit, limit, pointerId:event.pointerId, lastAngle:pointerAngle(event), total:0, moved:false, startX:event.clientX, startY:event.clientY};
      dial.setPointerCapture(event.pointerId);
      sync(); announce(`Turn ${digit} clockwise to the metal stop.`);
    });
    hole.addEventListener('click', event => {
      // Keyboard and assistive-technology activation; pointer taps are handled on release.
      if (event.detail === 0) autoDial(digit, limit);
    });
    hole.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); autoDial(digit, limit); }
    });
  });
  dial.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const angle = pointerAngle(event);
    let delta = angle - drag.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    drag.lastAngle = angle;
    drag.total = Math.max(0, Math.min(drag.limit, drag.total + delta));
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 7) drag.moved = true;
    setRotation(drag.total);
    if (rotation >= drag.limit - 7) announce('At the stop. Let go to add the digit.');
  });
  dial.addEventListener('pointerup', event => release(event));
  dial.addEventListener('pointercancel', event => release(event, true));
  dial.addEventListener('lostpointercapture', event => release(event, true));
  window.addEventListener('blur', () => { if (drag) release(null, true); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && drag) release(null, true);
    if (document.hidden) pauseMusic();
  });
  number.addEventListener('input', () => {
    value = normalise(number.value); sync();
    announce(value ? 'Number updated. Lift the receiver when you’re ready.' : 'A little spin. A little connection.');
  });
  $('backspace').addEventListener('click', () => {value = value.slice(0, -1); sync(); announce('Last digit deleted.');});
  $('clear').addEventListener('click', () => {value = ''; sync(); announce('Number cleared. Start a new hello.');});
  $('sound').addEventListener('click', toggleMusic);
  receiver.addEventListener('click', event => {
    if (receiver.getAttribute('aria-disabled') === 'true') {
      event.preventDefault(); announce('Dial or type a number first.'); return;
    }
    pauseMusic();
    announce('Passing the number to your phone app. Confirm the call there.');
  });
  receiver.addEventListener('keydown', event => {
    if (event.key === ' ' || (event.key === 'Enter' && !receiver.hasAttribute('href'))) {
      event.preventDefault(); receiver.click();
    }
  });
  for (const digit of ['1','2','3','4','5','6','7','8','9','+','0','⌫']) {
    const key = document.createElement('button');
    key.textContent = digit;
    key.setAttribute('aria-label', digit === '⌫' ? 'Delete last digit' : digit === '+' ? 'Add international prefix' : `Enter ${digit}`);
    key.addEventListener('click', () => {
      if (busy || drag) return;
      if (digit === '⌫') {value = value.slice(0, -1); sync(); announce('Last digit deleted.');}
      else if (digit === '+') {if (!value.startsWith('+')) value = '+' + value; sync();}
      else {appendDigit(digit);}
    });
    $('keypad').appendChild(key);
  }
  sync();
})();
