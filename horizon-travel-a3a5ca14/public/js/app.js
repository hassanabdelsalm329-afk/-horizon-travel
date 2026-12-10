/** Customer-facing app: header, footer, router, public pages, auth, account. */
import {
  t, pick, fmtMoney, fmtDate, fmtDateTime, getLang, setLang, amenityLabel, includeLabel,
} from './i18n.js';
import { api, auth } from './api.js';
import { esc, toast, openModal, closeModal, formData, todayPlus, stars, qs, setBusy } from './ui.js';
import { renderAdmin } from './admin.js';

export const state = {
  user: null,
  catalog: { cities: [], amenities: [], today: todayPlus(0) },
  path: '/',
};

const main = () => document.getElementById('main');
const header = () => document.getElementById('site-header');
const footer = () => document.getElementById('site-footer');

/* ------------------------------------------------------------------ chrome */

function navLink(href, label, activePrefixes) {
  const active = activePrefixes.some((p) => (p === '/' ? state.path === '/' : state.path.startsWith(p)));
  return `<a href="${href}" class="${active ? 'active' : ''}">${esc(label)}</a>`;
}

function renderChrome() {
  const u = state.user;
  header().innerHTML = `
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <span class="brand-mark">H</span>
        <span>${esc(t('brand.name'))}<small>${esc(t('brand.tagline'))}</small></span>
      </a>
      <button class="burger" type="button" data-action="toggle-nav" aria-label="menu">☰</button>
      <nav class="nav" id="main-nav">
        ${navLink('/', t('nav.home'), ['/'])}
        ${navLink('/hotels', t('nav.hotels'), ['/hotels'])}
        ${navLink('/tours', t('nav.tours'), ['/tours'])}
        ${u ? navLink('/account', t('nav.account'), ['/account']) : ''}
        ${u && u.role === 'admin' ? navLink('/admin', t('nav.admin'), ['/admin']) : ''}
      </nav>
      <div class="header-actions">
        <div class="lang-toggle">
          <button type="button" data-lang="ar" class="${getLang() === 'ar' ? 'on' : ''}">ع</button>
          <button type="button" data-lang="en" class="${getLang() === 'en' ? 'on' : ''}">EN</button>
        </div>
        ${u
    ? `<button class="btn btn-light btn-sm" type="button" data-action="logout">${esc(t('nav.logout'))}</button>`
    : `<a class="btn btn-light btn-sm" href="/login">${esc(t('nav.login'))}</a>
           <a class="btn btn-primary btn-sm" href="/register">${esc(t('nav.register'))}</a>`}
      </div>
    </div>`;
}

function renderFooter() {
  footer().innerHTML = `
    <div class="wrap footer-grid">
      <div>
        <div class="brand"><span class="brand-mark">H</span><span>${esc(t('brand.name'))}</span></div>
        <p class="small">${esc(t('footer.about'))}</p>
      </div>
      <div>
        <h4>${esc(t('footer.links'))}</h4>
        <div class="small" style="display:grid;gap:6px">
          <a href="/hotels">${esc(t('nav.hotels'))}</a>
          <a href="/tours">${esc(t('nav.tours'))}</a>
          <a href="/account">${esc(t('nav.account'))}</a>
          <a href="/admin">${esc(t('nav.admin'))}</a>
        </div>
      </div>
      <div>
        <h4>${esc(t('footer.contact'))}</h4>
        <div class="small" style="display:grid;gap:6px">
          <span>support@horizon-travel.com</span>
          <span>+20 100 000 0000</span>
          <span>القاهرة، مصر</span>
        </div>
      </div>
    </div>
    <div class="wrap footer-bottom">
      <span>© ${new Date().getFullYear()} ${esc(t('brand.name'))} — ${esc(t('footer.rights'))}</span>
      <span>${esc(t('footer.demo'))}</span>
    </div>`;
}

/* ------------------------------------------------------------------ pieces */

function statusChip(status) {
  const cls = status === 'confirmed' ? 'ok' : status === 'cancelled' ? 'bad' : status === 'completed' ? 'info' : 'warn';
  return `<span class="chip ${cls}">${esc(t(`status.${status}`))}</span>`;
}

function paymentChip(status) {
  const cls = status === 'paid' ? 'ok' : status === 'refunded' ? 'info' : status === 'deposit' ? 'warn' : 'bad';
  return `<span class="chip ${cls}">${esc(t(`payment.${status}`))}</span>`;
}

function hotelCard(h) {
  return `
    <a class="card" href="/hotels/${h.id}">
      <div class="card-media">
        <img src="${esc(h.image || '/images/hotel-cairo.jpg')}" alt="${esc(pick(h.nameAr, h.nameEn))}" loading="lazy" />
        <span class="card-badge">${esc(pick(h.cityAr, h.cityEn))}</span>
      </div>
      <div class="card-body">
        <span class="stars">${stars(h.stars)}</span>
        <h3 class="card-title">${esc(pick(h.nameAr, h.nameEn))}</h3>
        <p class="card-sub">${esc(pick(h.cityAr, h.cityEn))} · ${h.roomsCount ?? 0} ${esc(t('hotels.roomTypes'))}</p>
        <div class="card-foot">
          <span class="price">${h.minPrice ? fmtMoney(h.minPrice) : '—'}<small>${esc(t('common.perNight'))}</small></span>
          <span class="rating">★ ${Number(h.rating).toFixed(1)}</span>
        </div>
      </div>
    </a>`;
}

function tourCard(item) {
  return `
    <a class="card" href="/tours/${item.id}">
      <div class="card-media">
        <img src="${esc(item.image || '/images/tour-giza.jpg')}" alt="${esc(pick(item.nameAr, item.nameEn))}" loading="lazy" />
        <span class="card-badge gold">${esc(pick(item.destinationAr, item.destinationEn))}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">${esc(pick(item.nameAr, item.nameEn))}</h3>
        <p class="card-sub">${item.durationDays} ${esc(t(item.durationDays === 1 ? 'common.day' : 'common.days'))}${item.nextDate ? ` · ${esc(t('tours.nextDate'))}: ${esc(fmtDate(item.nextDate))}` : ''}</p>
        <div class="card-foot">
          <span class="price">${fmtMoney(item.pricePerPerson)}<small>${esc(t('common.perPerson'))}</small></span>
          <span class="btn btn-ghost btn-sm">${esc(t('common.viewDetails'))}</span>
        </div>
      </div>
    </a>`;
}

function loadingBlock() {
  return `<div class="wrap"><div class="loading-block">${esc(t('common.loading'))}</div></div>`;
}

/* -------------------------------------------------------------------- home */

async function viewHome() {
  main().innerHTML = loadingBlock();
  const [{ hotels }, { tours }] = await Promise.all([api.get('/hotels'), api.get('/tours')]);
  const topHotels = hotels.slice(0, 3);
  const topTours = tours.slice(0, 3);
  const cities = state.catalog.cities || [];
  main().innerHTML = `
    <section class="hero">
      <div class="wrap hero-inner">
        <span class="hero-kicker">${esc(t('hero.kicker'))}</span>
        <h1>${esc(t('hero.title'))}</h1>
        <p>${esc(t('hero.sub'))}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="/hotels">${esc(t('hero.ctaHotels'))}</a>
          <a class="btn btn-light" href="/tours">${esc(t('hero.ctaTours'))}</a>
        </div>
      </div>
    </section>
    <div class="wrap">
      <form class="searchbar" id="home-search">
        <div class="field">
          <label for="hs-city">${esc(t('search.destination'))}</label>
          <select id="hs-city" name="city">
            <option value="">${esc(t('search.destinationAny'))}</option>
            ${cities.map((c) => `<option value="${esc(c.en)}">${esc(pick(c.ar, c.en))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="hs-in">${esc(t('search.checkIn'))}</label>
          <input type="date" id="hs-in" name="check_in" value="${todayPlus(1)}" min="${todayPlus(0)}" />
        </div>
        <div class="field">
          <label for="hs-out">${esc(t('search.checkOut'))}</label>
          <input type="date" id="hs-out" name="check_out" value="${todayPlus(3)}" min="${todayPlus(1)}" />
        </div>
        <div class="field">
          <label for="hs-guests">${esc(t('search.guests'))}</label>
          <input type="number" id="hs-guests" name="guests" value="2" min="1" max="20" />
        </div>
        <button class="btn btn-dark" type="submit">${esc(t('search.submit'))}</button>
      </form>
    </div>

    <section class="section">
      <div class="wrap">
        <div class="section-head">
          <div>
            <div class="eyebrow">${esc(t('nav.hotels'))}</div>
            <h2>${esc(t('home.hotelsTitle'))}</h2>
            <p>${esc(t('home.hotelsSub'))}</p>
          </div>
          <a class="btn btn-ghost" href="/hotels">${esc(t('home.viewAll'))}</a>
        </div>
        <div class="grid grid-3">${topHotels.map(hotelCard).join('')}</div>
      </div>
    </section>

    <section class="section" style="background:#fff;border-block:1px solid var(--line)">
      <div class="wrap">
        <div class="section-head">
          <div>
            <div class="eyebrow">${esc(t('nav.tours'))}</div>
            <h2>${esc(t('home.toursTitle'))}</h2>
            <p>${esc(t('home.toursSub'))}</p>
          </div>
          <a class="btn btn-ghost" href="/tours">${esc(t('home.viewAll'))}</a>
        </div>
        <div class="grid grid-3">${topTours.map(tourCard).join('')}</div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <div class="section-head"><div><h2>${esc(t('home.whyTitle'))}</h2></div></div>
        <div class="grid grid-3">
          <div class="card" style="padding:22px">
            <h3 class="card-title">${esc(t('home.why1Title'))}</h3>
            <p class="card-sub">${esc(t('home.why1'))}</p>
          </div>
          <div class="card" style="padding:22px">
            <h3 class="card-title">${esc(t('home.why2Title'))}</h3>
            <p class="card-sub">${esc(t('home.why2'))}</p>
          </div>
          <div class="card" style="padding:22px">
            <h3 class="card-title">${esc(t('home.why3Title'))}</h3>
            <p class="card-sub">${esc(t('home.why3'))}</p>
          </div>
        </div>
      </div>
    </section>`;

  document.getElementById('home-search').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = formData(e.target);
    navigate(`/hotels${qs(data)}`);
  });
}

/* ------------------------------------------------------------------ hotels */

async function viewHotels(query) {
  main().innerHTML = loadingBlock();
  const params = {
    city: query.get('city') || '',
    stars: query.get('stars') || '',
    maxPrice: query.get('maxPrice') || '',
    guests: query.get('guests') || '',
    sort: query.get('sort') || 'rating',
    q: query.get('q') || '',
  };
  const { hotels } = await api.get(`/hotels${qs(params)}`);
  const cities = state.catalog.cities || [];
  main().innerHTML = `
    <section class="page-head"><div class="wrap">
      <h1>${esc(t('hotels.title'))}</h1>
      <p>${esc(t('hotels.sub'))}</p>
    </div></section>
    <div class="wrap">
      <form class="filters" id="hotel-filters" style="margin-top:26px">
        <div class="field">
          <label for="f-city">${esc(t('hotels.filterCity'))}</label>
          <select id="f-city" name="city">
            <option value="">${esc(t('search.destinationAny'))}</option>
            ${cities.map((c) => `<option value="${esc(c.en)}" ${params.city === c.en ? 'selected' : ''}>${esc(pick(c.ar, c.en))}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-stars">${esc(t('hotels.filterStars'))}</label>
          <select id="f-stars" name="stars">
            <option value="">${esc(t('common.all'))}</option>
            ${[5, 4, 3].map((s) => `<option value="${s}" ${String(params.stars) === String(s) ? 'selected' : ''}>${s} ★</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-price">${esc(t('hotels.filterPrice'))}</label>
          <input type="number" id="f-price" name="maxPrice" value="${esc(params.maxPrice)}" min="0" step="100" placeholder="6000" />
        </div>
        <div class="field">
          <label for="f-sort">${esc(t('hotels.filterSort'))}</label>
          <select id="f-sort" name="sort">
            <option value="rating" ${params.sort === 'rating' ? 'selected' : ''}>${esc(t('hotels.sortRating'))}</option>
            <option value="price_asc" ${params.sort === 'price_asc' ? 'selected' : ''}>${esc(t('hotels.sortPriceAsc'))}</option>
            <option value="price_desc" ${params.sort === 'price_desc' ? 'selected' : ''}>${esc(t('hotels.sortPriceDesc'))}</option>
          </select>
        </div>
        <button class="btn btn-dark" type="submit">${esc(t('common.filters'))}</button>
      </form>
      <p class="muted small">${hotels.length} ${esc(t('hotels.found'))}</p>
      ${hotels.length
    ? `<div class="grid grid-3" style="padding-bottom:50px">${hotels.map(hotelCard).join('')}</div>`
    : `<div class="empty"><h3>${esc(t('common.noResults'))}</h3></div>`}
    </div>`;

  document.getElementById('hotel-filters').addEventListener('submit', (e) => {
    e.preventDefault();
    navigate(`/hotels${qs(formData(e.target))}`);
  });
}

async function viewHotelDetail(id, query) {
  main().innerHTML = loadingBlock();
  const checkIn = query.get('check_in') || todayPlus(1);
  const checkOut = query.get('check_out') || todayPlus(3);
  const { hotel, rooms } = await api.get(`/hotels/${id}${qs({ check_in: checkIn, check_out: checkOut })}`);
  const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));

  main().innerHTML = `
    <section class="page-head"><div class="wrap">
      <div class="breadcrumb"><a href="/">${esc(t('nav.home'))}</a> / <a href="/hotels">${esc(t('nav.hotels'))}</a></div>
      <h1>${esc(pick(hotel.nameAr, hotel.nameEn))}</h1>
      <p>${esc(pick(hotel.cityAr, hotel.cityEn))} · ${stars(hotel.stars)} · ★ ${Number(hotel.rating).toFixed(1)}</p>
    </div></section>
    <div class="wrap">
      <div class="detail-layout">
        <div>
          <div class="gallery"><img src="${esc(hotel.image)}" alt="${esc(pick(hotel.nameAr, hotel.nameEn))}" /></div>
          <div class="panel mt-3">
            <h3>${esc(t('hotel.about'))}</h3>
            <p class="muted">${esc(pick(hotel.descriptionAr, hotel.descriptionEn))}</p>
            <div class="meta-list">
              <span>📍 ${esc(pick(hotel.addressAr, hotel.addressEn) || pick(hotel.cityAr, hotel.cityEn))}</span>
              <span>★ ${stars(hotel.stars)}</span>
            </div>
            <h4 class="mt-2">${esc(t('hotel.amenities'))}</h4>
            <div class="chips">${hotel.amenities.map((a) => `<span class="chip">${esc(amenityLabel(a))}</span>`).join('')}</div>
            <h4 class="mt-3">${esc(t('hotel.cancellation'))}</h4>
            <p class="small muted">✔ ${esc(t('hotel.cancellationFree', { n: hotel.freeCancellationDays }))}<br/>
              ✖ ${esc(t('hotel.cancellationFee', { p: hotel.cancellationFeePercent }))}</p>
          </div>

          <div class="panel mt-3">
            <h3>${esc(t('hotel.roomsTitle'))}</h3>
            ${rooms.map((room) => {
    const available = room.availableRooms ?? room.totalRooms;
    return `
              <div class="room">
                <img src="${esc(room.image || hotel.image)}" alt="${esc(pick(room.nameAr, room.nameEn))}" loading="lazy" />
                <div>
                  <h4>${esc(pick(room.nameAr, room.nameEn))}</h4>
                  <div class="meta">${esc(t('hotel.capacity', { n: room.capacity }))} · ${esc(room.beds || '')}</div>
                  <div class="chips mt-1">
                    ${available > 0
      ? `<span class="chip ok">${esc(t('hotel.available', { n: available }))}</span>`
      : `<span class="chip bad">${esc(t('hotel.soldOut'))}</span>`}
                    <span class="chip info">${esc(t('account.policyFree', { n: hotel.freeCancellationDays }))}</span>
                  </div>
                </div>
                <div class="room-price">
                  <div class="price">${fmtMoney(room.pricePerNight)}<small>${esc(t('common.perNight'))}</small></div>
                  <button class="btn btn-primary btn-sm mt-1" type="button"
                    data-action="book-room" data-room="${room.id}" data-hotel="${hotel.id}"
                    data-price="${room.pricePerNight}" data-capacity="${room.capacity}"
                    ${available > 0 ? '' : 'disabled'}>
                    ${esc(t('common.bookNow'))}
                  </button>
                </div>
              </div>`;
  }).join('')}
          </div>
        </div>

        <aside class="panel panel-sticky">
          <h3>${esc(t('hotel.bookPanel'))}</h3>
          <form id="availability-form">
            <div class="field mb-2">
              <label for="d-in">${esc(t('hotel.checkIn'))}</label>
              <input type="date" id="d-in" name="check_in" value="${esc(checkIn)}" min="${todayPlus(0)}" />
            </div>
            <div class="field mb-2">
              <label for="d-out">${esc(t('hotel.checkOut'))}</label>
              <input type="date" id="d-out" name="check_out" value="${esc(checkOut)}" min="${todayPlus(1)}" />
            </div>
            <p class="small muted">${esc(t('booking.nights', { n: nights, r: 1 }))}</p>
            <button class="btn btn-dark btn-block mt-1" type="submit">${esc(t('hotel.checkAvailability'))}</button>
          </form>
        </aside>
      </div>
    </div>`;

  document.getElementById('availability-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    navigate(`/hotels/${id}${qs(d)}`);
  });

  main().querySelectorAll('[data-action="book-room"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const room = rooms.find((r) => String(r.id) === btn.dataset.room);
      openHotelBookingModal(hotel, room, checkIn, checkOut);
    });
  });
}

/* -------------------------------------------------------------- tour pages */

async function viewTours(query) {
  main().innerHTML = loadingBlock();
  const { tours } = await api.get(`/tours${qs({ q: query.get('q') || '' })}`);
  main().innerHTML = `
    <section class="page-head"><div class="wrap">
      <h1>${esc(t('tours.title'))}</h1>
      <p>${esc(t('tours.sub'))}</p>
    </div></section>
    <div class="wrap" style="padding:28px 0 50px">
      <form class="filters" id="tour-filters">
        <div class="field" style="grid-column:span 3">
          <label for="t-q">${esc(t('common.search'))}</label>
          <input type="search" id="t-q" name="q" value="${esc(query.get('q') || '')}" placeholder="${esc(t('tours.title'))}" />
        </div>
        <button class="btn btn-dark" type="submit">${esc(t('common.search'))}</button>
      </form>
      ${tours.length
    ? `<div class="grid grid-3">${tours.map(tourCard).join('')}</div>`
    : `<div class="empty"><h3>${esc(t('common.noResults'))}</h3></div>`}
    </div>`;
  document.getElementById('tour-filters').addEventListener('submit', (e) => {
    e.preventDefault();
    navigate(`/tours${qs(formData(e.target))}`);
  });
}

async function viewTourDetail(id) {
  main().innerHTML = loadingBlock();
  const { tour, schedules } = await api.get(`/tours/${id}`);
  const openSchedules = schedules.filter((s) => s.seatsLeft > 0);

  main().innerHTML = `
    <section class="page-head"><div class="wrap">
      <div class="breadcrumb"><a href="/">${esc(t('nav.home'))}</a> / <a href="/tours">${esc(t('nav.tours'))}</a></div>
      <h1>${esc(pick(tour.nameAr, tour.nameEn))}</h1>
      <p>${esc(pick(tour.destinationAr, tour.destinationEn))} · ${tour.durationDays} ${esc(t(tour.durationDays === 1 ? 'common.day' : 'common.days'))}</p>
    </div></section>
    <div class="wrap">
      <div class="detail-layout">
        <div>
          <div class="gallery"><img src="${esc(tour.image)}" alt="${esc(pick(tour.nameAr, tour.nameEn))}" /></div>
          <div class="panel mt-3">
            <h3>${esc(t('tours.about'))}</h3>
            <p class="muted">${esc(pick(tour.descriptionAr, tour.descriptionEn))}</p>
            <div class="meta-list">
              <span>📍 ${esc(pick(tour.destinationAr, tour.destinationEn))}</span>
              <span>🚌 ${esc(t('tours.departure'))}: ${esc(pick(tour.departureCityAr, tour.departureCityEn))}</span>
              <span>🕒 ${tour.durationDays} ${esc(t(tour.durationDays === 1 ? 'common.day' : 'common.days'))}</span>
            </div>
            <h4 class="mt-2">${esc(t('tours.includes'))}</h4>
            <div class="chips">${tour.includes.map((i) => `<span class="chip">${esc(includeLabel(i))}</span>`).join('')}</div>
            <h4 class="mt-3">${esc(t('hotel.cancellation'))}</h4>
            <p class="small muted">✔ ${esc(t('hotel.cancellationFree', { n: tour.freeCancellationDays }))}<br/>
              ✖ ${esc(t('hotel.cancellationFee', { p: tour.cancellationFeePercent }))}</p>
          </div>
        </div>
        <aside class="panel panel-sticky">
          <h3>${esc(t('tours.bookPanel'))}</h3>
          <p class="small muted">${esc(t('tours.pricePerPerson'))}: <strong>${fmtMoney(tour.pricePerPerson)}</strong></p>
          <form id="tour-book-form">
            <div class="field mb-2">
              <label for="s-sched">${esc(t('tours.selectSchedule'))}</label>
              <select id="s-sched" name="scheduleId" required>
                ${schedules.map((s) => `<option value="${s.id}" data-price="${s.price}" ${s.seatsLeft <= 0 ? 'disabled' : ''}>
                  ${esc(fmtDate(s.startDate))} — ${esc(fmtDate(s.endDate))} · ${s.seatsLeft > 0 ? esc(t('tours.seatsLeft', { n: s.seatsLeft })) : esc(t('tours.full'))}
                </option>`).join('')}
              </select>
            </div>
            <div class="field mb-2">
              <label for="s-trav">${esc(t('tours.travellers'))}</label>
              <input type="number" id="s-trav" name="travellers" value="2" min="1" max="30" />
            </div>
            <div class="flex between" style="border-top:1px solid var(--line);padding-top:12px">
              <span class="muted small">${esc(t('common.total'))}</span>
              <strong id="tour-total">${fmtMoney(tour.pricePerPerson * 2)}</strong>
            </div>
            <button class="btn btn-primary btn-block mt-2" type="submit" ${openSchedules.length ? '' : 'disabled'}>
              ${esc(t('common.bookNow'))}
            </button>
            ${openSchedules.length ? '' : `<p class="small muted center mt-1">${esc(t('tours.full'))}</p>`}
          </form>
        </aside>
      </div>
    </div>`;

  const form = document.getElementById('tour-book-form');
  const schedSel = document.getElementById('s-sched');
  const travInput = document.getElementById('s-trav');
  const totalEl = document.getElementById('tour-total');
  const recalc = () => {
    const opt = schedSel.selectedOptions[0];
    const price = Number(opt?.dataset.price || tour.pricePerPerson);
    const trav = Number(travInput.value || 1);
    totalEl.textContent = fmtMoney(price * trav);
  };
  schedSel.addEventListener('change', recalc);
  travInput.addEventListener('input', recalc);
  recalc();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = formData(form);
    const sched = schedules.find((s) => String(s.id) === String(data.scheduleId));
    openTourBookingModal(tour, sched, Number(data.travellers || 1));
  });
}

/* ------------------------------------------------------------ booking flows */

function requireLogin(next) {
  if (state.user) return true;
  toast(t('nav.login'), 'err');
  navigate(`/login${qs({ next })}`);
  return false;
}

function openHotelBookingModal(hotel, room, checkIn, checkOut) {
  if (!requireLogin(location.pathname + location.search)) return;
  const nights = Math.max(1, Math.round((new Date(checkOut) - new Date(checkIn)) / 86400000));
  openModal(`
    <button class="modal-close" data-close aria-label="close">×</button>
    <h3>${esc(t('booking.title'))}</h3>
    <p class="sub">${esc(pick(hotel.nameAr, hotel.nameEn))} — ${esc(pick(room.nameAr, room.nameEn))}</p>
    <form id="hotel-book-form">
      <div class="panel" style="background:var(--sand);border:0;margin-bottom:16px">
        <div class="flex between small"><span>${esc(t('hotel.checkIn'))}</span><strong>${esc(fmtDate(checkIn))}</strong></div>
        <div class="flex between small"><span>${esc(t('hotel.checkOut'))}</span><strong>${esc(fmtDate(checkOut))}</strong></div>
        <div class="flex between small"><span>${esc(t('common.nights'))}</span><strong>${nights}</strong></div>
        <div class="flex between small"><span>${esc(t('hotel.capacity', { n: room.capacity }))}</span><strong>${fmtMoney(room.pricePerNight)}${esc(t('common.perNight'))}</strong></div>
      </div>
      <div class="form-row">
        <div class="field">
          <label for="b-rooms">${esc(t('hotel.roomsCount'))}</label>
          <input type="number" id="b-rooms" name="rooms" value="1" min="1" max="${Math.min(10, room.availableRooms ?? room.totalRooms)}" />
        </div>
        <div class="field">
          <label for="b-guests">${esc(t('hotel.guestsCount'))}</label>
          <input type="number" id="b-guests" name="guests" value="${Math.min(2, room.capacity)}" min="1" max="${room.capacity * 10}" />
        </div>
      </div>
      <div class="field mt-1">
        <label for="b-name">${esc(t('booking.guestName'))}</label>
        <input id="b-name" name="guestName" value="${esc(state.user.fullName)}" required />
      </div>
      <div class="field mt-1">
        <label for="b-phone">${esc(t('common.phone'))}</label>
        <input id="b-phone" name="guestPhone" value="${esc(state.user.phone || '')}" />
      </div>
      <div class="field mt-1">
        <label for="b-pay">${esc(t('booking.paymentMethod'))}</label>
        <select id="b-pay" name="paymentMethod">
          <option value="card">${esc(t('booking.payCard'))}</option>
          <option value="cash">${esc(t('booking.payCash'))}</option>
        </select>
        <span class="hint">${esc(t('booking.payHint'))}</span>
      </div>
      <div class="field mt-1">
        <label for="b-notes">${esc(t('common.notes'))} (${esc(t('common.optional'))})</label>
        <textarea id="b-notes" name="notes" rows="2"></textarea>
      </div>
      <div class="flex between mt-2" style="border-top:1px solid var(--line);padding-top:12px">
        <span class="muted">${esc(t('common.total'))}</span>
        <strong id="hotel-total" style="font-size:20px">${fmtMoney(room.pricePerNight * nights)}</strong>
      </div>
      <div class="form-actions">
        <button class="btn btn-primary btn-block" type="submit">${esc(t('booking.confirm'))}</button>
      </div>
    </form>`, {
    onMount(modal) {
      const form = modal.querySelector('#hotel-book-form');
      const roomsInput = form.querySelector('#b-rooms');
      const total = form.querySelector('#hotel-total');
      const recalc = () => {
        total.textContent = fmtMoney(room.pricePerNight * nights * Number(roomsInput.value || 1));
      };
      roomsInput.addEventListener('input', recalc);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const data = formData(form);
        setBusy(btn, true);
        try {
          const { booking } = await api.post('/bookings/hotel', {
            roomTypeId: room.id,
            checkIn,
            checkOut,
            rooms: Number(data.rooms || 1),
            guests: Number(data.guests || 1),
            guestName: data.guestName,
            guestPhone: data.guestPhone,
            paymentMethod: data.paymentMethod,
            notes: data.notes,
          });
          showBookingSuccess(booking, hotel, room);
        } catch (err) {
          toast(err.message, 'err');
          setBusy(btn, false);
        }
      });
    },
  });
}

function openTourBookingModal(tour, schedule, travellers) {
  if (!requireLogin(location.pathname + location.search)) return;
  const unit = Number(schedule?.price || tour.pricePerPerson);
  openModal(`
    <button class="modal-close" data-close aria-label="close">×</button>
    <h3>${esc(t('booking.title'))}</h3>
    <p class="sub">${esc(pick(tour.nameAr, tour.nameEn))}</p>
    <form id="tour-confirm-form">
      <div class="panel" style="background:var(--sand);border:0;margin-bottom:16px">
        <div class="flex between small"><span>${esc(t('tours.selectSchedule'))}</span><strong>${esc(fmtDate(schedule?.startDate))} → ${esc(fmtDate(schedule?.endDate))}</strong></div>
        <div class="flex between small"><span>${esc(t('tours.travellers'))}</span><strong>${travellers}</strong></div>
        <div class="flex between small"><span>${esc(t('tours.pricePerPerson'))}</span><strong>${fmtMoney(unit)}</strong></div>
      </div>
      <div class="field">
        <label for="t-name">${esc(t('booking.contactName'))}</label>
        <input id="t-name" name="contactName" value="${esc(state.user.fullName)}" required />
      </div>
      <div class="field mt-1">
        <label for="t-phone">${esc(t('common.phone'))}</label>
        <input id="t-phone" name="contactPhone" value="${esc(state.user.phone || '')}" />
      </div>
      <div class="field mt-1">
        <label for="t-pay">${esc(t('booking.paymentMethod'))}</label>
        <select id="t-pay" name="paymentMethod">
          <option value="card">${esc(t('booking.payCard'))}</option>
          <option value="cash">${esc(t('booking.payCash'))}</option>
        </select>
        <span class="hint">${esc(t('booking.payHint'))}</span>
      </div>
      <div class="field mt-1">
        <label for="t-notes">${esc(t('common.notes'))} (${esc(t('common.optional'))})</label>
        <textarea id="t-notes" name="notes" rows="2"></textarea>
      </div>
      <div class="flex between mt-2" style="border-top:1px solid var(--line);padding-top:12px">
        <span class="muted">${esc(t('common.total'))}</span>
        <strong style="font-size:20px">${fmtMoney(unit * travellers)}</strong>
      </div>
      <div class="form-actions">
        <button class="btn btn-primary btn-block" type="submit">${esc(t('booking.confirm'))}</button>
      </div>
    </form>`, {
    onMount(modal) {
      const form = modal.querySelector('#tour-confirm-form');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const data = formData(form);
        setBusy(btn, true);
        try {
          const { booking } = await api.post('/bookings/tour', {
            scheduleId: schedule.id,
            travellers,
            contactName: data.contactName,
            contactPhone: data.contactPhone,
            paymentMethod: data.paymentMethod,
            notes: data.notes,
          });
          showBookingSuccess(booking, null, null, tour);
        } catch (err) {
          toast(err.message, 'err');
          setBusy(btn, false);
        }
      });
    },
  });
}

function showBookingSuccess(booking, hotel, room, tour) {
  const title = hotel ? pick(hotel.nameAr, hotel.nameEn) : pick(tour.nameAr, tour.nameEn);
  openModal(`
    <div class="center" style="padding:10px 0">
      <div style="font-size:44px">✅</div>
      <h3>${esc(t('booking.success'))}</h3>
      <p class="sub">${esc(title)}</p>
      <div class="panel" style="background:var(--sand);border:0;text-align:start">
        <div class="flex between"><span class="muted small">${esc(t('common.reference'))}</span><strong>${esc(booking.reference)}</strong></div>
        <div class="flex between"><span class="muted small">${esc(t('common.total'))}</span><strong>${fmtMoney(booking.total)}</strong></div>
        <div class="flex between"><span class="muted small">${esc(t('common.status'))}</span>${statusChip(booking.status)}</div>
        <div class="flex between"><span class="muted small">${esc(t('common.payment'))}</span>${paymentChip(booking.paymentStatus)}</div>
      </div>
      <div class="form-actions">
        <a class="btn btn-primary btn-block" href="/account">${esc(t('booking.viewInAccount'))}</a>
        <button class="btn btn-ghost btn-block" data-close>${esc(t('common.close'))}</button>
      </div>
    </div>`);
}

/* --------------------------------------------------------------- auth views */

function viewLogin(query) {
  const next = query.get('next') || '/account';
  main().innerHTML = `
    <div class="wrap">
      <form class="form-card" id="login-form">
        <h1>${esc(t('auth.loginTitle'))}</h1>
        <p class="sub">${esc(t('auth.loginSub'))}</p>
        <div class="form-error" id="login-error"></div>
        <div class="field">
          <label for="l-email">${esc(t('common.email'))}</label>
          <input type="email" id="l-email" name="email" required autocomplete="email" />
        </div>
        <div class="field mt-1">
          <label for="l-pass">${esc(t('common.password'))}</label>
          <input type="password" id="l-pass" name="password" required autocomplete="current-password" />
        </div>
        <div class="form-actions">
          <button class="btn btn-primary btn-block" type="submit">${esc(t('nav.login'))}</button>
        </div>
        <p class="small center mt-2">${esc(t('auth.noAccount'))} <a href="/register" style="color:var(--teal);font-weight:700">${esc(t('nav.register'))}</a></p>
        <div class="demo-box">
          ${esc(t('auth.demo'))}<br />
          <code>admin@horizon-travel.com</code> / <code>Admin@12345</code><br />
          <code>sara@example.com</code> / <code>Customer@123</code>
        </div>
      </form>
    </div>`;
  const form = document.getElementById('login-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('login-error');
    err.classList.remove('show');
    const btn = form.querySelector('button[type="submit"]');
    const data = formData(form);
    setBusy(btn, true);
    try {
      const { user } = await auth.login(data.email, data.password);
      state.user = user;
      renderChrome();
      toast(t('auth.welcome', { name: user.fullName }), 'ok');
      navigate(user.role === 'admin' ? '/admin' : next);
    } catch (error) {
      err.textContent = error.message;
      err.classList.add('show');
      setBusy(btn, false);
    }
  });
}

function viewRegister(query) {
  const next = query.get('next') || '/account';
  main().innerHTML = `
    <div class="wrap">
      <form class="form-card" id="register-form">
        <h1>${esc(t('auth.registerTitle'))}</h1>
        <p class="sub">${esc(t('auth.registerSub'))}</p>
        <div class="form-error" id="reg-error"></div>
        <div class="field">
          <label for="r-name">${esc(t('auth.fullName'))}</label>
          <input id="r-name" name="fullName" required minlength="2" />
        </div>
        <div class="field mt-1">
          <label for="r-email">${esc(t('common.email'))}</label>
          <input type="email" id="r-email" name="email" required autocomplete="email" />
        </div>
        <div class="field mt-1">
          <label for="r-phone">${esc(t('common.phone'))}</label>
          <input id="r-phone" name="phone" inputmode="tel" placeholder="01xxxxxxxxx" />
        </div>
        <div class="field mt-1">
          <label for="r-pass">${esc(t('common.password'))}</label>
          <input type="password" id="r-pass" name="password" required minlength="6" autocomplete="new-password" />
        </div>
        <div class="form-actions">
          <button class="btn btn-primary btn-block" type="submit">${esc(t('nav.register'))}</button>
        </div>
        <p class="small center mt-2">${esc(t('auth.haveAccount'))} <a href="/login" style="color:var(--teal);font-weight:700">${esc(t('nav.login'))}</a></p>
      </form>
    </div>`;
  const form = document.getElementById('register-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = document.getElementById('reg-error');
    err.classList.remove('show');
    const btn = form.querySelector('button[type="submit"]');
    const data = formData(form);
    setBusy(btn, true);
    try {
      const { user } = await auth.register(data);
      state.user = user;
      renderChrome();
      toast(t('auth.welcome', { name: user.fullName }), 'ok');
      navigate(next);
    } catch (error) {
      err.textContent = error.message;
      err.classList.add('show');
      setBusy(btn, false);
    }
  });
}

/* ----------------------------------------------------------------- account */

function bookingCardHotel(b) {
  const canCancel = b.status === 'pending' || b.status === 'confirmed';
  return `
    <div class="booking">
      <img src="${esc(b.hotel.image || '/images/hotel-cairo.jpg')}" alt="" />
      <div>
        <h4>${esc(pick(b.hotel.nameAr, b.hotel.nameEn))}</h4>
        <div class="ref">${esc(b.reference)} · ${esc(pick(b.room.nameAr, b.room.nameEn))}</div>
        <div class="row">
          <span>📅 ${esc(fmtDate(b.checkIn))} → ${esc(fmtDate(b.checkOut))}</span>
          <span>🌙 ${b.nights} ${esc(t('common.nights'))}</span>
          <span>🛏 ${b.rooms} ${esc(t('common.rooms'))}</span>
          <span>👥 ${b.guests}</span>
        </div>
        <div class="chips mt-1">
          ${statusChip(b.status)} ${paymentChip(b.paymentStatus)}
          <span class="chip info">${esc(t('common.total'))}: ${fmtMoney(b.total)}</span>
        </div>
      </div>
      <div class="booking-actions">
        ${b.paymentStatus === 'unpaid' && canCancel
    ? `<button class="btn btn-primary btn-sm" data-action="pay" data-type="hotel" data-id="${b.id}">${esc(t('account.payNow'))}</button>` : ''}
        ${canCancel ? `<button class="btn btn-danger btn-sm" data-action="cancel" data-type="hotel" data-id="${b.id}">${esc(t('account.cancel'))}</button>` : ''}
        <a class="btn btn-ghost btn-sm" href="/hotels/${b.hotel.id}">${esc(t('common.viewDetails'))}</a>
      </div>
    </div>`;
}

function bookingCardTour(b) {
  const canCancel = b.status === 'pending' || b.status === 'confirmed';
  return `
    <div class="booking">
      <img src="${esc(b.tour.image || '/images/tour-giza.jpg')}" alt="" />
      <div>
        <h4>${esc(pick(b.tour.nameAr, b.tour.nameEn))}</h4>
        <div class="ref">${esc(b.reference)} · ${esc(pick(b.tour.destinationAr, b.tour.destinationEn))}</div>
        <div class="row">
          <span>📅 ${esc(t('account.schedule'))}: ${esc(fmtDate(b.schedule.startDate))} → ${esc(fmtDate(b.schedule.endDate))}</span>
          <span>👥 ${esc(t('account.travellersCount', { n: b.travellers }))}</span>
        </div>
        <div class="chips mt-1">
          ${statusChip(b.status)} ${paymentChip(b.paymentStatus)}
          <span class="chip info">${esc(t('common.total'))}: ${fmtMoney(b.total)}</span>
        </div>
      </div>
      <div class="booking-actions">
        ${b.paymentStatus === 'unpaid' && canCancel
    ? `<button class="btn btn-primary btn-sm" data-action="pay" data-type="tour" data-id="${b.id}">${esc(t('account.payNow'))}</button>` : ''}
        ${canCancel ? `<button class="btn btn-danger btn-sm" data-action="cancel" data-type="tour" data-id="${b.id}">${esc(t('account.cancel'))}</button>` : ''}
        <a class="btn btn-ghost btn-sm" href="/tours/${b.tour.id}">${esc(t('common.viewDetails'))}</a>
      </div>
    </div>`;
}

async function viewAccount() {
  if (!requireLogin('/account')) return;
  main().innerHTML = loadingBlock();
  const data = await api.get('/me/bookings');
  main().innerHTML = `
    <section class="page-head"><div class="wrap">
      <h1>${esc(t('account.title'))}</h1>
      <p>${esc(t('account.sub'))}</p>
    </div></section>
    <div class="wrap" style="padding:26px 0 60px">
      <div class="grid grid-2" style="align-items:start">
        <div>
          <div class="panel">
            <h3>${esc(t('account.profile'))}</h3>
            <div class="flex between small"><span class="muted">${esc(t('common.name'))}</span><strong>${esc(state.user.fullName)}</strong></div>
            <div class="flex between small"><span class="muted">${esc(t('common.email'))}</span><strong>${esc(state.user.email)}</strong></div>
            <div class="flex between small"><span class="muted">${esc(t('common.phone'))}</span><strong>${esc(state.user.phone || '—')}</strong></div>
          </div>
        </div>
        <div class="panel">
          <h3>${esc(t('nav.account'))}</h3>
          <div class="flex">
            <span class="chip info">${esc(t('account.hotelBookings'))}: ${data.hotelBookings.length}</span>
            <span class="chip info">${esc(t('account.tourBookings'))}: ${data.tourBookings.length}</span>
          </div>
        </div>
      </div>

      <h2 class="mt-3">${esc(t('account.hotelBookings'))}</h2>
      <div class="mt-2">
        ${data.hotelBookings.length ? data.hotelBookings.map(bookingCardHotel).join('')
    : `<div class="empty"><h3>${esc(t('account.empty'))}</h3><p>${esc(t('account.emptySub'))}</p><a class="btn btn-primary" href="/hotels">${esc(t('nav.hotels'))}</a></div>`}
      </div>

      <h2 class="mt-3">${esc(t('account.tourBookings'))}</h2>
      <div class="mt-2">
        ${data.tourBookings.length ? data.tourBookings.map(bookingCardTour).join('')
    : `<div class="empty"><h3>${esc(t('account.empty'))}</h3><p>${esc(t('account.emptySub'))}</p><a class="btn btn-primary" href="/tours">${esc(t('nav.tours'))}</a></div>`}
      </div>
    </div>`;

  main().querySelectorAll('[data-action="cancel"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      const id = btn.dataset.id;
      const booking = (type === 'hotel' ? data.hotelBookings : data.tourBookings).find((b) => String(b.id) === id);
      confirmCancel(booking, type);
    });
  });
  main().querySelectorAll('[data-action="pay"]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      setBusy(btn, true);
      try {
        await api.post(`/bookings/${btn.dataset.type}/${btn.dataset.id}/payment`, { paymentMethod: 'card' });
        toast(t('account.paid'), 'ok');
        route();
      } catch (err) {
        toast(err.message, 'err');
        setBusy(btn, false);
      }
    });
  });
}

function confirmCancel(booking, type) {
  const startIso = type === 'hotel' ? booking.checkIn : booking.schedule.startDate;
  const days = Math.round((new Date(`${startIso}T00:00:00`) - new Date(new Date().toDateString())) / 86400000);
  const free = days >= Number(booking.freeCancellationDays);
  const fee = free ? 0 : Math.round((booking.total * Number(booking.cancellationFeePercent)) / 100);
  openModal(`
    <button class="modal-close" data-close aria-label="close">×</button>
    <h3>${esc(t('account.cancel'))}</h3>
    <p class="sub">${esc(t('account.cancelConfirm', { ref: booking.reference }))}</p>
    <div class="panel" style="background:var(--sand);border:0">
      <div class="flex between small"><span>${esc(t('common.total'))}</span><strong>${fmtMoney(booking.total)}</strong></div>
      <div class="flex between small"><span>${esc(t('account.policyFree', { n: booking.freeCancellationDays }))}</span><strong>${days} ${esc(t('common.days'))}</strong></div>
      <div class="flex between small"><span>${esc(t('account.policyLate', { p: booking.cancellationFeePercent }))}</span><strong>${fmtMoney(fee)}</strong></div>
      <p class="small ${free ? '' : 'muted'} mt-1" style="color:${free ? 'var(--ok)' : 'var(--danger)'}">
        ${esc(free ? t('account.cancelFree') : t('account.cancelFee', { fee: fmtMoney(fee), p: booking.cancellationFeePercent }))}
      </p>
    </div>
    <div class="form-actions">
      <button class="btn btn-danger btn-block" id="do-cancel">${esc(t('account.cancel'))}</button>
      <button class="btn btn-ghost btn-block" data-close>${esc(t('common.back'))}</button>
    </div>`, {
    onMount(modal) {
      modal.querySelector('#do-cancel').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        setBusy(btn, true);
        try {
          await api.post(`/bookings/${type}/${booking.id}/cancel`, {});
          closeModal();
          toast(t('account.cancelled'), 'ok');
          route();
        } catch (err) {
          toast(err.message, 'err');
          setBusy(btn, false);
        }
      });
    },
  });
}

/* ------------------------------------------------------------------ router */

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  route();
}

async function route() {
  const url = new URL(location.href);
  state.path = url.pathname;
  const parts = url.pathname.split('/').filter(Boolean);
  document.getElementById('main-nav')?.classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });

  try {
    if (url.pathname === '/' || parts.length === 0) { renderChrome(); await viewHome(); }
    else if (parts[0] === 'hotels' && parts.length === 1) { renderChrome(); await viewHotels(url.searchParams); }
    else if (parts[0] === 'hotels' && parts[1]) { renderChrome(); await viewHotelDetail(parts[1], url.searchParams); }
    else if (parts[0] === 'tours' && parts.length === 1) { renderChrome(); await viewTours(url.searchParams); }
    else if (parts[0] === 'tours' && parts[1]) { renderChrome(); await viewTourDetail(parts[1]); }
    else if (parts[0] === 'login') { renderChrome(); viewLogin(url.searchParams); }
    else if (parts[0] === 'register') { renderChrome(); viewRegister(url.searchParams); }
    else if (parts[0] === 'account') { renderChrome(); await viewAccount(); }
    else if (parts[0] === 'admin') {
      if (!state.user) { navigate(`/login${qs({ next: url.pathname })}`, { replace: true }); return; }
      if (state.user.role !== 'admin') {
        renderChrome();
        main().innerHTML = `<div class="wrap"><div class="empty mt-3"><h3>${esc(t('admin.noAccess'))}</h3><a class="btn btn-primary mt-2" href="/account">${esc(t('nav.account'))}</a></div></div>`;
        return;
      }
      renderChrome();
      await renderAdmin(parts.slice(1).join('/'), url.searchParams, { state, navigate, route });
    } else {
      renderChrome();
      main().innerHTML = `<div class="wrap"><div class="empty mt-3"><h3>404</h3><a class="btn btn-primary mt-2" href="/">${esc(t('nav.home'))}</a></div></div>`;
    }
  } catch (err) {
    console.error(err);
    main().innerHTML = `<div class="wrap"><div class="empty mt-3"><h3>${esc(err.message)}</h3><a class="btn btn-ghost mt-2" href="/">${esc(t('nav.home'))}</a></div></div>`;
  }
  renderFooter();
}

/* -------------------------------------------------------------------- boot */

function wireGlobalEvents() {
  document.addEventListener('click', async (e) => {
    const langBtn = e.target.closest('[data-lang]');
    if (langBtn) {
      setLang(langBtn.dataset.lang);
      renderChrome();
      renderFooter();
      route();
      return;
    }
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn?.dataset.action === 'logout') {
      await auth.logout();
      state.user = null;
      toast(t('auth.logoutDone'));
      navigate('/');
      return;
    }
    if (actionBtn?.dataset.action === 'toggle-nav') {
      document.getElementById('main-nav')?.classList.toggle('open');
      return;
    }
    const link = e.target.closest('a');
    if (link && link.getAttribute('href')?.startsWith('/') && !link.target && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault();
      navigate(link.getAttribute('href'));
    }
  });

  window.addEventListener('popstate', route);
}

async function boot() {
  setLang(getLang());
  wireGlobalEvents();
  try {
    const [{ user }, catalog] = await Promise.all([auth.me(), api.get('/catalog')]);
    state.user = user;
    state.catalog = catalog;
  } catch (err) {
    console.warn('boot', err);
  }
  renderChrome();
  renderFooter();
  await route();
}

boot();

export { route, renderChrome };
