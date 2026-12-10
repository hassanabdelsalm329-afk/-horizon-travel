/** Admin panel views. `ctx` carries { state, navigate, route } from app.js. */
import { t, pick, fmtMoney, fmtDate, fmtDateTime, amenityLabel, includeLabel } from './i18n.js';
import { api } from './api.js';
import { esc, toast, openModal, closeModal, formData, setBusy, stars } from './ui.js';

const IMAGES = [
  '/images/hotel-cairo.jpg', '/images/hotel-alexandria.jpg', '/images/hotel-sharm.jpg',
  '/images/hotel-luxor.jpg', '/images/hotel-hurghada.jpg', '/images/hotel-aswan.jpg',
  '/images/tour-giza.jpg', '/images/tour-karnak.jpg', '/images/tour-abusimbel.jpg',
  '/images/room-standard.jpg', '/images/room-deluxe.jpg', '/images/room-suite.jpg',
  '/images/room-family.jpg', '/images/room-sea.jpg', '/images/room-nile.jpg',
];

const SECTIONS = [
  ['', 'admin.dashboard', '▤'],
  ['hotels', 'admin.hotels', '🏨'],
  ['rooms', 'admin.rooms', '🛏'],
  ['tours', 'admin.tours', '🧭'],
  ['schedules', 'admin.schedules', '📅'],
  ['customers', 'admin.customers', '👤'],
  ['bookings', 'admin.bookings', '🧾'],
  ['payments', 'admin.payments', '💳'],
];

let ctxRef = null;

function shell(section, content) {
  const nav = SECTIONS.map(([slug, key, icon]) => {
    const href = `/admin${slug ? `/${slug}` : ''}`;
    const on = section === slug;
    return `<a href="${href}" class="${on ? 'on' : ''}"><span>${icon}</span>${esc(t(key))}</a>`;
  }).join('');
  return `
    <div class="wrap">
      <div class="admin-layout">
        <nav class="admin-nav">${nav}</nav>
        <div class="admin-main">
          <div class="toolbar">
            <div>
              <h2>${esc(t(SECTIONS.find((s) => s[0] === section)?.[1] || 'admin.title'))}</h2>
              <p class="muted small mt-0">${esc(t('admin.sub'))}</p>
            </div>
          </div>
          ${content}
        </div>
      </div>
    </div>`;
}

function fieldInput({ name, label, type = 'text', value = '', required = false, options = null, min, max, step, textarea = false }) {
  const id = `f-${name}`;
  const common = `id="${id}" name="${name}" ${required ? 'required' : ''}`;
  if (textarea) {
    return `<div class="field"><label for="${id}">${esc(label)}</label><textarea ${common} rows="3">${esc(value ?? '')}</textarea></div>`;
  }
  if (options) {
    return `<div class="field"><label for="${id}">${esc(label)}</label>
      <select ${common}>${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div>`;
  }
  return `<div class="field"><label for="${id}">${esc(label)}</label>
    <input type="${type}" ${common} value="${esc(value ?? '')}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} ${step ? `step="${step}"` : ''} /></div>`;
}

function formModal({ title, fields, submitLabel, onSubmit, wide = true }) {
  openModal(`
    <button class="modal-close" data-close aria-label="close">×</button>
    <h3>${esc(title)}</h3>
    <form id="admin-form">
      <div class="grid grid-2" style="gap:12px">${fields.join('')}</div>
      <div class="form-actions">
        <button class="btn btn-primary" type="submit">${esc(submitLabel || t('common.save'))}</button>
        <button class="btn btn-ghost" type="button" data-close>${esc(t('common.cancel'))}</button>
      </div>
    </form>`, {
    wide,
    onMount(modal) {
      modal.querySelector('#admin-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        setBusy(btn, true);
        try {
          await onSubmit(formData(e.target));
          closeModal();
          toast(t('admin.saved'), 'ok');
          ctxRef.route();
        } catch (err) {
          toast(err.message, 'err');
          setBusy(btn, false);
        }
      });
    },
  });
}

/* -------------------------------------------------------------- dashboard */

async function dashboard() {
  const { stats, recent } = await api.get('/admin/stats');
  return `
    <div class="stat-grid">
      <div class="stat"><div class="k">${esc(t('admin.customersCount'))}</div><div class="v">${stats.customers}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.hotelsCount'))}</div><div class="v">${stats.hotels}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.toursCount'))}</div><div class="v">${stats.tours}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.bookingsCount'))}</div><div class="v">${stats.bookings}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.revenue'))}</div><div class="v">${fmtMoney(stats.revenue)}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.pendingBookings'))}</div><div class="v">${stats.pendingBookings}</div></div>
    </div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr>
          <th>${esc(t('common.reference'))}</th><th>${esc(t('admin.title_col'))}</th><th>${esc(t('common.customer'))}</th>
          <th>${esc(t('common.total'))}</th><th>${esc(t('common.status'))}</th><th>${esc(t('common.payment'))}</th><th>${esc(t('common.created'))}</th>
        </tr></thead>
        <tbody>
          ${recent.map((r) => `
            <tr>
              <td><code>${esc(r.reference)}</code></td>
              <td>${esc(pick(r.titleAr, r.titleEn))} <span class="chip info">${esc(t(r.type === 'hotel' ? 'common.hotel' : 'common.tour'))}</span></td>
              <td>${esc(r.customer)}</td>
              <td>${fmtMoney(r.total)}</td>
              <td><span class="chip ${r.status === 'confirmed' ? 'ok' : r.status === 'cancelled' ? 'bad' : 'warn'}">${esc(t(`status.${r.status}`))}</span></td>
              <td><span class="chip ${r.paymentStatus === 'paid' ? 'ok' : r.paymentStatus === 'refunded' ? 'info' : 'bad'}">${esc(t(`payment.${r.paymentStatus}`))}</span></td>
              <td class="small muted">${esc(fmtDateTime(r.createdAt))}</td>
            </tr>`).join('') || `<tr><td colspan="7" class="center muted">${esc(t('common.noResults'))}</td></tr>`}
        </tbody>
      </table>
    </div>`;
}

/* ------------------------------------------------------------------ hotels */

function hotelForm(hotel = {}) {
  const fields = [
    fieldInput({ name: 'nameAr', label: t('admin.nameAr'), value: hotel.nameAr, required: true }),
    fieldInput({ name: 'nameEn', label: t('admin.nameEn'), value: hotel.nameEn, required: true }),
    fieldInput({ name: 'cityAr', label: t('admin.cityAr'), value: hotel.cityAr, required: true }),
    fieldInput({ name: 'cityEn', label: t('admin.cityEn'), value: hotel.cityEn, required: true }),
    fieldInput({ name: 'stars', label: t('common.stars'), type: 'number', value: hotel.stars ?? 4, min: 1, max: 5, required: true }),
    fieldInput({ name: 'rating', label: t('common.rating'), type: 'number', value: hotel.rating ?? 4.5, min: 0, max: 5, step: '0.1' }),
    fieldInput({ name: 'addressAr', label: t('admin.addressAr'), value: hotel.addressAr ?? '' }),
    fieldInput({ name: 'addressEn', label: t('admin.addressEn'), value: hotel.addressEn ?? '' }),
    fieldInput({ name: 'freeCancellationDays', label: t('admin.freeCancel'), type: 'number', value: hotel.freeCancellationDays ?? 2, min: 0 }),
    fieldInput({ name: 'cancellationFeePercent', label: t('admin.cancelFee'), type: 'number', value: hotel.cancellationFeePercent ?? 25, min: 0, max: 100 }),
    fieldInput({ name: 'image', label: t('admin.image'), options: IMAGES.map((i) => ({ value: i, label: i })), value: hotel.image || IMAGES[0] }),
    fieldInput({ name: 'slug', label: t('admin.slug'), value: hotel.slug ?? '' }),
    fieldInput({ name: 'descriptionAr', label: t('admin.descAr'), value: hotel.descriptionAr ?? '', textarea: true }),
    fieldInput({ name: 'descriptionEn', label: t('admin.descEn'), value: hotel.descriptionEn ?? '', textarea: true }),
  ];
  return fields;
}

async function hotelsSection() {
  const { hotels } = await api.get('/admin/hotels');
  const rows = hotels.map((h) => `
    <tr>
      <td><img src="${esc(h.image)}" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:8px" /></td>
      <td><strong>${esc(pick(h.nameAr, h.nameEn))}</strong><div class="small muted">${esc(h.slug)}</div></td>
      <td>${esc(pick(h.cityAr, h.cityEn))}</td>
      <td><span class="stars">${stars(h.stars)}</span></td>
      <td>${h.roomsCount}</td>
      <td>${Number(h.cancellationFeePercent)}% / ${h.freeCancellationDays}d</td>
      <td><span class="chip ${h.isActive ? 'ok' : 'bad'}">${esc(t(h.isActive ? 'common.active' : 'common.inactive'))}</span></td>
      <td>
        <div class="table-actions">
          <button class="btn btn-ghost btn-sm" data-edit="${h.id}">${esc(t('common.edit'))}</button>
          <button class="btn btn-danger btn-sm" data-del="${h.id}">${esc(t('common.delete'))}</button>
        </div>
      </td>
    </tr>`).join('');

  const openHotelForm = (hotel) => formModal({
    title: hotel ? t('admin.editHotel') : t('admin.newHotel'),
    fields: hotelForm(hotel || {}),
    onSubmit: async (data) => {
      const payload = { ...data };
      if (!payload.slug) payload.slug = (data.nameEn || data.nameAr).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (hotel) await api.patch(`/admin/hotels/${hotel.id}`, payload);
      else await api.post('/admin/hotels', payload);
    },
  });

  setTimeout(() => {
    document.getElementById('new-hotel')?.addEventListener('click', () => openHotelForm(null));
    document.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
      const hotel = hotels.find((x) => String(x.id) === btn.dataset.edit);
      if (hotel) openHotelForm(hotel);
    }));
    document.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm(t('admin.confirmDelete'))) return;
      try {
        const res = await api.del(`/admin/hotels/${btn.dataset.del}`);
        toast(res.deactivated ? res.message : t('admin.deleted'), 'ok');
        ctxRef.route();
      } catch (err) { toast(err.message, 'err'); }
    }));
  });

  return `
    <div class="toolbar">
      <span class="muted small">${hotels.length} ${esc(t('admin.hotelsCount'))}</span>
      <button class="btn btn-primary" id="new-hotel">+ ${esc(t('admin.newHotel'))}</button>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr>
        <th></th><th>${esc(t('common.name'))}</th><th>${esc(t('common.city'))}</th><th>${esc(t('common.stars'))}</th>
        <th>${esc(t('admin.rooms'))}</th><th>${esc(t('hotel.cancellation'))}</th><th>${esc(t('common.status'))}</th><th>${esc(t('common.actions'))}</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}


/* ------------------------------------------------------------------- rooms */

function roomForm(room, hotels) {
  return [
    fieldInput({
      name: 'hotelId', label: t('admin.hotel'), required: true,
      options: hotels.map((h) => ({ value: h.id, label: pick(h.nameAr, h.nameEn) })),
      value: room.hotelId ?? hotels[0]?.id,
    }),
    fieldInput({ name: 'nameAr', label: t('admin.nameAr'), value: room.nameAr, required: true }),
    fieldInput({ name: 'nameEn', label: t('admin.nameEn'), value: room.nameEn, required: true }),
    fieldInput({ name: 'pricePerNight', label: t('admin.pricePerNight'), type: 'number', value: room.pricePerNight ?? 2000, min: 1, required: true }),
    fieldInput({ name: 'capacity', label: t('admin.capacity'), type: 'number', value: room.capacity ?? 2, min: 1, required: true }),
    fieldInput({ name: 'totalRooms', label: t('admin.totalRooms'), type: 'number', value: room.totalRooms ?? 5, min: 1, required: true }),
    fieldInput({ name: 'beds', label: t('admin.beds'), value: room.beds ?? '' }),
    fieldInput({ name: 'image', label: t('admin.image'), options: IMAGES.map((i) => ({ value: i, label: i })), value: room.image || IMAGES[0] }),
    fieldInput({ name: 'descriptionAr', label: t('admin.descAr'), value: room.descriptionAr ?? '', textarea: true }),
    fieldInput({ name: 'descriptionEn', label: t('admin.descEn'), value: room.descriptionEn ?? '', textarea: true }),
  ];
}

async function roomsSection() {
  const [{ rooms }, { hotels }] = await Promise.all([api.get('/admin/rooms'), api.get('/admin/hotels')]);
  const rows = rooms.map((r) => `
    <tr>
      <td><img src="${esc(r.image)}" alt="" style="width:56px;height:40px;object-fit:cover;border-radius:8px" /></td>
      <td><strong>${esc(pick(r.nameAr, r.nameEn))}</strong></td>
      <td>${esc(pick(r.hotelNameAr, r.hotelNameEn))}</td>
      <td>${fmtMoney(r.pricePerNight)}</td>
      <td>${r.capacity}</td>
      <td>${r.totalRooms}</td>
      <td><span class="chip ${r.isActive ? 'ok' : 'bad'}">${esc(t(r.isActive ? 'common.active' : 'common.inactive'))}</span></td>
      <td><div class="table-actions">
        <button class="btn btn-ghost btn-sm" data-edit="${r.id}">${esc(t('common.edit'))}</button>
        <button class="btn btn-danger btn-sm" data-del="${r.id}">${esc(t('common.delete'))}</button>
      </div></td>
    </tr>`).join('');

  setTimeout(() => {
    const openForm = (room) => formModal({
      title: room ? t('admin.editRoom') : t('admin.newRoom'),
      fields: roomForm(room || {}, hotels),
      onSubmit: async (data) => {
        if (room) await api.patch(`/admin/rooms/${room.id}`, data);
        else await api.post('/admin/rooms', data);
      },
    });
    document.getElementById('new-room')?.addEventListener('click', () => openForm(null));
    document.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
      openForm(rooms.find((x) => String(x.id) === btn.dataset.edit));
    }));
    document.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm(t('admin.confirmDelete'))) return;
      try { await api.del(`/admin/rooms/${btn.dataset.del}`); toast(t('admin.deleted'), 'ok'); ctxRef.route(); } catch (err) { toast(err.message, 'err'); }
    }));
  });

  return `
    <div class="toolbar">
      <span class="muted small">${rooms.length} ${esc(t('admin.rooms'))}</span>
      <button class="btn btn-primary" id="new-room">+ ${esc(t('admin.newRoom'))}</button>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th></th><th>${esc(t('common.name'))}</th><th>${esc(t('admin.hotel'))}</th>
      <th>${esc(t('common.price'))}</th><th>${esc(t('admin.capacity'))}</th><th>${esc(t('admin.totalRooms'))}</th>
      <th>${esc(t('common.status'))}</th><th>${esc(t('common.actions'))}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

/* ------------------------------------------------------------------- tours */

function tourForm(tour = {}) {
  return [
    fieldInput({ name: 'nameAr', label: t('admin.nameAr'), value: tour.nameAr, required: true }),
    fieldInput({ name: 'nameEn', label: t('admin.nameEn'), value: tour.nameEn, required: true }),
    fieldInput({ name: 'destinationAr', label: `${t('tours.destination')} (ar)`, value: tour.destinationAr, required: true }),
    fieldInput({ name: 'destinationEn', label: `${t('tours.destination')} (en)`, value: tour.destinationEn, required: true }),
    fieldInput({ name: 'departureCityAr', label: `${t('tours.departure')} (ar)`, value: tour.departureCityAr ?? '' }),
    fieldInput({ name: 'departureCityEn', label: `${t('tours.departure')} (en)`, value: tour.departureCityEn ?? '' }),
    fieldInput({ name: 'durationDays', label: t('tours.duration'), type: 'number', value: tour.durationDays ?? 1, min: 1, required: true }),
    fieldInput({ name: 'pricePerPerson', label: t('admin.pricePerPerson'), type: 'number', value: tour.pricePerPerson ?? 1000, min: 1, required: true }),
    fieldInput({ name: 'freeCancellationDays', label: t('admin.freeCancel'), type: 'number', value: tour.freeCancellationDays ?? 3, min: 0 }),
    fieldInput({ name: 'cancellationFeePercent', label: t('admin.cancelFee'), type: 'number', value: tour.cancellationFeePercent ?? 30, min: 0, max: 100 }),
    fieldInput({ name: 'image', label: t('admin.image'), options: IMAGES.map((i) => ({ value: i, label: i })), value: tour.image || IMAGES[6] }),
    fieldInput({ name: 'slug', label: t('admin.slug'), value: tour.slug ?? '' }),
    fieldInput({ name: 'descriptionAr', label: t('admin.descAr'), value: tour.descriptionAr ?? '', textarea: true }),
    fieldInput({ name: 'descriptionEn', label: t('admin.descEn'), value: tour.descriptionEn ?? '', textarea: true }),
  ];
}

async function toursSection() {
  const { tours } = await api.get('/admin/tours');
  const rows = tours.map((x) => `
    <tr>
      <td><img src="${esc(x.image)}" alt="" style="width:64px;height:44px;object-fit:cover;border-radius:8px" /></td>
      <td><strong>${esc(pick(x.nameAr, x.nameEn))}</strong><div class="small muted">${esc(pick(x.destinationAr, x.destinationEn))}</div></td>
      <td>${x.durationDays} ${esc(t('common.days'))}</td>
      <td>${fmtMoney(x.pricePerPerson)}</td>
      <td>${esc(x.includes.map((i) => includeLabel(i)).join(' · '))}</td>
      <td><span class="chip ${x.isActive ? 'ok' : 'bad'}">${esc(t(x.isActive ? 'common.active' : 'common.inactive'))}</span></td>
      <td><div class="table-actions">
        <button class="btn btn-ghost btn-sm" data-edit="${x.id}">${esc(t('common.edit'))}</button>
        <button class="btn btn-danger btn-sm" data-del="${x.id}">${esc(t('common.delete'))}</button>
      </div></td>
    </tr>`).join('');

  setTimeout(() => {
    const openForm = (tour) => formModal({
      title: tour ? t('admin.editTour') : t('admin.newTour'),
      fields: tourForm(tour || {}),
      onSubmit: async (data) => {
        const payload = { ...data };
        if (!payload.slug) payload.slug = (data.nameEn || data.nameAr).toLowerCase().replace(/[^a-z0-9]+/g, '-');
        if (!tour) payload.includes = ['guide', 'transport', 'tickets'];
        if (tour) await api.patch(`/admin/tours/${tour.id}`, payload);
        else await api.post('/admin/tours', payload);
      },
    });
    document.getElementById('new-tour')?.addEventListener('click', () => openForm(null));
    document.querySelectorAll('[data-edit]').forEach((btn) => btn.addEventListener('click', () => {
      openForm(tours.find((x) => String(x.id) === btn.dataset.edit));
    }));
    document.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm(t('admin.confirmDelete'))) return;
      try { await api.del(`/admin/tours/${btn.dataset.del}`); toast(t('admin.deleted'), 'ok'); ctxRef.route(); } catch (err) { toast(err.message, 'err'); }
    }));
  });

  return `
    <div class="toolbar">
      <span class="muted small">${tours.length} ${esc(t('admin.tours'))}</span>
      <button class="btn btn-primary" id="new-tour">+ ${esc(t('admin.newTour'))}</button>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th></th><th>${esc(t('common.name'))}</th><th>${esc(t('tours.duration'))}</th>
      <th>${esc(t('admin.pricePerPerson'))}</th><th>${esc(t('tours.includes'))}</th><th>${esc(t('common.status'))}</th>
      <th>${esc(t('common.actions'))}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
}

/* --------------------------------------------------------------- schedules */

async function schedulesSection() {
  const [{ schedules }, { tours }] = await Promise.all([api.get('/admin/schedules'), api.get('/admin/tours')]);
  const rows = schedules.map((s) => `
    <tr>
      <td><strong>${esc(pick(s.tourNameAr, s.tourNameEn))}</strong></td>
      <td>${esc(fmtDate(s.startDate))}</td>
      <td>${esc(fmtDate(s.endDate))}</td>
      <td>${fmtMoney(s.price)}</td>
      <td>${s.capacity}</td>
      <td>${s.booked}</td>
      <td><span class="chip ${s.seatsLeft > 0 ? 'ok' : 'bad'}">${s.seatsLeft}</span></td>
      <td><button class="btn btn-danger btn-sm" data-del="${s.id}">${esc(t('common.delete'))}</button></td>
    </tr>`).join('');

  setTimeout(() => {
    document.getElementById('new-schedule')?.addEventListener('click', () => {
      formModal({
        title: t('admin.newSchedule'),
        fields: [
          fieldInput({
            name: 'tourId', label: t('admin.tour'), required: true,
            options: tours.map((x) => ({ value: x.id, label: pick(x.nameAr, x.nameEn) })),
            value: tours[0]?.id,
          }),
          fieldInput({ name: 'startDate', label: t('admin.startDate'), type: 'date', required: true }),
          fieldInput({ name: 'endDate', label: t('admin.endDate'), type: 'date', required: true }),
          fieldInput({ name: 'capacity', label: t('admin.seats'), type: 'number', value: 20, min: 1, required: true }),
          fieldInput({ name: 'price', label: `${t('admin.pricePerPerson')} (${t('common.optional')})`, type: 'number', min: 0 }),
        ],
        onSubmit: async (data) => { await api.post('/admin/schedules', data); },
      });
    });
    document.querySelectorAll('[data-del]').forEach((btn) => btn.addEventListener('click', async () => {
      if (!confirm(t('admin.confirmDelete'))) return;
      try { await api.del(`/admin/schedules/${btn.dataset.del}`); toast(t('admin.deleted'), 'ok'); ctxRef.route(); } catch (err) { toast(err.message, 'err'); }
    }));
  });

  return `
    <div class="toolbar">
      <span class="muted small">${schedules.length} ${esc(t('admin.schedules'))}</span>
      <button class="btn btn-primary" id="new-schedule">+ ${esc(t('admin.newSchedule'))}</button>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>${esc(t('admin.tour'))}</th><th>${esc(t('admin.startDate'))}</th><th>${esc(t('admin.endDate'))}</th>
      <th>${esc(t('common.price'))}</th><th>${esc(t('admin.seats'))}</th><th>${esc(t('admin.booked'))}</th>
      <th>${esc(t('admin.left'))}</th><th>${esc(t('common.actions'))}</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="8" class="center muted">${esc(t('common.noResults'))}</td></tr>`}</tbody></table></div>`;
}

/* --------------------------------------------------------------- customers */

async function customersSection() {
  const { customers } = await api.get('/admin/customers');
  const rows = customers.map((c) => `
    <tr>
      <td><strong>${esc(c.fullName)}</strong><div class="small muted">${esc(c.email)}</div></td>
      <td>${esc(c.phone || '—')}</td>
      <td>${c.bookingsCount}</td>
      <td>${fmtMoney(c.spent)}</td>
      <td>${esc(fmtDateTime(c.createdAt))}</td>
      <td><span class="chip ${c.isActive ? 'ok' : 'bad'}">${esc(t(c.isActive ? 'common.active' : 'common.inactive'))}</span></td>
      <td><button class="btn btn-ghost btn-sm" data-toggle="${c.id}" data-active="${c.isActive}">
        ${esc(t(c.isActive ? 'admin.deactivate' : 'admin.activate'))}</button></td>
    </tr>`).join('');

  setTimeout(() => {
    document.querySelectorAll('[data-toggle]').forEach((btn) => btn.addEventListener('click', async () => {
      try {
        await api.patch(`/admin/customers/${btn.dataset.toggle}`, { isActive: btn.dataset.active !== 'true' });
        toast(t('admin.saved'), 'ok');
        ctxRef.route();
      } catch (err) { toast(err.message, 'err'); }
    }));
  });

  return `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>${esc(t('common.customer'))}</th><th>${esc(t('common.phone'))}</th>
      <th>${esc(t('admin.bookingsCount'))}</th><th>${esc(t('admin.spent'))}</th><th>${esc(t('common.created'))}</th>
      <th>${esc(t('common.status'))}</th><th>${esc(t('common.actions'))}</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7" class="center muted">${esc(t('common.noResults'))}</td></tr>`}</tbody></table></div>`;
}

/* ---------------------------------------------------------------- bookings */

function statusSelect(type, b) {
  const opts = ['pending', 'confirmed', 'completed', 'cancelled']
    .map((s) => `<option value="${s}" ${b.status === s ? 'selected' : ''}>${esc(t(`status.${s}`))}</option>`).join('');
  return `<select data-bstatus data-type="${type}" data-id="${b.id}">${opts}</select>`;
}

function paySelect(type, b) {
  const opts = ['unpaid', 'deposit', 'paid', 'refunded']
    .map((s) => `<option value="${s}" ${b.paymentStatus === s ? 'selected' : ''}>${esc(t(`payment.${s}`))}</option>`).join('');
  return `<select data-bpay data-type="${type}" data-id="${b.id}">${opts}</select>`;
}

async function bookingsSection(query) {
  const status = query.get('status') || '';
  const { hotelBookings, tourBookings } = await api.get(`/admin/bookings${status ? `?status=${encodeURIComponent(status)}` : ''}`);

  const hotelRows = hotelBookings.map((b) => `
    <tr>
      <td><code>${esc(b.reference)}</code></td>
      <td><strong>${esc(pick(b.hotel.nameAr, b.hotel.nameEn))}</strong>
        <div class="small muted">${esc(pick(b.room.nameAr, b.room.nameEn))}</div></td>
      <td>${esc(b.customer?.name || '')}<div class="small muted">${esc(b.customer?.email || '')}</div></td>
      <td class="small">${esc(fmtDate(b.checkIn))} → ${esc(fmtDate(b.checkOut))}<div class="muted">${b.nights} ${esc(t('common.nights'))} · ${b.rooms} ${esc(t('common.rooms'))}</div></td>
      <td>${fmtMoney(b.total)}</td>
      <td>${statusSelect('hotel', b)}</td>
      <td>${paySelect('hotel', b)}</td>
    </tr>`).join('');

  const tourRows = tourBookings.map((b) => `
    <tr>
      <td><code>${esc(b.reference)}</code></td>
      <td><strong>${esc(pick(b.tour.nameAr, b.tour.nameEn))}</strong>
        <div class="small muted">${esc(pick(b.tour.destinationAr, b.tour.destinationEn))}</div></td>
      <td>${esc(b.customer?.name || '')}<div class="small muted">${esc(b.customer?.email || '')}</div></td>
      <td class="small">${esc(fmtDate(b.schedule.startDate))} → ${esc(fmtDate(b.schedule.endDate))}<div class="muted">${b.travellers} ${esc(t('common.travellers'))}</div></td>
      <td>${fmtMoney(b.total)}</td>
      <td>${statusSelect('tour', b)}</td>
      <td>${paySelect('tour', b)}</td>
    </tr>`).join('');

  setTimeout(() => {
    document.querySelectorAll('[data-bstatus]').forEach((sel) => sel.addEventListener('change', async () => {
      try {
        await api.patch(`/admin/bookings/${sel.dataset.type}/${sel.dataset.id}`, { status: sel.value });
        toast(t('admin.saved'), 'ok');
        ctxRef.route();
      } catch (err) { toast(err.message, 'err'); }
    }));
    document.querySelectorAll('[data-bpay]').forEach((sel) => sel.addEventListener('change', async () => {
      try {
        await api.patch(`/admin/bookings/${sel.dataset.type}/${sel.dataset.id}`, { paymentStatus: sel.value });
        toast(t('admin.saved'), 'ok');
        ctxRef.route();
      } catch (err) { toast(err.message, 'err'); }
    }));
  });

  const filter = `
    <div class="toolbar">
      <div class="flex">
        <a class="btn btn-sm ${status ? 'btn-ghost' : 'btn-dark'}" href="/admin/bookings">${esc(t('common.all'))}</a>
        ${['pending', 'confirmed', 'completed', 'cancelled'].map((s) => `<a class="btn btn-sm ${status === s ? 'btn-dark' : 'btn-ghost'}" href="/admin/bookings?status=${s}">${esc(t(`status.${s}`))}</a>`).join('')}
      </div>
    </div>`;

  return `${filter}
    <h3 class="mt-2">${esc(t('account.hotelBookings'))} (${hotelBookings.length})</h3>
    <div class="table-wrap mt-1"><table class="data">
      <thead><tr><th>${esc(t('common.reference'))}</th><th>${esc(t('common.hotel'))}</th><th>${esc(t('common.customer'))}</th>
      <th>${esc(t('common.date'))}</th><th>${esc(t('common.total'))}</th><th>${esc(t('common.status'))}</th><th>${esc(t('common.payment'))}</th></tr></thead>
      <tbody>${hotelRows || `<tr><td colspan="7" class="center muted">${esc(t('common.noResults'))}</td></tr>`}</tbody></table></div>
    <h3 class="mt-3">${esc(t('account.tourBookings'))} (${tourBookings.length})</h3>
    <div class="table-wrap mt-1"><table class="data">
      <thead><tr><th>${esc(t('common.reference'))}</th><th>${esc(t('common.tour'))}</th><th>${esc(t('common.customer'))}</th>
      <th>${esc(t('common.date'))}</th><th>${esc(t('common.total'))}</th><th>${esc(t('common.status'))}</th><th>${esc(t('common.payment'))}</th></tr></thead>
      <tbody>${tourRows || `<tr><td colspan="7" class="center muted">${esc(t('common.noResults'))}</td></tr>`}</tbody></table></div>`;
}

/* ---------------------------------------------------------------- payments */

async function paymentsSection() {
  const { payments, totals } = await api.get('/admin/payments');
  const rows = payments.map((p) => `
    <tr>
      <td><code>${esc(p.transactionRef || `#${p.id}`)}</code><div class="small muted">${esc(fmtDateTime(p.createdAt))}</div></td>
      <td><span class="chip info">${esc(t(p.bookingType === 'hotel' ? 'common.hotel' : 'common.tour'))}</span> ${esc(p.bookingReference || '')}</td>
      <td>${esc(p.customerName)}<div class="small muted">${esc(p.customerEmail)}</div></td>
      <td>${esc(pick(p.titleAr, p.titleEn) || '')}</td>
      <td><strong>${fmtMoney(p.amount)}</strong></td>
      <td>${esc(t(`method.${p.method}`))}</td>
      <td><span class="chip ${p.status === 'completed' ? 'ok' : p.status === 'refunded' ? 'info' : p.status === 'failed' ? 'bad' : 'warn'}">${esc(t(`payment.${p.status}`))}</span></td>
      <td><span class="chip ${p.bookingPaymentStatus === 'paid' ? 'ok' : p.bookingPaymentStatus === 'refunded' ? 'info' : 'bad'}">${esc(t(`payment.${p.bookingPaymentStatus}`))}</span></td>
    </tr>`).join('');

  return `
    <div class="stat-grid">
      <div class="stat"><div class="k">${esc(t('admin.collected'))}</div><div class="v">${fmtMoney(totals.collected)}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.refunded'))}</div><div class="v">${fmtMoney(totals.refunded)}</div></div>
      <div class="stat"><div class="k">${esc(t('admin.paymentsCount'))}</div><div class="v">${totals.count}</div></div>
    </div>
    <div class="table-wrap"><table class="data">
      <thead><tr><th>${esc(t('admin.transaction'))}</th><th>${esc(t('common.reference'))}</th><th>${esc(t('common.customer'))}</th>
      <th>${esc(t('admin.title_col'))}</th><th>${esc(t('common.total'))}</th><th>${esc(t('booking.paymentMethod'))}</th>
      <th>${esc(t('admin.txStatus'))}</th><th>${esc(t('admin.bookingPay'))}</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="8" class="center muted">${esc(t('common.noResults'))}</td></tr>`}</tbody></table></div>`;
}

/* ------------------------------------------------------------------ export */

export async function renderAdmin(section, query, ctx) {
  ctxRef = ctx;
  const main = document.getElementById('main');
  main.innerHTML = `<div class="loading-block">${esc(t('common.loading'))}</div>`;
  let content = '';
  switch (section) {
    case '': content = await dashboard(); break;
    case 'hotels': content = await hotelsSection(); break;
    case 'rooms': content = await roomsSection(); break;
    case 'tours': content = await toursSection(); break;
    case 'schedules': content = await schedulesSection(); break;
    case 'customers': content = await customersSection(); break;
    case 'bookings': content = await bookingsSection(query); break;
    case 'payments': content = await paymentsSection(); break;
    default:
      content = `<div class="empty"><h3>404</h3></div>`;
  }
  main.innerHTML = shell(section, content);
}
