// Presentation only. Form payloads and endpoints stay in the existing pages.
(() => {
  'use strict';
  const one = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const year = one('[data-year]');
  if (year) {
    const localYear = new Intl.DateTimeFormat('en-IN', {year:'numeric',timeZone:'Asia/Kolkata'});
    const refreshYear = () => { year.textContent = localYear.format(new Date()); };
    refreshYear();
    window.addEventListener('pageshow',refreshYear);
    document.addEventListener('visibilitychange',refreshYear);
    // Catch January 1 even if the page stays open over midnight.
    setInterval(refreshYear,60000);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = one('#navMenu');
  const toggle = one('#hamburger');
  if (menu && toggle) {
    function openMenu(open) {
      menu.classList.toggle('active', open);
      toggle.classList.toggle('active', open);
      toggle.setAttribute('aria-expanded', String(open));
    }
    toggle.addEventListener('click', () => openMenu(!menu.classList.contains('active')));
    document.addEventListener('click', e => {
      if (!toggle.contains(e.target)) openMenu(false);
    });
    document.addEventListener('focusin', e => {
      if (!menu.contains(e.target) && !toggle.contains(e.target)) openMenu(false);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && menu.classList.contains('active')) {
        openMenu(false);
        toggle.focus();
      }
    });
    matchMedia('(max-width:1120px)').addEventListener('change', () => openMenu(false));
  }

  // Isometric construction lines drawn at the edge of the statistics panel.
  const panel = one('.hero-stats');
  if (panel) {
    let fine = '', outline = '';
    function tower(x, y, w, d, floors) {
      const h = floors * 13;
      const point = (u,v,z) => [x+u-v,y+(u+v)*0.48-z].join(',');
      const p = point;
      for (let i = 0; i <= floors; i++) {
        const z = i * 13;
        fine += 'M'+p(0,d,z)+'L'+p(w,d,z)+' '+p(w,0,z);
      }
      for (let u = 0; u <= w; u += 8) fine += 'M'+p(u,d,0)+'L'+p(u,d,h);
      for (let v = 0; v <= d; v += 8) fine += 'M'+p(w,v,0)+'L'+p(w,v,h);
      outline += 'M'+p(0,d,0)+'L'+p(0,d,h)+' '+p(0,0,h)+' '+p(w,0,h)+' '+p(w,0,0)
        +'M'+p(0,d,h)+'L'+p(w,d,h)+' '+p(w,0,h)+'M'+p(w,d,h)+'L'+p(w,d,0);
    }
    tower(165,260,80,96,18);
    tower(72,290,64,48,12);
    tower(264,285,96,48,10);
    panel.insertAdjacentHTML('beforeend', '<svg class="drawing" aria-hidden="true" viewBox="0 0 290 320" preserveAspectRatio="xMaxYMid slice" fill="none" stroke="white"><path opacity=".55" stroke-width=".7" d="'+fine+'"/><path class="trace" pathLength="1" d="'+outline+'"/></svg>');
  }

  // Photo galleries only. Keep the images unobstructed and preserve their crossfade.
  all('.slider,.service-slider').forEach(root => {
    const items = all('img',root);
    if (items.length < 2) return;
    const heading = root.closest('.service-row')?.querySelector('h3');
    const label = heading?.textContent.trim() || (root.matches('.portrait-slider') ? 'Team photos' : 'Project photos');
    root.tabIndex = 0;
    root.setAttribute('role','region');
    root.setAttribute('aria-roledescription','carousel');
    root.setAttribute('aria-label',label+'. Swipe or use the left and right arrows. Space pauses or resumes.');
    root.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Space');
    root.style.cursor = 'grab';
    root.style.webkitTouchCallout = 'none';
    items.forEach(img => { img.draggable = false; });
    let index = 0, timer, visible = false, hover = false, start = null;
    let paused = reduced.matches;

    function schedule() {
      clearTimeout(timer);
      if (visible && !document.hidden && !paused && !hover && !start) {
        timer = setTimeout(() => move(1),4000);
      }
    }
    function move(delta) {
      index = (index+delta+items.length)%items.length;
      items.forEach((img,i) => {
        img.classList.toggle('active',i === index);
        img.setAttribute('aria-hidden',String(i !== index));
      });
      schedule();
    }
    root.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') { hover = true; schedule(); }
    });
    root.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') { hover = false; schedule(); }
    });
    root.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || start) return;
      root.setPointerCapture(e.pointerId);
      start = {id:e.pointerId, x:e.clientX, y:e.clientY};
      root.style.cursor = 'grabbing';
      schedule();
    });
    function release(e) {
      if (!start || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      root.style.cursor = 'grab';
      if (e.pointerType === 'mouse') hover = root.matches(':hover');
      if (e.type === 'pointerup' && Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy)) {
        move(dx < 0 ? 1 : -1);
      } else schedule();
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      root.addEventListener(type,release);
    }

    // One slide per horizontal trackpad gesture, without taking over vertical scrolling.
    let distance = 0, advanced = false, lastWheel = -Infinity;
    root.addEventListener('wheel', e => {
      if (start || e.ctrlKey || Math.abs(e.deltaX) <= 1.5 * Math.abs(e.deltaY)) return;
      if (e.cancelable) e.preventDefault();
      if (e.timeStamp - lastWheel > 220) { distance = 0; advanced = false; }
      lastWheel = e.timeStamp;
      distance += e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientWidth : 1);
      if (!advanced && Math.abs(distance) >= 42) {
        advanced = true;
        move(distance > 0 ? 1 : -1);
      }
    },{passive:false});
    root.addEventListener('keydown', e => {
      if (start || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') move(e.key === 'ArrowLeft' ? -1 : 1);
      else if (e.key === ' ') {
        if (!e.repeat) paused = !paused;
        schedule();
      } else return;
      e.preventDefault();
    });
    document.addEventListener('visibilitychange',schedule);
    reduced.addEventListener('change', () => { paused = reduced.matches; schedule(); });
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(root);
    move(0);
  });

  const track = one('.logo-track');
  if (track) {
    const strip = track.parentElement;
    const items = all('img',track);
    const count = items.length / 2;
    for (const [i,img] of items.entries()) {
      img.draggable = false;
      if (i >= count) { img.alt = ''; img.setAttribute('aria-hidden','true'); }
    }
    let offset = 0, pitch = 0, frame = null, last = null, gesture = null;
    let visible = false, hover = false, paused = reduced.matches;
    function paint() {
      const length = pitch * count;
      if (!length) return;
      offset = ((offset % length) + length) % length;
      track.style.transform = 'translate3d('+(-offset)+'px,0,0)';
    }
    function resize() {
      const size = (track.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap))/items.length;
      if (!size) return;
      if (pitch) offset *= size/pitch;
      pitch = size;
      paint();
    }
    const canMove = () => visible && !document.hidden && !paused && !hover && !gesture;
    function animate(time) {
      frame = null;
      if (!canMove()) return;
      offset += Math.min(50,time-(last ?? time)) * .045;
      last = time;
      paint();
      frame = requestAnimationFrame(animate);
    }
    function sync() {
      if (frame !== null) cancelAnimationFrame(frame);
      last = frame = null;
      if (canMove()) frame = requestAnimationFrame(animate);
    }
    strip.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse') { hover = true; sync(); }
    });
    strip.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') { hover = false; sync(); }
    });
    strip.addEventListener('dragstart', e => e.preventDefault());
    strip.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || gesture) return;
      gesture = {id:e.pointerId, x:e.clientX, y:e.clientY, start:offset, time:e.timeStamp, moved:false};
      strip.setPointerCapture(e.pointerId);
      sync();
    });
    function drag(e) {
      if (!gesture || e.pointerId !== gesture.id) return;
      const dx = e.clientX - gesture.x;
      if (Math.abs(dx)>4 || Math.abs(e.clientY-gesture.y)>4) gesture.moved = true;
      if (gesture.moved) { offset = gesture.start - dx; paint(); }
    }
    strip.addEventListener('pointermove',drag);
    function release(e) {
      if (!gesture || e.pointerId !== gesture.id) return;
      if (e.type === 'pointerup') {
        drag(e);
        if (!gesture.moved && e.pointerType !== 'mouse' && e.timeStamp - gesture.time < 300) paused = !paused;
        if (e.pointerType === 'mouse') hover = strip.matches(':hover');
      }
      gesture = null;
      sync();
    }
    for (const event of ['pointerup','pointercancel','lostpointercapture']) strip.addEventListener(event,release);
    strip.addEventListener('keydown', e => {
      if (gesture || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        offset += pitch * (e.key === 'ArrowRight' ? 1 : -1);
        paint();
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (!e.repeat) paused = !paused;
      } else return;
      e.preventDefault();
      sync();
    });
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
    new IntersectionObserver(([entry]) => {visible = entry.isIntersecting; sync();}).observe(strip);
    resize();
    new ResizeObserver(resize).observe(track);
    strip.setAttribute('data-ready','true');
  }

  all('form').forEach(form => {
    all('.form-group',form).forEach(group => {
      const input = one('input:not([type=radio]),select,textarea',group);
      const label = one('label',group);
      if (!input || !label) return;
      input.id ||= form.id+'-'+input.name;
      label.htmlFor = input.id;
      const hint = {name:'name',email:'email',phone:'tel-national'}[input.name];
      if (hint) input.autocomplete = hint;
    });
    const rating = one('.rating-input',form);
    if (rating) {
      rating.setAttribute('role','radiogroup');
      rating.setAttribute('aria-label','Your rating');
    }
    all('input[type=radio]',form).forEach(star => star.setAttribute('aria-label',star.value+' stars'));
    const text = one('textarea[maxlength]',form);
    if (text) {
      const counter = document.createElement('span');
      counter.className = 'counter';
      const sync = () => {counter.textContent = text.value.length+' / '+text.maxLength;};
      text.after(counter);
      text.addEventListener('input',sync);
      form.addEventListener('reset',()=>requestAnimationFrame(sync));
      sync();
    }
  });
  all('.application-modal,.success-modal').forEach(dialog => {
    dialog.setAttribute('role','dialog');
    dialog.setAttribute('aria-modal','true');
    const title = one('h3',dialog);
    title.id ||= 'applicationTitle';
    dialog.setAttribute('aria-labelledby',title.id);
    let previous;
    new MutationObserver(() => {
      if (dialog.style.display === 'flex') {
        previous = document.activeElement;
        dialog.firstElementChild.scrollTop = 0;
        one('button',dialog).focus({preventScroll:true});
      } else if (previous) {
        previous.focus({preventScroll:true});
        previous = null;
        const form = one('form',dialog);
        if (form) { form.reset(); one('.form-error',form).textContent = ''; }
      }
    }).observe(dialog,{attributes:true,attributeFilter:['style']});
    dialog.addEventListener('keydown',e => {
      if (e.key === 'Escape') one('button',dialog).click();
      if (e.key !== 'Tab') return;
      const list = all('button,input,textarea,select',dialog).filter(el => el.offsetWidth && !el.disabled && el.tabIndex >= 0);
      if (document.activeElement === (e.shiftKey ? list[0] : list.at(-1))) {
        e.preventDefault();
        (e.shiftKey ? list.at(-1) : list[0]).focus();
      }
    });
  });
  const thanks = one('#reviewSuccess');
  if (thanks) {
    thanks.tabIndex = -1;
    new MutationObserver(() => thanks.focus({preventScroll:true})).observe(thanks,{attributes:true,attributeFilter:['style']});
  }
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('enter');
      observer.unobserve(entry.target);
    }
  }));
  all('.hero-text,.service-list > div,.service-text,.about-text,.contact-person-card,.footer-grid').forEach(el => observer.observe(el));
})();
