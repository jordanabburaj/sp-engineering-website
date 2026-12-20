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
      toggle.setAttribute('aria-label',open ? 'Close menu' : 'Open menu');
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

  // Collapse the service lists only on phones. Keep each phone choice on resize.
  const scopes = all('.service-scope');
  if (scopes.length) {
    const phone = matchMedia('(max-width:599px)');
    scopes.forEach(scope => {
      const heading = one('h4',scope);
      const button = one('button',scope);
      const list = one('ul',scope);
      function updateScope() {
        heading.hidden = phone.matches;
        button.hidden = !phone.matches;
        list.hidden = phone.matches && button.getAttribute('aria-expanded') !== 'true';
      }
      button.addEventListener('click', () => {
        button.setAttribute('aria-expanded', String(list.hidden));
        updateScope();
      });
      phone.addEventListener('change',updateScope);
      updateScope();
    });
  }

  const footer = one('.site-end');
  if (footer) {
    const toggles = all('.end-actions button',footer);
    // Use short email labels on phones. Keep the original addresses and links.
    const labels = {md:'Director', bd:'Business', design:'Design'};
    const emails = all('#foot-contact a[href^="mailto:"]',footer);
    if (emails.length) {
      const mobile = matchMedia('(max-width:599px)');
      const items = emails.map(link => {
        const address = link.textContent.trim();
        return {link,address,label:labels[address.split('@')[0]]};
      });
      function updateEmailLabels() {
        items.forEach(({link,address,label}) => {
          if (!label) return;
          link.textContent = mobile.matches ? label : address;
          if (mobile.matches) {
            link.title = address;
            link.setAttribute('aria-label', 'Email '+label+', '+address);
          } else {
            link.removeAttribute('title');
            link.removeAttribute('aria-label');
          }
        });
      }
      mobile.addEventListener('change',updateEmailLabels);
      updateEmailLabels();
    }
    function showPanel(selected) {
      toggles.forEach(button => {
        const open = button === selected;
        button.setAttribute('aria-expanded',String(open));
        one('#'+button.getAttribute('aria-controls'),footer).hidden = !open;
      });
    }
    toggles.forEach(button => button.addEventListener('click', event => {
      const opening = button.getAttribute('aria-expanded') !== 'true';
      showPanel(opening ? button : null);
      if (opening && event?.isTrusted && matchMedia('(max-width:599px)').matches) {
        const rect = footer.getBoundingClientRect();
        if (rect.bottom > window.innerHeight && rect.height <= window.innerHeight) {
          footer.scrollIntoView({block:'end',behavior:reduced.matches?'instant':'smooth'});
        }
      }
    }));
    footer.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      const current = toggles.find(button => button.getAttribute('aria-expanded') === 'true');
      if (current) { showPanel(null); current.focus(); }
    });
  }

  // Only the public, approved feed can make either testimonial section visible.
  const feed = one('#latestReviewsContainer') || one('#reviewsContainer');
  if (feed) {
    const home = feed.id === 'latestReviewsContainer';
    const section = feed.closest('section');
    const intro = one('.review-intro');
    let running = false, queued = false, last = '';
    function part(tag, className, value) {
      const element = document.createElement(tag);
      element.className = className;
      if (value !== undefined) element.textContent = value;
      return element;
    }
    function reviewCard(review) {
      const prefix = home ? 'latest-review-' : 'review-';
      const card = part('article',prefix+'card');
      const rating = Number(review.rating);
      const stars = part('div',prefix+'stars','★'.repeat(rating)+'☆'.repeat(5-rating));
      stars.setAttribute('aria-label',rating+' out of 5 stars');
      const date = part('span',prefix+'date',new Date(review.createdAt).toLocaleDateString(
        'en-IN',{month:home?'short':'long',year:'numeric'}));
      const text = part('p',prefix+'text',review.feedback);
      if (home) {
        card.append(stars,text,part('p',prefix+'author','— '+review.name),date);
      } else {
        const top = part('div','review-top');
        const author = part('div','review-author');
        top.append(stars,date);
        author.append(part('strong','',review.name),part('span','','Client'));
        card.append(top,text,author);
      }
      return card;
    }
    async function refreshReviews() {
      if (document.hidden) return;
      if (running) { queued = true; return; }
      running = true;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(),15000);
      try {
        const response = await fetch('/api/reviews',{cache:'no-store',signal:controller.signal});
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.reviews)) throw Error('Reviews unavailable');
        const approved = result.reviews.filter(r => r && (!r.status || r.status === 'approved') &&
          typeof r.feedback === 'string' && r.feedback.trim() && Number.isInteger(+r.rating) &&
          +r.rating >= 1 && +r.rating <= 5).sort((a,b) => new Date(b.createdAt)-new Date(a.createdAt));
        const visible = home ? approved.slice(0,5) : approved;
        const key = JSON.stringify(visible);
        if (key !== last) {
          feed.replaceChildren(...visible.map(reviewCard));
          section.hidden = !visible.length;
          if (intro) intro.textContent = visible.length ?
            'Read about our clients’ projects or share your own experience.' :
            'Share your experience working with SP Engineering.';
          last = key;
        }
        feed.dataset.state = 'ready';
      } catch (error) {
        // A temporary failure should not flash an empty panel or erase a previously loaded list.
        feed.dataset.state = 'unavailable';
      } finally {
        clearTimeout(timer);
        running = false;
        if (queued) { queued = false; refreshReviews(); }
      }
    }
    refreshReviews();
    document.addEventListener('visibilitychange', refreshReviews);
    window.addEventListener('pageshow', event => { if (event.persisted) refreshReviews(); });
    setInterval(refreshReviews,60000);
  }

  // Preserve the review draft when the sheet closes. Only submit from the form itself.
  const sheet = one('#write-review');
  const openReview = one('#openReview');
  if (sheet && openReview) {
    const closeReview = one('#closeReview');
    function showReview() {
      if (sheet.open) return;
      sheet.showModal();
      sheet.scrollTop = 0;
      closeReview.focus({preventScroll:true});
    }
    openReview.addEventListener('click',showReview);
    closeReview.addEventListener('click',() => sheet.close());
    sheet.addEventListener('click',e => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
    });
    sheet.addEventListener('close',() => {
      openReview.focus({preventScroll:true});
      if (location.hash === '#write-review') history.replaceState(history.state,'',location.pathname+location.search);
    });
    function checkLink() {
      if (location.hash === '#write-review') showReview();
    }
    window.addEventListener('hashchange',checkLink);
    checkLink();
  }

  const jobFilter = one('.job-filter');
  if (jobFilter) {
    const options = all('button',jobFilter);
    const roles = all('.job-list li');
    const application = one('#applicationForm');
    const benefits = one('.job-benefits');
    const heading = one('h2',benefits);
    const toggle = one('button',benefits);
    const list = one('ul',benefits);
    const tips = all('[data-tip]');
    const narrow = matchMedia('(max-width: 599px)');
    let current;
    const expanded = {engineering:false, digital:true, internship:true};
    function layoutBenefits() {
      heading.hidden = narrow.matches;
      toggle.hidden = !narrow.matches;
      toggle.setAttribute('aria-expanded', String(!narrow.matches || expanded[current]));
      list.hidden = narrow.matches && !expanded[current];
      tips.forEach(tip => { tip.hidden = !narrow.matches || tip.dataset.tip !== current; });
    }
    toggle.addEventListener('click', () => {
      expanded[current] = !expanded[current];
      layoutBenefits();
    });
    narrow.addEventListener('change',layoutBenefits);
    function selectField(field) {
      current = field;
      layoutBenefits();
      options.forEach(btn => btn.setAttribute('aria-pressed',String(btn.dataset.field === field)));
      roles.forEach(role => { role.hidden = role.dataset.category !== field; });
    }
    options.forEach(btn => btn.addEventListener('click',() => selectField(btn.dataset.field)));
    roles.forEach(role => {
      const card = one('.job-card',role);
      card.addEventListener('click',() => {
        application.elements.namedItem('type').value = role.dataset.category === 'internship' ? 'Internship' : 'Job';
        application.elements.namedItem('position').value = card.dataset.position;
        card.focus({preventScroll:true});
        window.openApplicationForm();
      });
    });
    selectField('engineering');
    jobFilter.hidden = false;
  }

  // The same form and values survive step changes, rotation and tablet split view.
  const inquiry = one('#contactForm');
  if (inquiry && one('.contact-switch')) {
    const small = matchMedia('(max-width:599px)');
    const page = one('.contact-page');
    const choices = one('.contact-switch');
    const buttons = all('button', choices);
    const info = one('#office-panel');
    const box = one('#inquiry-panel');
    const stage = one('.stage',box);
    const title = one('h3',stage);
    const next = one('#continue-inquiry');
    const back = one('#edit-inquiry');
    const send = one('[type="submit"]',inquiry);
    const groups = all('.form-group',inquiry);
    const fields = groups.map(group => one('input,select,textarea',group));
    const initial = new Set(['name','email','phone']);
    let office = false, second = false;
    function renderInquiry() {
      const mobile = small.matches;
      page.classList.toggle('compact',mobile);
      choices.hidden = stage.hidden = !mobile;
      info.hidden = mobile && !office;
      box.hidden = mobile && office;
      buttons[0].setAttribute('aria-pressed',String(!office));
      buttons[1].setAttribute('aria-pressed',String(office));
      title.textContent = second ? 'Project details' : 'Your details';
      one('span',stage).textContent = second ? '2 of 2' : '1 of 2';
      stage.classList.toggle('second',second);
      groups.forEach((group,i) => { group.hidden = mobile && initial.has(fields[i].name) === second; });
      next.hidden = !mobile || second;
      back.hidden = !mobile || !second;
      send.hidden = mobile && !second;
      // Step one handles Enter before the browser validates the hidden project fields.
      inquiry.noValidate = mobile && !second;
    }
    function advance() {
      for (const field of fields) {
        if (initial.has(field.name) && !field.reportValidity()) return;
      }
      second = true;
      renderInquiry();
      title.focus({preventScroll:true});
      box.scrollIntoView({block:'nearest'});
    }
    buttons.forEach((button,i) => button.addEventListener('click', () => {
      if (send.disabled) return;
      office = i === 1;
      renderInquiry();
    }));
    next.addEventListener('click',advance);
    back.addEventListener('click', () => {
      if (send.disabled) return;
      second = false;
      renderInquiry();
      title.focus({preventScroll:true});
      box.scrollIntoView({block:'nearest'});
    });
    inquiry.addEventListener('submit', e => {
      if (!small.matches || second) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      advance();
    },true);
    inquiry.addEventListener('invalid',e => {
      if (small.matches && initial.has(e.target.name) && second) {
        second = false;
        office = false;
        renderInquiry();
      }
    },true);
    inquiry.addEventListener('reset', () => {
      second = false;
      office = false;
      renderInquiry();
    });
    small.addEventListener('change', () => {
      if (small.matches && box.contains(document.activeElement)) {
        office = false;
        if (fields.includes(document.activeElement)) second = !initial.has(document.activeElement.name);
      }
      renderInquiry();
    });
    renderInquiry();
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
        const returnTo = previous.offsetWidth ? previous : one('#continue-inquiry');
        if (returnTo) returnTo.focus({preventScroll:true});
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
  all('.hero-text,.service-list > div,.service-text,.about-text,.contact-person-card').forEach(el => observer.observe(el));
})();
