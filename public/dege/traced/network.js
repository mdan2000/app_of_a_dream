(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const article = $('article'),
    footer = $('footer'),
    dialog = $('dialog');
  const space = $('#space'),
    canvas = $('canvas'),
    ctx = canvas.getContext('2d');
  const faces = $('#faces'),
    tip = $('#tip'),
    table = $('#table');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (id = 'arrow') => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const escape = (value) =>
    String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const directory = window.tracedDirectory;
  const clocks = new Map(
    Object.entries(directory.zones).map(([city, timeZone]) => [
      city,
      new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }),
    ]),
  );
  const localTime = (city) => `<time data-city="${city}">${clocks.get(city).format()}</time>`;
  setInterval(() => {
    for (const clock of document.querySelectorAll('time[data-city]')) {
      const value = clocks.get(clock.dataset.city).format();
      if (clock.textContent !== value) clock.textContent = value;
    }
  }, 10000);
  const founders = [
    [
      'Alex',
      'Vancouver',
      'Seed investor',
      'B2B founder',
      'Seed advice from a founder and an investor.',
      'A founder’s perspective on building a B2B business.',
      'James can review a first pitch. Laura has raised a seed round herself.',
      'James, what do you look for in a first pitch from a B2B founder?',
    ],
    [
      'James',
      'Singapore',
      'Fintech founder',
      'Seed investor',
      'How AI companies sell to large enterprises.',
      'What investors look for in a first pitch.',
      'Finn knows how to land enterprise customers. James can help Alex see his pitch through an investor’s eyes.',
      'Finn, what do enterprise buyers ask before they sign?',
    ],
    [
      'Laura',
      'Toronto',
      'Backend engineer',
      'SaaS founder',
      'Ways to automate outbound sales.',
      'How she raised her seed round.',
      'Laura wants to automate outbound sales. Finn can walk her through a real enterprise deal.',
      'Finn, which part of your sales process would you automate first?',
    ],
    [
      'Finn',
      'London',
      'AI engineer',
      'B2B founder',
      'A second opinion on raising capital versus growing through sales.',
      'Landing enterprise customers.',
      'Finn is weighing a first raise against growing through sales. Laura has already faced that decision.',
      'Laura, what made you decide to raise a seed round?',
    ],
    [
      'Mei',
      'Seoul',
      'User researcher',
      'Product designer',
      'A chance to work on Nora’s legaltech prototype.',
      'Testing early prototypes.',
      'Mei wants to help Nora test her prototype with real users.',
      'Nora, where could a product designer help most?',
    ],
    [
      'Nora',
      'Chicago',
      'AI engineer',
      'Legaltech founder',
      'Feedback on her AI contract prototype.',
      'Early fundraising paperwork.',
      'Nora needs feedback on her AI contract prototype. Mei knows how to test early products.',
      'Mei, would you test my contract prototype with me?',
    ],
  ].map(([name, city, contact, role, lookingFor, offers, reason, question]) => ({
    name,
    role,
    lookingFor,
    offers,
    reason,
    question,
    city,
    contact,
    photo: 'people/' + name.toLowerCase() + '.jpg',
  }));
  const people = [...founders, ...directory.people];
  const edges = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 5],
    [1, 3],
    [2, 3],
    [3, 5],
    [4, 5],
    ...founders.map(({ city, contact }, i) => {
      const index = directory.people.findIndex((p) => p.city === city && p.role === contact);
      if (index < 0) throw new Error(`Missing sample contact: ${contact} in ${city}`);
      return [i, founders.length + index];
    }),
    ...directory.edges.map(([a, b]) => [a + 6, b + 6]),
  ];
  const connections = people.map(() => []);
  for (const [a, b] of edges) {
    connections[a].push(b);
    connections[b].push(a);
  }
  const stages = [
    [
      'Invitation',
      'Six guests at a startup conference plan to meet over coffee. Their agents compare what each guest needs with what the others can offer.',
    ],
    [
      'Nora leaves',
      'A deadline now clashes with the roundtable. Nora withdraws. The other agents review the five-person invitation.',
    ],
    [
      'Mei leaves',
      'Mei came to work with Nora. With Nora gone, Mei declines too. The remaining agents check the new group.',
    ],
    [
      'Confirmed',
      'Four guests confirm. The host agrees to the smaller group and everyone receives the updated invitation.',
    ],
  ];
  const avatar = (p) =>
    p.photo
      ? `<img class="avatar" src="${p.photo}" alt="">`
      : `<span class="avatar">${escape(
          p.name
            .split(' ')
            .map((s) => s[0])
            .join('')
            .slice(0, 2),
        )}</span>`;
  const current = (yes) => (yes ? 'aria-current="true"' : '');
  const row = (i) => `<button class="result" data-person="${i}">${avatar(people[i])}<span>
  <b>${escape(people[i].name)}</b><small>${escape(people[i].role)} · ${escape(people[i].city)} · ${localTime(people[i].city)}</small></span>${icon()}</button>`;
  const link = (i) =>
    `<button class="person" data-person="${i}">${avatar(people[i])}${escape(people[i].name)}</button>`;
  const reveal = (el) => {
    if (!reduced.matches)
      el.animate(
        [
          { opacity: 0.3, transform: 'translateY(12px)', filter: 'blur(6px)' },
          { opacity: 1, transform: 'none', filter: 'blur(0px)' },
        ],
        { duration: 540, easing: 'cubic-bezier(.16,1,.3,1)' },
      );
  };
  let meeting = location.hash === '#meeting',
    selected = -1,
    stage = 0;
  let yaw = 0,
    pitch = 0,
    speed = 0,
    target = null,
    hover = -1;
  let width, height, radius, frame, lastTime, drag, transition;
  const tau = Math.PI * 2;
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const seats = () => [6, 5, 4, 4][stage];
  const rotate = (x, y) => {
    yaw += x;
    pitch += y;
    target = null;
  };
  const anchors = [
    [-0.16, -0.72],
    [0.57, -0.46],
    [0.74, 0.23],
    [0.1, 0.71],
    [-0.71, 0.41],
    [-0.56, -0.63],
  ];
  // A Fibonacci sphere keeps all 200 directory entries independently selectable.
  const points = people.map((p, i) => {
    // Interleave project groups so neighboring seats don't all share one latitude.
    const count = directory.people.length;
    const slot = ((i - founders.length) * 73) % count;
    const [x, y] = anchors[i] || [0, ((slot + 0.5) * 2) / count - 1];
    const lat = Math.asin(y),
      lon = p.photo ? Math.asin(x / Math.cos(lat)) : slot * 2.39996323;
    return { i, lat, lon, x: 0, y: 0, z: 0 };
  });
  const portraits = founders.map((p, i) => {
    const el = document.createElement('button');
    el.className = 'face';
    el.dataset.guest = i;
    el.innerHTML = `<img src="${p.photo}" alt="" draggable="false"><b>${p.name}</b>`;
    faces.append(el);
    return el;
  });
  function focus(i) {
    const p = points[i];
    target = { yaw: yaw + wrap(-p.lon - yaw), pitch: pitch + wrap(p.lat - pitch) };
    speed = 0;
  }
  function show(i = -1, atTable = false, step = stage) {
    const changed = meeting !== atTable;
    if (changed && radius && !reduced.matches) {
      transition = { start: performance.now(), from: points.slice(0, 6).map(({ x, y }) => [x, y]) };
    }
    meeting = atTable;
    selected = i;
    stage = step;
    hover = -1;
    speed = 0;
    if (dialog.open) dialog.close();
    if (meeting) {
      target = null;
      drag = null;
      blockClick = false;
      space.classList.remove('dragging');
    } else if (i >= 0) focus(i);
    else target = { yaw: yaw + wrap(-yaw), pitch: pitch + wrap(-pitch) };
    if (!meeting && location.hash === '#meeting')
      history.replaceState(null, '', location.href.split('#')[0]);
    document.body.className = meeting ? 'meeting' : i >= 0 ? 'profile' : 'overview';
    $('#network').setAttribute('aria-current', meeting ? 'false' : 'page');
    $('#meetings').setAttribute('aria-current', meeting ? 'page' : 'false');
    canvas.tabIndex = meeting ? -1 : 0;
    canvas.style.pointerEvents = meeting ? 'none' : 'auto';
    table.hidden = !meeting;
    const p = people[i];
    if (meeting) {
      const away = i >= seats();
      const reason = away
        ? i === 5
          ? 'Nora can’t come. Her deadline now clashes with the roundtable.'
          : 'Mei declines because Nora is no longer coming.'
        : i === 4 && stage === 1
          ? 'Mei joined to work with Nora. Her reason to attend has just disappeared.'
          : p?.reason;
      article.innerHTML = `<h1>Founders’ Table</h1><div class="meta">Sample meeting · Conference coffee break</div>
        <p>${stages[stage][1]}</p>
        ${
          p
            ? `<div class="byline">${avatar(p)}<span><b>${p.name}</b><br>${p.role} · ${p.city}</span></div>
        <p>${reason}</p>
        ${!away && !(i === 4 && stage === 1) ? `<p class="question">“${p.question}”</p>` : ''}`
            : '<p class="question">Select a guest to see why they joined.</p>'
        }
        <div class="actions"><button class="action" data-stage="${(stage + 1) % 4}">${['Next change', 'Next change', 'See confirmation', 'Replay meeting'][stage]}${icon()}</button>
        ${p ? `<button class="text" data-person="${i}">View profile ${icon()}</button>` : ''}</div>`;
      table.innerHTML = `<strong>${['Six', 'Five', 'Four', 'Four'][stage]}</strong>${stage === 3 ? 'confirmed' : 'invited'}`;
      footer.innerHTML = `<div class="timeline">${stages.map(([title], n) => `<button data-stage="${n}" ${current(stage === n)}>${title}</button>`).join('')}</div>
        <div class="caption"><span>Choose a guest to see their perspective</span><span>Replay · Simulated roundtable</span></div>`;
    } else {
      if (p) {
        const neighbors = connections[i];
        article.innerHTML = `<button class="text back" data-person="-1">${icon()} All people</button>
          <h1>${escape(p.name)}</h1><div class="meta">${escape(p.role)} · ${escape(p.city)} · ${localTime(p.city)}</div>
          <p><b>Looking for</b><br>${escape(p.lookingFor)}</p>
          <p><b>Can offer</b><br>${escape(p.offers)}</p>
          <b>${neighbors.length} connections</b>
          <div class="links">${neighbors.slice(0, 3).map(link).join('')}${neighbors.length > 3 ? `<button class="person" id="more">+${neighbors.length - 3} more</button>` : ''}</div>
          <div class="actions">${p.photo ? `<button class="action" id="dinner">Founders’ Table ${icon()}</button>` : ''}
          <button class="text" id="chat">Onboarding ${icon()}</button></div>`;
      } else {
        article.innerHTML = `<h1>Who should <br>meet whom?</h1>
          <p class="lead">Explore how people in a community can help each other. Select a person to see their connections, what they’re looking for and what they can offer.</p>
          <div class="actions"><button class="action" id="search">${icon('glass')} Search people</button>
          <button class="text" id="dinner">Founders’ Table ${icon()}</button></div>`;
      }
      footer.innerHTML = `<div class="timeline"><div class="count">${people.length} people</div>
        <div class="rotation"><button aria-label="Rotate left" data-turn="-1">${icon()}</button>${icon('rotate')}<span>Drag to rotate</span><button aria-label="Rotate right" data-turn="1">${icon()}</button></div>
        <button id="browse">Explore profiles ${icon()}</button></div>
        <div class="caption"><span>Sample network</span><span>${new Set(people.map((person) => person.city)).size} cities</span></div>`;
    }
    for (const [n, face] of portraits.entries()) {
      face.hidden = !meeting && i >= 6;
      face.classList.toggle('away', meeting && n >= seats());
      face.setAttribute('aria-pressed', n === i);
      face.setAttribute(
        'aria-label',
        founders[n].name + (meeting && n >= seats() ? ', withdrew' : ''),
      );
    }
    reveal(article);
    if (changed) reveal(table);
    if (matchMedia('(max-width:860px)').matches)
      scrollTo({ top: 0, behavior: reduced.matches ? 'instant' : 'smooth' });
    schedule();
  }
  function openPanel(title, body) {
    $('dialog section').innerHTML = `<h2 id="dialogTitle">${title}</h2>${body}`;
    dialog.showModal();
    dialog.scrollTop = 0;
    reveal(dialog);
  }
  function search() {
    openPanel(
      'Find a person',
      `<label class="query">${icon('glass')}<input type="search" aria-label="Name, city or interest" placeholder="Name, city or interest" autocomplete="off"></label><div id="results"></div>`,
    );
    const input = $('input'),
      results = $('#results');
    const normalize = (s) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const entries = people
      .map((p, i) => ({
        i,
        text: normalize([p.name, p.role, p.city, p.lookingFor, p.offers].join(' ')),
      }))
      .sort((a, b) => people[a.i].name.localeCompare(people[b.i].name, 'en'));
    input.oninput = () => {
      const keys = normalize(input.value.trim()).split(/\s+/);
      results.innerHTML =
        entries
          .map(({ text, i }) => (keys.every((k) => text.includes(k)) ? row(i) : ''))
          .join('') || '<p>No matches. Try a name or city.</p>';
      results.scrollTop = 0;
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        results.querySelector('button')?.click();
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        results.querySelector('button')?.focus();
      }
    };
    input.oninput();
    input.focus();
  }
  function onboarding() {
    const p = people[selected];
    const agent = escape(p.name) + '’s agent';
    openPanel(
      'Onboarding',
      `<p>Illustrative conversation · ${escape(p.name)}</p><div class="dialogue">
      <p><b>DEGE</b>Who are you introducing?</p>
      <p><b>${agent}</b>${escape(p.name)} · ${escape(p.role)} · ${escape(p.city)}</p>
      <p><b>DEGE</b>What would make a meeting worthwhile?</p>
      <p><b>${agent}</b>${escape(p.lookingFor)}</p>
      <p><b>DEGE</b>What could they offer someone else?</p>
      <p><b>${agent}</b>${escape(p.offers)}</p>
      </div><p>Onboarding complete</p>${p.photo ? '<button class="action" id="invitation">View invitation ' + icon() + '</button>' : ''}`,
    );
  }
  document.addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    const { person, guest, stage: step, turn } = button.dataset;
    if (person !== undefined) return show(+person);
    if (guest !== undefined) return show(+guest, meeting);
    if (step !== undefined) return show(selected, true, +step);
    if (turn) {
      target = { yaw: yaw + turn * 0.75, pitch };
      speed = 0;
      schedule();
      return;
    }
    switch (button.id) {
      case 'network':
        show();
        break;
      case 'meetings':
      case 'invitation':
      case 'dinner':
        show(selected >= 0 && selected < 6 ? selected : -1, true);
        break;
      case 'browse':
        search();
        break;
      case 'find':
      case 'search':
        search();
        break;
      case 'more':
        openPanel(
          'Connections',
          '<div id="results">' + connections[selected].map(row).join('') + '</div>',
        );
        break;
      case 'chat':
        onboarding();
        break;
      default:
        if (button.matches('.close')) dialog.close();
    }
  });
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  addEventListener('keydown', (e) => {
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') {
      e.preventDefault();
      search();
    }
    if (e.key === 'Escape') show();
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const dir = ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1;
      if (meeting) show(selected, true, clamp(stage + dir, 0, 3));
      else {
        const horizontal = ['ArrowLeft', 'ArrowRight'].includes(e.key);
        target = {
          yaw: yaw + (horizontal ? dir * 0.5 : 0),
          pitch: pitch + (horizontal ? 0 : dir * 0.5),
        };
        speed = 0;
        schedule();
      }
    }
  });
  addEventListener('hashchange', () => {
    if (location.hash === '#meeting') show(-1, true, 0);
  });
  function schedule() {
    if (radius && !frame) frame = requestAnimationFrame(draw);
  }
  function disk(x, y, r, fill, stroke) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function draw(time) {
    frame = null;
    const dt = Math.min(48, time - lastTime || 16);
    lastTime = time;
    if (target) {
      const t = reduced.matches ? 1 : 1 - Math.exp(-dt / 145);
      yaw += (target.yaw - yaw) * t;
      pitch += (target.pitch - pitch) * t;
      if (Math.abs(yaw - target.yaw) + Math.abs(pitch - target.pitch) < 0.001) target = null;
      else schedule();
    } else if (!drag && !meeting && Math.abs(speed) > 0.00003) {
      yaw += speed * dt;
      speed *= Math.exp(-dt / 330);
      schedule();
    }
    const cx = width / 2,
      cy = height / 2;
    ctx.clearRect(0, 0, width, height);
    const r = radius;
    const wash = ctx.createRadialGradient(cx - r * 0.24, cy - r * 0.44, 0, cx, cy, r);
    wash.addColorStop(0, '#fbfff6a8');
    wash.addColorStop(0.65, '#d7e9f557');
    wash.addColorStop(1, '#fafdf177');
    ctx.lineWidth = 0.85;
    disk(cx, cy, r, wash, '#fbfdf8c4');
    disk(cx, cy, r * 1.065, null, '#fcfff595');
    if (meeting) {
      disk(cx, cy, r * 0.74, '#f3f5de88', '#fffdf4');
      disk(cx, cy, r * 0.64, null, '#72785a40');
    } else {
      for (const angle of [-0.42, 0.82]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.12, r * 0.45, angle, 0, tau);
        ctx.strokeStyle = '#fefff699';
        ctx.stroke();
      }
    }
    for (const p of points) {
      if (meeting) {
        if (p.i >= 6) break;
        const a = (p.i * tau) / 6 - Math.PI / 2;
        p.x = cx + r * 0.86 * Math.cos(a);
        p.y = cy + r * 0.86 * Math.sin(a);
        p.z = 1;
      } else {
        const a = p.lon + yaw,
          c = Math.cos(p.lat),
          z = Math.cos(a) * c;
        p.x = cx + r * Math.sin(a) * c;
        p.y = cy + r * (Math.sin(p.lat) * Math.cos(pitch) - z * Math.sin(pitch));
        p.z = z * Math.cos(pitch) + Math.sin(p.lat) * Math.sin(pitch);
      }
    }
    if (transition) {
      const progress = clamp((time - transition.start) / 780, 0, 1);
      transition.from.forEach(([x, y], i) => {
        const p = points[i];
        p.x += (x - p.x) * (1 - progress) ** 4;
        p.y += (y - p.y) * (1 - progress) ** 4;
      });
      if (progress < 1) schedule();
      else transition = null;
    }
    const active = hover >= 0 ? hover : selected;
    if (!meeting) {
      for (const [a, b] of edges) {
        const p = points[a],
          q = points[b],
          highlight = active === a || active === b;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.lineWidth = highlight ? 1.5 : a < 6 ? 1 : 0.72;
        ctx.strokeStyle = highlight ? '#bc731f' : a < 6 ? '#384d4985' : '#3e5a56';
        ctx.globalAlpha =
          highlight || a < 6 ? 1 : (0.105 + 0.04 * (p.z + q.z)) * (active >= 0 ? 0.48 : 1);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const p of points) {
        if (p.i < 6 && !portraits[p.i].hidden) continue;
        const hot = p.i === active || connections[active]?.includes(p.i);
        ctx.lineWidth = hot ? 2 : 1;
        disk(
          p.x,
          p.y,
          hot ? 6 : 3.3 + 1.65 * p.z,
          hot ? '#e49533' : p.z > 0 ? '#34483f' : '#75877b9c',
          '#ffffefdc',
        );
        if (p.i === active) disk(p.x, p.y, 12, null, '#bc731fa1');
      }
    } else {
      // Keep departed guests in place so their reasons remain inspectable.
      const p = points[selected];
      for (const n of connections[selected] ?? []) {
        if (n >= seats() || selected >= seats()) continue;
        const q = points[n];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.strokeStyle = '#a57533aa';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      disk(cx, cy, r * 0.43, '#f6f7e9', '#d9dec3');
    }
    portraits.forEach((face, i) => {
      const p = points[i],
        hot = i === selected;
      face.classList.toggle('distant', p.z < 0.17 && !hot);
      const size = clamp(r * (meeting ? 0.32 : 0.24 + 0.07 * p.z) * (hot ? 1.22 : 1), 32, 128);
      face.style.cssText = `--size:${size}px;left:${p.x}px;top:${p.y}px;z-index:${hot ? 30 : Math.round(12 + 10 * p.z)};opacity:${p.z < 0 && !hot ? 0.68 : 1}`;
    });
    tip.hidden = meeting || active < 0 || (active < 6 && !portraits[active].hidden);
    if (!tip.hidden) {
      tip.textContent = people[active].name;
      tip.style.left = clamp(points[active].x, 55, width - 55) + 'px';
      tip.style.top = points[active].y + 'px';
    }
  }
  function nearest(e) {
    const bounds = canvas.getBoundingClientRect();
    let index = -1,
      min = e.pointerType === 'touch' ? 20 : 12;
    for (const p of points) {
      if (p.i < 6 && !portraits[p.i].hidden) continue;
      const d = Math.hypot(p.x - e.clientX + bounds.left, p.y - e.clientY + bounds.top);
      if (d < min) {
        index = p.i;
        min = d;
      }
    }
    return index;
  }
  space.onpointerdown = (e) => {
    if (meeting || e.button !== 0 || drag) return;
    target = null;
    speed = 0;
    hover = -1;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, moved: false };
    e.target.setPointerCapture(e.pointerId);
  };
  space.onpointermove = (e) => {
    if (meeting) return;
    if (!drag) {
      const i =
        e.target === canvas ? nearest(e) : Number(e.target.closest('button')?.dataset.guest ?? -1);
      canvas.style.cursor = i < 0 ? 'grab' : 'pointer';
      if (i !== hover) {
        hover = i;
        schedule();
      }
      return;
    }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    const delta = dx / radius;
    rotate(delta, -dy / radius);
    speed = clamp(delta / Math.max(12, e.timeStamp - drag.time), -0.008, 0.008);
    Object.assign(drag, { x: e.clientX, y: e.clientY, time: e.timeStamp, moved: true });
    canvas.style.cursor = 'grabbing';
    space.classList.add('dragging');
    schedule();
  };
  space.onpointerleave = () => {
    hover = -1;
    schedule();
  };
  let blockClick = false;
  space.addEventListener(
    'click',
    (e) => {
      if (blockClick && e.detail) {
        e.stopPropagation();
        blockClick = false;
        return;
      }
      if (e.target === canvas) {
        const i = nearest(e);
        if (i >= 0) show(i);
      }
    },
    true,
  );
  space.onpointerup = space.onpointercancel = (e) => {
    if (drag?.id !== e.pointerId) return;
    blockClick = drag.moved;
    if (reduced.matches || e.timeStamp - drag.time > 85) speed = 0;
    drag = null;
    space.classList.remove('dragging');
    canvas.style.cursor = 'grab';
    schedule();
  };
  new ResizeObserver(() => {
    width = space.clientWidth;
    height = space.clientHeight;
    radius = Math.min(width * 0.425, (height - 38) * 0.44);
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    schedule();
  }).observe(space);
  show(selected, meeting);
})();
