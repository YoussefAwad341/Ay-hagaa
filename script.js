// إعدادات افتراضية ومهام العدّاد
(() => {
  'use strict';

  // عناصر DOM
  const eventsListEl = document.getElementById('events-list');
  const form = document.getElementById('add-event-form');
  const resetBtn = document.getElementById('reset-defaults');

  // مفتاح التخزين المحلي
  const STORAGE_KEY = 'countdown_events_v1';

  // الأحداث التي أرسلتِها — لا توجد أي عبارات تحفيزية هنا
  const defaultEvents = [
    { id: genId(), title: 'بداية شهر رمضان', type: 'gregorian', date: '2026-02-19' },
    { id: genId(), title: 'عيد الفطر المبارك', type: 'gregorian', date: '2026-03-20' },
    { id: genId(), title: 'امتحانات الثانوية', type: 'gregorian', date: '2026-06-20' }
  ];

  let events = loadEvents();

  // تحديث كل ثانية
  setInterval(renderAll, 1000);
  renderAll();

  // --- الاستماع للنموذج ---
  form.addEventListener('submit', e => {
    e.preventDefault();
    const title = form.title.value.trim();
    const date = form.date.value.trim();
    const type = form.type.value;

    if (!title) return alert('من فضلك أدخلي اسم الحدث');

    if (type === 'gregorian') {
      if (!date) return alert('من فضلك أدخلي تاريخًا ميلاديًا بصيغة YYYY-MM-DD');
      const parsed = parseISODate(date);
      if (!parsed) return alert('التاريخ غير صالح. استخدمي الصيغة YYYY-MM-DD');
      events.push({ id: genId(), title, type:'gregorian', date: date });
    } else {
      events.push({ id: genId(), title, type:'hijri', hijriMonth: null, hijriDay: null });
    }

    saveEvents();
    form.reset();
    renderAll();
  });

  resetBtn.addEventListener('click', () => {
    if (!confirm('ستتم إعادة الإعدادات إلى الافتراضية. المتابعة؟')) return;
    events = defaultEvents.map(e => ({ ...e, id: genId() }));
    saveEvents();
    renderAll();
  });

  // --- دوال مفيدة ---
  function genId(){ return 'id_' + Math.random().toString(36).slice(2,9); }

  function loadEvents(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        // عند أول تشغيل: استعمل الافتراضيات
        localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultEvents));
        return defaultEvents.map(e => ({ ...e }));
      }
      return JSON.parse(raw);
    } catch(err){
      console.error(err);
      return defaultEvents.map(e => ({ ...e }));
    }
  }

  function saveEvents(){
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  }

  function parseISODate(s){
    const m = s.match(/^(\d{4})[-\/](\d{2})[-\/](\d{2})$/);
    if (!m) return null;
    const y = parseInt(m[1],10), mo = parseInt(m[2],10)-1, d = parseInt(m[3],10);
    const dt = new Date(Date.UTC(y,mo,d,0,0,0));
    if (isNaN(dt)) return null;
    return dt;
  }

  function getHijriParts(date){
    const candidates = ['islamic-umalqura', 'islamic', 'islamic-civil'];
    for (const cal of candidates) {
      try {
        const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-' + cal, { day:'numeric', month:'numeric', year:'numeric' });
        const parts = formatter.formatToParts(date);
        const obj = {};
        parts.forEach(p => { if (p.type !== 'literal') obj[p.type] = p.value; });
        if (obj.year && obj.month && obj.day) {
          return { calendar: cal, year: Number(obj.year), month: Number(obj.month), day: Number(obj.day) };
        }
      } catch(e){}
    }
    return null;
  }

  function findNextGregorianForHijri(targetMonth, targetDay){
    const today = new Date();
    for (let i=0;i<380;i++){
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const hij = getHijriParts(dt);
      if (hij && hij.month === targetMonth && (targetDay == null || hij.day === targetDay)) {
        return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0,0,0);
      }
    }
    return null;
  }

  function resolveHijriEvent(evt){
    if (evt.hijriMonth && evt.hijriDay) {
      const found = findNextGregorianForHijri(evt.hijriMonth, evt.hijriDay);
      if (found) return found;
    }
    const title = (evt.title||'').toLowerCase();
    if (title.includes('رمضان')) {
      const found = findNextGregorianForHijri(9, 1);
      if (found) return found;
    }
    if (title.includes('عيد الفطر') || title.includes('فطر')) {
      const found = findNextGregorianForHijri(10, 1);
      if (found) return found;
    }
    if (title.includes('عيد الأضحى') || title.includes('اضحى') || title.includes('الأضحى')) {
      const found = findNextGregorianForHijri(12, 10);
      if (found) return found;
    }
    const guess = findNextGregorianForHijri(9,1) || findNextGregorianForHijri(10,1) || findNextGregorianForHijri(12,10) || null;
    return guess;
  }

  function calcRemaining(toDate){
    const now = new Date();
    const diff = toDate - now;
    if (diff <= 0) return { ended: true, d:0,h:0,m:0,s:0 };

    let sec = Math.floor(diff / 1000);
    const d = Math.floor(sec / 86400); sec -= d * 86400;
    const h = Math.floor(sec / 3600); sec -= h * 3600;
    const m = Math.floor(sec / 60); sec -= m * 60;
    const s = sec;
    return { ended:false, d,h,m,s };
  }

  function toLocalizedNumber(n){
    return n.toLocaleString('ar-EG');
  }

  function removeEvent(id){
    events = events.filter(e => e.id !== id);
    saveEvents();
    renderAll();
  }

  function editEvent(id){
    const ev = events.find(e => e.id===id);
    if (!ev) return;
    const newTitle = prompt('حرّر اسم الحدث:', ev.title);
    if (newTitle === null) return;
    ev.title = newTitle.trim() || ev.title;
    if (ev.type === 'gregorian') {
      const newDate = prompt('حرّر التاريخ الميلادي (YYYY-MM-DD):', ev.date || '');
      if (newDate !== null && newDate.trim()) {
        if (!parseISODate(newDate.trim())) { alert('تاريخ غير صالح. لم يتم التغيير.'); }
        else ev.date = newDate.trim();
      }
    } else {
      const newInfo = prompt('أدخل شهر هجري ورقم يوم إن أردت (مثال: 9-1) أو اترك فارغاً:', '');
      if (newInfo !== null && newInfo.trim()) {
        const m = newInfo.trim().split('-').map(x=>x.trim());
        const mo = parseInt(m[0],10), dy = m[1] ? parseInt(m[1],10) : null;
        if (!isNaN(mo)) { ev.hijriMonth = mo; if (!isNaN(dy)) ev.hijriDay = dy; }
      }
    }
    saveEvents();
    renderAll();
  }

  function createCard(evt){
    const card = document.createElement('article');
    card.className = 'card';

    const title = document.createElement('h3');
    title.textContent = evt.title;

    const meta = document.createElement('div');
    meta.className = 'meta';

    let targetDate = null;
    if (evt.type === 'gregorian' && evt.date) {
      targetDate = parseISODate(evt.date);
      meta.textContent = 'تاريخ (ميلادي): ' + (evt.date || '-');
    } else if (evt.type === 'hijri') {
      const resolved = resolveHijriEvent(evt);
      if (resolved) {
        targetDate = resolved;
        const hijri = getHijriParts(resolved);
        if (hijri) meta.textContent = `تاريخ مقترح (هجري ${hijri.year}/${hijri.month}/${hijri.day}) — الموافق ميلادياً: ${resolved.toLocaleDateString('ar-EG')}`;
        else meta.textContent = `تاريخ مقترح: ${resolved.toLocaleDateString('ar-EG')}`;
      } else {
        meta.textContent = 'تاريخ هجري (لم يتمكن المتصفح من تحديد التاريخ تلقائياً)';
      }
    } else {
      meta.textContent = 'لم يتم تحديد تاريخ بعد';
    }

    const countdown = document.createElement('div');
    countdown.className = 'countdown';

    const segDays = makeSegment('days','0','أيام');
    const segHours = makeSegment('hours','0','ساعات');
    const segMinutes = makeSegment('minutes','0','دقائق');
    const segSeconds = makeSegment('seconds','0','ثواني');

    countdown.appendChild(segDays);
    countdown.appendChild(segHours);
    countdown.appendChild(segMinutes);
    countdown.appendChild(segSeconds);

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'btn';
    editBtn.textContent = 'تعديل';
    editBtn.onclick = () => editEvent(evt.id);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn';
    delBtn.textContent = 'حذف';
    delBtn.onclick = () => {
      if (confirm('هل تريد حذف هذا الحدث؟')) removeEvent(evt.id);
    };

    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    card.appendChild(title);
    card.appendChild(meta);
    card.appendChild(countdown);
    card.appendChild(actions);

    function updateOnce(){
      if (!targetDate && evt.type === 'hijri') {
        targetDate = resolveHijriEvent(evt);
      }
      if (!targetDate) {
        segDays.querySelector('.num').textContent = '-';
        segHours.querySelector('.num').textContent = '-';
        segMinutes.querySelector('.num').textContent = '-';
        segSeconds.querySelector('.num').textContent = '-';
        return;
      }
      const rem = calcRemaining(targetDate);
      if (rem.ended) {
        segDays.querySelector('.num').textContent = '0';
        segHours.querySelector('.num').textContent = '0';
        segMinutes.querySelector('.num').textContent = '0';
        segSeconds.querySelector('.num').textContent = '0';
        meta.textContent = 'الحدث قد وصل أو مضى';
      } else {
        segDays.querySelector('.num').textContent = toLocalizedNumber(rem.d);
        segHours.querySelector('.num').textContent = toLocalizedNumber(rem.h);
        segMinutes.querySelector('.num').textContent = toLocalizedNumber(rem.m);
        segSeconds.querySelector('.num').textContent = toLocalizedNumber(rem.s);
      }
    }

    updateOnce();
    return { el: card, updateOnce };
  }

  function makeSegment(key, value, label){
    const s = document.createElement('div');
    s.className = 'segment';
    s.dataset.key = key;
    const num = document.createElement('div');
    num.className = 'num';
    num.textContent = value;
    const lab = document.createElement('div');
    lab.className = 'label';
    lab.textContent = label;
    s.appendChild(num);
    s.appendChild(lab);
    return s;
  }

  function renderAll(){
    eventsListEl.innerHTML = '';
    const updaterList = [];
    events.forEach(evt => {
      const cardObj = createCard(evt);
      eventsListEl.appendChild(cardObj.el);
      updaterList.push(cardObj.updateOnce);
    });
    updaterList.forEach(fn => fn());
  }

})();