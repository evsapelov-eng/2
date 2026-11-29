/* ПЯТЕRО: меню, анимация заголовка, видео, галерея, заявка. */
(function () {
  var hd = document.getElementById('top'), b = document.getElementById('burger');

  /* Шапка уменьшается при прокрутке */
  if (hd) {
    var onScroll = function () { hd.classList.toggle('sm', window.scrollY > 40); };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  }

  /* Мобильное меню */
  if (hd && b) {
    var setMenu = function (o) {
      hd.classList.toggle('open', o);
      document.body.classList.toggle('lock', o);
      b.setAttribute('aria-expanded', o);
      b.setAttribute('aria-label', o ? 'Закрыть меню' : 'Меню');
    };
    b.addEventListener('click', function () { setMenu(!hd.classList.contains('open')); });
    document.getElementById('nav').addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* Заголовок на главной собирается из букв, затем по нему пробегает лазер */
  var h1 = document.getElementById('h1');
  if (h1) {
    var k = 0, seed = 7, rnd = function () { return (seed = seed * 16807 % 2147483647) / 2147483647; };
    h1.querySelectorAll('.ln>span').forEach(function (line, li) {
      var dir = li ? 1 : -1;
      line.innerHTML = line.textContent.split(' ').map(function (w) {
        return '<span class="w">' + Array.from(w).map(function (c) {
          var x = dir * (60 + rnd() * 140), y = (rnd() - .5) * 90, r = (rnd() - .5) * 50;
          var s = '<span class="ch" aria-hidden="true" data-c="' + c.replace(/"/g, '&quot;') + '" style="--x:' + x.toFixed(0) + 'px;--y:' + y.toFixed(0) + 'px;--r:' + r.toFixed(0) + 'deg;--d:' + (k * 20) + 'ms;--z:' + (2540 + k * 55) + 'ms">' + c + '</span>';
          k++; return s;
        }).join('') + '</span>';
      }).join(' ');
    });
  }

  /* Видео: плеер загружается только по нажатию */
  document.addEventListener('click', function (e) {
    var v = e.target.closest('.vbig[data-embed]');
    if (!v) return;
    var f = document.createElement('iframe');
    f.src = v.getAttribute('data-embed');
    f.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    f.allowFullscreen = true;
    f.title = v.getAttribute('aria-label') || 'Видео';
    v.replaceWith(f);
  });

  /* Галерея с просмотром на весь экран */
  var g = document.getElementById('gallery'), lb = document.getElementById('lb');
  if (g && lb) {
    var links = Array.from(g.querySelectorAll('a')), cur = 0, img = lb.querySelector('img');
    var show = function (i) { cur = (i + links.length) % links.length; img.src = links[cur].href; img.alt = links[cur].querySelector('img').alt; };
    var open = function (i) { show(i); lb.hidden = false; document.body.classList.add('lock'); };
    var close = function () { lb.hidden = true; document.body.classList.remove('lock'); img.removeAttribute('src'); };
    g.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; e.preventDefault(); open(+a.dataset.i); });
    lb.querySelector('.lb-x').addEventListener('click', close);
    lb.querySelector('.lb-prev').addEventListener('click', function () { show(cur - 1); });
    lb.querySelector('.lb-next').addEventListener('click', function () { show(cur + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'ArrowRight') show(cur + 1);
    });
    var sx = 0;
    lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); });
  }

  /* Заявка */
  document.querySelectorAll('.order-form').forEach(function (form) {
    var t = form.querySelector('[name=t]'); if (t) t.value = Math.floor(Date.now() / 1000);
    var ok = form.querySelector('.ok'), btn = form.querySelector('button[type=submit]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.name.value.trim(), phone = form.phone.value.replace(/\D/g, '');
      if (!name || phone.length < 6) { ok.textContent = 'Укажите имя и телефон.'; ok.classList.add('err'); return; }
      var data = new FormData(form); data.append('action', 'pyh_order');
      btn.disabled = true; ok.classList.remove('err'); ok.textContent = 'Отправляем…';
      fetch(PYH.ajax, { method: 'POST', body: data, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j && j.success) { form.reset(); if (t) t.value = Math.floor(Date.now() / 1000); ok.textContent = 'Спасибо! Заявка отправлена, мы скоро перезвоним.'; }
          else { ok.classList.add('err'); ok.textContent = (j && j.data && j.data.message) || 'Не получилось отправить. Позвоните нам.'; }
        })
        .catch(function () { ok.classList.add('err'); ok.textContent = 'Нет связи. Попробуйте ещё раз или позвоните нам.'; })
        .then(function () { btn.disabled = false; });
    });
  });
})();
