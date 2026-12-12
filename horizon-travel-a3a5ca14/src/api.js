/** All HTTP routes. Mounted at /api by server.js and api/index.js. */
import express from 'express';
import crypto from 'node:crypto';
import { q, one, scalar, withTx, dbKind } from './db.js';
import {
  hashPassword, verifyPassword, createSession, destroySession, setSessionCookie,
  clearSessionCookie, loadUser, requireAuth, requireAdmin, publicUser, loginThrottle,
} from './auth.js';
import {
  HttpError, bad, notFound, conflict, forbidden, str, int, num, bool, email, isoDate,
  todayIso, nightsBetween, daysUntil, reference, parseJsonArray, money, asyncHandler,
} from './util.js';

const router = express.Router();

/* ------------------------------------------------------------------ */
/* mappers                                                             */
/* ------------------------------------------------------------------ */

const mapHotel = (r) => ({
  id: r.id,
  slug: r.slug,
  nameAr: r.name_ar,
  nameEn: r.name_en,
  cityAr: r.city_ar,
  cityEn: r.city_en,
  countryAr: r.country_ar,
  countryEn: r.country_en,
  addressAr: r.address_ar,
  addressEn: r.address_en,
  stars: Number(r.stars),
  descriptionAr: r.description_ar,
  descriptionEn: r.description_en,
  image: r.image_url,
  amenities: parseJsonArray(r.amenities),
  rating: Number(r.rating),
  freeCancellationDays: Number(r.free_cancellation_days),
  cancellationFeePercent: Number(r.cancellation_fee_percent),
  isActive: r.is_active,
  minPrice: r.min_price === undefined || r.min_price === null ? null : Number(r.min_price),
  roomsCount: r.rooms_count === undefined || r.rooms_count === null ? null : Number(r.rooms_count),
});

const mapRoom = (r) => ({
  id: r.id,
  hotelId: r.hotel_id,
  nameAr: r.name_ar,
  nameEn: r.name_en,
  descriptionAr: r.description_ar,
  descriptionEn: r.description_en,
  capacity: Number(r.capacity),
  beds: r.beds,
  pricePerNight: Number(r.price_per_night),
  totalRooms: Number(r.total_rooms),
  image: r.image_url,
  isActive: r.is_active,
  availableRooms: r.available_rooms === undefined || r.available_rooms === null ? null : Number(r.available_rooms),
});

const mapTour = (r) => ({
  id: r.id,
  slug: r.slug,
  nameAr: r.name_ar,
  nameEn: r.name_en,
  destinationAr: r.destination_ar,
  destinationEn: r.destination_en,
  departureCityAr: r.departure_city_ar,
  departureCityEn: r.departure_city_en,
  descriptionAr: r.description_ar,
  descriptionEn: r.description_en,
  durationDays: Number(r.duration_days),
  pricePerPerson: Number(r.price_per_person),
  image: r.image_url,
  includes: parseJsonArray(r.includes),
  freeCancellationDays: Number(r.free_cancellation_days),
  cancellationFeePercent: Number(r.cancellation_fee_percent),
  isActive: r.is_active,
  nextDate: r.next_date ?? null,
  seatsLeft: r.seats_left === undefined || r.seats_left === null ? null : Number(r.seats_left),
});

const mapSchedule = (r) => ({
  id: r.id,
  tourId: r.tour_id,
  startDate: r.start_date,
  endDate: r.end_date,
  capacity: Number(r.capacity),
  price: Number(r.price_override ?? r.price_per_person ?? 0),
  isActive: r.is_active,
  seatsLeft: r.seats_left === undefined || r.seats_left === null ? null : Number(r.seats_left),
});

const mapHotelBooking = (r) => ({
  id: r.id,
  type: 'hotel',
  reference: r.reference,
  userId: r.user_id,
  status: r.status,
  paymentStatus: r.payment_status,
  paymentMethod: r.payment_method,
  total: Number(r.total_amount),
  createdAt: r.created_at,
  cancelledAt: r.cancelled_at,
  checkIn: r.check_in,
  checkOut: r.check_out,
  nights: Number(r.nights),
  rooms: Number(r.rooms),
  guests: Number(r.guests),
  guestName: r.guest_name,
  guestPhone: r.guest_phone,
  notes: r.notes,
  freeCancellationDays: Number(r.free_cancellation_days),
  cancellationFeePercent: Number(r.cancellation_fee_percent),
  cancellationFee: Number(r.cancellation_fee),
  hotel: {
    id: r.hotel_id,
    nameAr: r.hotel_name_ar,
    nameEn: r.hotel_name_en,
    cityAr: r.city_ar,
    cityEn: r.city_en,
    image: r.hotel_image,
    stars: Number(r.stars ?? 4),
  },
  room: {
    id: r.room_type_id,
    nameAr: r.room_name_ar,
    nameEn: r.room_name_en,
    pricePerNight: Number(r.price_per_night ?? 0),
  },
  customer: r.user_full_name ? { id: r.user_id, name: r.user_full_name, email: r.user_email } : undefined,
});

const mapTourBooking = (r) => ({
  id: r.id,
  type: 'tour',
  reference: r.reference,
  userId: r.user_id,
  status: r.status,
  paymentStatus: r.payment_status,
  paymentMethod: r.payment_method,
  total: Number(r.total_amount),
  createdAt: r.created_at,
  cancelledAt: r.cancelled_at,
  travellers: Number(r.travellers),
  contactName: r.contact_name,
  contactPhone: r.contact_phone,
  notes: r.notes,
  freeCancellationDays: Number(r.free_cancellation_days),
  cancellationFeePercent: Number(r.cancellation_fee_percent),
  cancellationFee: Number(r.cancellation_fee),
  tour: {
    id: r.tour_id,
    nameAr: r.tour_name_ar,
    nameEn: r.tour_name_en,
    destinationAr: r.destination_ar,
    destinationEn: r.destination_en,
    image: r.tour_image,
    durationDays: Number(r.duration_days ?? 1),
  },
  schedule: { id: r.schedule_id, startDate: r.start_date, endDate: r.end_date },
  customer: r.user_full_name ? { id: r.user_id, name: r.user_full_name, email: r.user_email } : undefined,
});

/* ------------------------------------------------------------------ */
/* health                                                              */
/* ------------------------------------------------------------------ */

router.get('/health', asyncHandler(async (req, res) => {
  const hotels = await scalar('SELECT count(*)::int AS c FROM hotels');
  res.json({ ok: true, db: await dbKind(), hotels });
}));

/* ------------------------------------------------------------------ */
/* auth                                                                */
/* ------------------------------------------------------------------ */

router.post('/auth/register', asyncHandler(async (req, res) => {
  const fullName = str(req.body?.fullName ?? req.body?.name, { field: 'الاسم', max: 120 });
  const mail = email(req.body?.email);
  const password = str(req.body?.password, { field: 'كلمة المرور', min: 6, max: 100 });
  const phone = str(req.body?.phone, { field: 'الموبايل', max: 30, required: false });

  const exists = await one('SELECT id FROM users WHERE lower(email) = lower($1)', [mail]);
  if (exists) throw conflict('البريد الإلكتروني مستخدم بالفعل / Email already registered');

  const row = await one(
    `INSERT INTO users (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, 'customer') RETURNING *`,
    [fullName, mail, phone, hashPassword(password)],
  );
  const token = await createSession(row.id);
  setSessionCookie(res, token);
  res.status(201).json({ user: publicUser(row) });
}));

router.post('/auth/login', loginThrottle, asyncHandler(async (req, res) => {
  const mail = email(req.body?.email);
  const password = str(req.body?.password, { field: 'كلمة المرور' });
  const row = await one('SELECT * FROM users WHERE lower(email) = lower($1)', [mail]);
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new HttpError(401, 'البريد أو كلمة المرور غير صحيحة / Wrong email or password', 'bad_credentials');
  }
  if (!row.is_active) throw forbidden('الحساب موقوف / This account is disabled');
  const token = await createSession(row.id);
  setSessionCookie(res, token);
  res.json({ user: publicUser(row) });
}));

router.post('/auth/logout', asyncHandler(async (req, res) => {
  await destroySession(req.sessionToken);
  clearSessionCookie(res);
  res.json({ ok: true });
}));

router.get('/auth/me', asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
}));

router.patch('/auth/me', requireAuth, asyncHandler(async (req, res) => {
  const locale = req.body?.locale === 'en' ? 'en' : req.body?.locale === 'ar' ? 'ar' : null;
  const fullName = req.body?.fullName ? str(req.body.fullName, { field: 'الاسم', max: 120 }) : null;
  const phone = req.body?.phone !== undefined ? str(req.body.phone, { field: 'الموبايل', max: 30, required: false }) : null;
  const row = await one(
    `UPDATE users SET locale = COALESCE($2, locale), full_name = COALESCE($3, full_name), phone = COALESCE($4, phone)
      WHERE id = $1 RETURNING *`,
    [req.user.id, locale, fullName, phone],
  );
  res.json({ user: publicUser(row) });
}));

/* ------------------------------------------------------------------ */
/* public catalogue                                                    */
/* ------------------------------------------------------------------ */

router.get('/catalog', asyncHandler(async (req, res) => {
  const cities = await q(
    `SELECT DISTINCT city_ar, city_en FROM hotels WHERE is_active = true ORDER BY city_en`,
  );
  const amenities = await q(
    `SELECT DISTINCT amenities FROM hotels WHERE is_active = true`,
  );
  const keys = new Set();
  amenities.forEach((r) => parseJsonArray(r.amenities).forEach((k) => keys.add(k)));
  res.json({
    cities: cities.map((c) => ({ ar: c.city_ar, en: c.city_en })),
    amenities: [...keys],
    today: todayIso(),
  });
}));

router.get('/hotels', asyncHandler(async (req, res) => {
  const city = req.query.city ? String(req.query.city) : null;
  const search = req.query.q ? String(req.query.q).trim() : null;
  const guests = req.query.guests ? int(req.query.guests, { field: 'guests', min: 1, max: 20, required: false }) : null;
  const maxPrice = req.query.maxPrice ? num(req.query.maxPrice, { field: 'maxPrice', min: 0, required: false }) : null;
  const stars = req.query.stars ? int(req.query.stars, { field: 'stars', min: 1, max: 5, required: false }) : null;
  const sort = ['price_asc', 'price_desc', 'rating'].includes(String(req.query.sort)) ? String(req.query.sort) : 'rating';

  const params = [];
  const where = ['h.is_active = true'];
  if (city) { params.push(city); where.push(`(h.city_en = $${params.length} OR h.city_ar = $${params.length})`); }
  if (search) {
    params.push(`%${search}%`);
    where.push(`(h.name_ar ILIKE $${params.length} OR h.name_en ILIKE $${params.length} OR h.city_ar ILIKE $${params.length} OR h.city_en ILIKE $${params.length})`);
  }
  if (stars) { params.push(stars); where.push(`h.stars = $${params.length}`); }
  if (guests) { params.push(guests); where.push(`EXISTS (SELECT 1 FROM room_types rt WHERE rt.hotel_id = h.id AND rt.is_active = true AND rt.capacity >= $${params.length})`); }
  if (maxPrice) {
    params.push(maxPrice);
    where.push(`EXISTS (SELECT 1 FROM room_types rt WHERE rt.hotel_id = h.id AND rt.is_active = true AND rt.price_per_night <= $${params.length})`);
  }
  const orderBy = sort === 'price_asc' ? 'min_price ASC NULLS LAST'
    : sort === 'price_desc' ? 'min_price DESC NULLS LAST'
      : 'h.rating DESC, h.stars DESC';

  const rows = await q(
    `SELECT h.*,
            (SELECT min(rt.price_per_night)::float8 FROM room_types rt WHERE rt.hotel_id = h.id AND rt.is_active = true) AS min_price,
            (SELECT count(*)::int FROM room_types rt WHERE rt.hotel_id = h.id AND rt.is_active = true) AS rooms_count
       FROM hotels h
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderBy}`,
    params,
  );
  res.json({ hotels: rows.map(mapHotel) });
}));

router.get('/hotels/:id', asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const row = await one('SELECT * FROM hotels WHERE id = $1', [id]);
  if (!row || !row.is_active) throw notFound('الفندق غير موجود / Hotel not found');

  const checkIn = req.query.check_in ? isoDate(req.query.check_in, { field: 'check_in' }) : null;
  const checkOut = req.query.check_out ? isoDate(req.query.check_out, { field: 'check_out' }) : null;

  const rooms = await q(
    `SELECT rt.*,
            (SELECT COALESCE(sum(b.rooms), 0)::int FROM hotel_bookings b
              WHERE b.room_type_id = rt.id AND b.status IN ('pending','confirmed')
                AND ($2::date IS NULL OR (b.check_in < $3::date AND b.check_out > $2::date))) AS booked
       FROM room_types rt
      WHERE rt.hotel_id = $1 AND rt.is_active = true
      ORDER BY rt.price_per_night ASC`,
    [id, checkIn, checkOut],
  );

  res.json({
    hotel: mapHotel(row),
    rooms: rooms.map((r) => {
      const booked = Number(r.booked || 0);
      return {
        ...mapRoom(r),
        availableRooms: checkIn && checkOut ? Math.max(0, Number(r.total_rooms) - booked) : Number(r.total_rooms),
        bookedRooms: booked,
      };
    }),
  });
}));

router.get('/tours', asyncHandler(async (req, res) => {
  const search = req.query.q ? String(req.query.q).trim() : null;
  const params = [];
  const where = ['t.is_active = true'];
  if (search) {
    params.push(`%${search}%`);
    where.push(`(t.name_ar ILIKE $${params.length} OR t.name_en ILIKE $${params.length} OR t.destination_ar ILIKE $${params.length} OR t.destination_en ILIKE $${params.length})`);
  }
  const rows = await q(
    `SELECT t.*,
            (SELECT min(s.start_date)::text FROM tour_schedules s
              WHERE s.tour_id = t.id AND s.is_active = true AND s.start_date >= CURRENT_DATE) AS next_date
       FROM tours t
      WHERE ${where.join(' AND ')}
      ORDER BY t.price_per_person ASC`,
    params,
  );
  res.json({ tours: rows.map(mapTour) });
}));

router.get('/tours/:id', asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const row = await one('SELECT * FROM tours WHERE id = $1', [id]);
  if (!row || !row.is_active) throw notFound('الرحلة غير موجودة / Tour not found');
  const schedules = await q(
    `SELECT s.*, s.price_override::float8 AS price_override, t.price_per_person,
            (SELECT COALESCE(sum(b.travellers), 0)::int FROM tour_bookings b
              WHERE b.schedule_id = s.id AND b.status IN ('pending','confirmed')) AS booked
       FROM tour_schedules s JOIN tours t ON t.id = s.tour_id
      WHERE s.tour_id = $1 AND s.is_active = true AND s.start_date >= CURRENT_DATE
      ORDER BY s.start_date ASC`,
    [id],
  );
  res.json({
    tour: mapTour(row),
    schedules: schedules.map((s) => ({
      ...mapSchedule(s),
      seatsLeft: Math.max(0, Number(s.capacity) - Number(s.booked || 0)),
    })),
  });
}));

/* ------------------------------------------------------------------ */
/* customer bookings                                                   */
/* ------------------------------------------------------------------ */

const PAYMENT_METHODS = ['card', 'cash', 'bank_transfer', 'online'];

function paymentPlan(method) {
  if (method === 'cash') return { paymentStatus: 'unpaid', recordStatus: 'pending', ratio: 0 };
  return { paymentStatus: 'paid', recordStatus: 'completed', ratio: 1 };
}

router.post('/bookings/hotel', requireAuth, asyncHandler(async (req, res) => {
  const roomId = int(req.body?.roomTypeId, { field: 'roomTypeId', min: 1 });
  const checkIn = isoDate(req.body?.checkIn, { field: 'checkIn' });
  const checkOut = isoDate(req.body?.checkOut, { field: 'checkOut' });
  const rooms = int(req.body?.rooms ?? 1, { field: 'rooms', min: 1, max: 10 });
  const guests = int(req.body?.guests ?? 1, { field: 'guests', min: 1, max: 40 });
  const method = PAYMENT_METHODS.includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'cash';
  const guestName = str(req.body?.guestName ?? req.user.full_name, { field: 'اسم الضيف', max: 120 });
  const guestPhone = str(req.body?.guestPhone ?? req.user.phone, { field: 'رقم الموبايل', max: 30, required: false });
  const notes = str(req.body?.notes, { field: 'ملاحظات', max: 500, required: false });

  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) throw bad('تاريخ المغادرة لازم يكون بعد الوصول / Check-out must be after check-in');
  if (daysUntil(checkIn) < 0) throw bad('تاريخ الوصول قديم / Check-in date is in the past');

  const room = await one(
    `SELECT rt.*, h.free_cancellation_days, h.cancellation_fee_percent, h.is_active AS hotel_active, h.name_ar AS hotel_name_ar, h.name_en AS hotel_name_en
       FROM room_types rt JOIN hotels h ON h.id = rt.hotel_id
      WHERE rt.id = $1`,
    [roomId],
  );
  if (!room || !room.is_active || !room.hotel_active) throw notFound('نوع الغرفة غير متاح / Room type not available');
  if (guests > room.capacity * rooms) throw bad('عدد الضيوف أكبر من سعة الغرفة / Guests exceed room capacity');

  const booking = await withTx(async (tx) => {
    const booked = await tx.q(
      `SELECT COALESCE(sum(rooms), 0)::int AS booked FROM hotel_bookings
        WHERE room_type_id = $1 AND status IN ('pending','confirmed')
          AND check_in < $3::date AND check_out > $2::date`,
      [roomId, checkIn, checkOut],
    );
    const used = Number(booked[0]?.booked || 0);
    if (used + rooms > Number(room.total_rooms)) {
      throw conflict('مفيش غرف كافية في التواريخ دي / Not enough rooms for these dates', { available: Math.max(0, Number(room.total_rooms) - used) });
    }
    const total = money(Number(room.price_per_night) * nights * rooms);
    const plan = paymentPlan(method);
    let row;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const inserted = await tx.q(
          `INSERT INTO hotel_bookings
             (reference, user_id, hotel_id, room_type_id, check_in, check_out, nights, rooms, guests,
              total_amount, status, payment_status, payment_method, guest_name, guest_phone, notes,
              free_cancellation_days, cancellation_fee_percent)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',$11,$12,$13,$14,$15,$16,$17)
           RETURNING *`,
          [reference('HB'), req.user.id, room.hotel_id, roomId, checkIn, checkOut, nights, rooms, guests,
            total, plan.paymentStatus, method, guestName, guestPhone, notes,
            Number(room.free_cancellation_days), Number(room.cancellation_fee_percent)],
        );
        row = inserted[0];
        break;
      } catch (err) {
        if (!/duplicate key/i.test(String(err.message))) throw err;
      }
    }
    if (!row) throw new HttpError(500, 'Could not create booking reference');
    if (plan.ratio > 0) {
      await tx.q(
        `INSERT INTO payments (booking_type, hotel_booking_id, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ('hotel', $1, $2, $3, $4, $5, now(), $6, $7)`,
        [row.id, total, method, plan.recordStatus, `PAY-${row.reference}`, req.user.id, 'دفع عند الحجز / paid at booking'],
      );
    }
    return row;
  });

  const full = await loadHotelBooking(booking.id);
  res.status(201).json({ booking: mapHotelBooking(full) });
}));

router.post('/bookings/tour', requireAuth, asyncHandler(async (req, res) => {
  const scheduleId = int(req.body?.scheduleId, { field: 'scheduleId', min: 1 });
  const travellers = int(req.body?.travellers ?? 1, { field: 'عدد المسافرين', min: 1, max: 30 });
  const method = PAYMENT_METHODS.includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'cash';
  const contactName = str(req.body?.contactName ?? req.user.full_name, { field: 'اسم المسؤول', max: 120 });
  const contactPhone = str(req.body?.contactPhone ?? req.user.phone, { field: 'رقم الموبايل', max: 30, required: false });
  const notes = str(req.body?.notes, { field: 'ملاحظات', max: 500, required: false });

  const sched = await one(
    `SELECT s.*, t.price_per_person, t.free_cancellation_days, t.cancellation_fee_percent, t.is_active AS tour_active
       FROM tour_schedules s JOIN tours t ON t.id = s.tour_id
      WHERE s.id = $1`,
    [scheduleId],
  );
  if (!sched || !sched.is_active || !sched.tour_active) throw notFound('الموعد غير متاح / Schedule not available');
  if (String(sched.start_date) < todayIso()) throw bad('الموعد فات / This departure date has passed');

  const booking = await withTx(async (tx) => {
    const used = await tx.q(
      `SELECT COALESCE(sum(travellers), 0)::int AS used FROM tour_bookings
        WHERE schedule_id = $1 AND status IN ('pending','confirmed')`,
      [scheduleId],
    );
    const seats = Number(used[0]?.used || 0);
    if (seats + travellers > Number(sched.capacity)) {
      throw conflict('الأماكن المتاحة مش كافية / Not enough seats left', { seatsLeft: Math.max(0, Number(sched.capacity) - seats) });
    }
    const unit = Number(sched.price_override ?? sched.price_per_person);
    const total = money(unit * travellers);
    const plan = paymentPlan(method);
    let row;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const inserted = await tx.q(
          `INSERT INTO tour_bookings
             (reference, user_id, tour_id, schedule_id, travellers, total_amount, status, payment_status,
              payment_method, contact_name, contact_phone, notes, free_cancellation_days, cancellation_fee_percent)
           VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9,$10,$11,$12,$13)
           RETURNING *`,
          [reference('TB'), req.user.id, sched.tour_id, scheduleId, travellers, total, plan.paymentStatus,
            method, contactName, contactPhone, notes,
            Number(sched.free_cancellation_days), Number(sched.cancellation_fee_percent)],
        );
        row = inserted[0];
        break;
      } catch (err) {
        if (!/duplicate key/i.test(err.message)) throw err;
      }
    }
    if (!row) throw new HttpError(500, 'Could not create booking reference');
    if (plan.ratio > 0) {
      await tx.q(
        `INSERT INTO payments (booking_type, tour_booking_id, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ('tour', $1, $2, $3, $4, $5, now(), $6, $7)`,
        [row.id, total, method, plan.recordStatus, `PAY-${row.reference}`, req.user.id, 'دفع عند الحجز / paid at booking'],
      );
    }
    return row;
  });

  const full = await loadTourBooking(booking.id);
  res.status(201).json({ booking: mapTourBooking(full) });
}));

async function loadHotelBooking(id) {
  return one(
    `SELECT b.*, h.name_ar AS hotel_name_ar, h.name_en AS hotel_name_en, h.city_ar, h.city_en, h.image_url AS hotel_image, h.stars,
            rt.name_ar AS room_name_ar, rt.name_en AS room_name_en, rt.price_per_night,
            u.full_name AS user_full_name, u.email AS user_email,
            b.check_in::text AS check_in, b.check_out::text AS check_out
       FROM hotel_bookings b
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
       JOIN users u ON u.id = b.user_id
      WHERE b.id = $1`,
    [id],
  );
}

async function loadTourBooking(id) {
  return one(
    `SELECT b.*, t.name_ar AS tour_name_ar, t.name_en AS tour_name_en, t.destination_ar, t.destination_en,
            t.image_url AS tour_image, t.duration_days,
            s.start_date::text AS start_date, s.end_date::text AS end_date,
            u.full_name AS user_full_name, u.email AS user_email
       FROM tour_bookings b
       JOIN tours t ON t.id = b.tour_id
       JOIN tour_schedules s ON s.id = b.schedule_id
       JOIN users u ON u.id = b.user_id
      WHERE b.id = $1`,
    [id],
  );
}

router.get('/me/bookings', requireAuth, asyncHandler(async (req, res) => {
  const hotelRows = await q(
    `SELECT b.*, h.name_ar AS hotel_name_ar, h.name_en AS hotel_name_en, h.city_ar, h.city_en, h.image_url AS hotel_image, h.stars,
            rt.name_ar AS room_name_ar, rt.name_en AS room_name_en, rt.price_per_night,
            b.check_in::text AS check_in, b.check_out::text AS check_out
       FROM hotel_bookings b
       JOIN hotels h ON h.id = b.hotel_id
       JOIN room_types rt ON rt.id = b.room_type_id
      WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
    [req.user.id],
  );
  const tourRows = await q(
    `SELECT b.*, t.name_ar AS tour_name_ar, t.name_en AS tour_name_en, t.destination_ar, t.destination_en,
            t.image_url AS tour_image, t.duration_days,
            s.start_date::text AS start_date, s.end_date::text AS end_date
       FROM tour_bookings b
       JOIN tours t ON t.id = b.tour_id
       JOIN tour_schedules s ON s.id = b.schedule_id
      WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
    [req.user.id],
  );
  res.json({
    hotelBookings: hotelRows.map(mapHotelBooking),
    tourBookings: tourRows.map(mapTourBooking),
  });
}));

function cancellationQuote(booking) {
  const startDate = booking.check_in ?? booking.start_date;
  const lead = daysUntil(String(startDate).slice(0, 10));
  const freeDays = Number(booking.free_cancellation_days);
  const percent = Number(booking.cancellation_fee_percent);
  const total = Number(booking.total_amount);
  if (lead >= freeDays) return { fee: 0, refund: total, free: true, lead, freeDays, percent };
  const fee = money((total * percent) / 100);
  return { fee, refund: money(total - fee), free: false, lead, freeDays, percent };
}

router.post('/bookings/:type/:id/cancel', requireAuth, asyncHandler(async (req, res) => {
  const type = req.params.type === 'tour' ? 'tour' : 'hotel';
  const id = int(req.params.id, { field: 'id', min: 1 });
  const table = type === 'hotel' ? 'hotel_bookings' : 'tour_bookings';
  const booking = await one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  if (!booking) throw notFound('الحجز غير موجود / Booking not found');
  if (booking.user_id !== req.user.id && req.user.role !== 'admin') throw forbidden('مش حجزك / Not your booking');
  if (booking.status === 'cancelled') throw conflict('الحجز ملغي بالفعل / Booking already cancelled');
  if (booking.status === 'completed') throw conflict('الحجز مكتمل / Booking already completed');

  const quote = cancellationQuote(booking);
  await withTx(async (tx) => {
    await tx.q(
      `UPDATE ${table} SET status = 'cancelled', cancelled_at = now(), cancellation_fee = $2 WHERE id = $1`,
      [id, quote.fee],
    );
    if (booking.payment_status === 'paid' || booking.payment_status === 'deposit') {
      await tx.q(`UPDATE ${table} SET payment_status = 'refunded' WHERE id = $1`, [id]);
      await tx.q(
        `INSERT INTO payments (booking_type, ${type === 'hotel' ? 'hotel_booking_id' : 'tour_booking_id'}, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ($1, $2, $3, $4, 'refunded', $5, now(), $6, $7)`,
        [type, id, quote.refund, booking.payment_method || 'card', `REF-${booking.reference}`, req.user.id,
          quote.fee > 0 ? `استرداد بعد خصم رسوم الإلغاء / refund minus cancellation fee` : 'استرداد كامل / full refund'],
      );
    }
  });

  const fresh = type === 'hotel' ? await loadHotelBooking(id) : await loadTourBooking(id);
  res.json({ booking: type === 'hotel' ? mapHotelBooking(fresh) : mapTourBooking(fresh), quote });
}));

router.post('/bookings/:type/:id/payment', requireAuth, asyncHandler(async (req, res) => {
  const type = req.params.type === 'tour' ? 'tour' : 'hotel';
  const id = int(req.params.id, { field: 'id', min: 1 });
  const method = PAYMENT_METHODS.includes(req.body?.paymentMethod) ? req.body.paymentMethod : 'card';
  const table = type === 'hotel' ? 'hotel_bookings' : 'tour_bookings';
  const booking = await one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  if (!booking) throw notFound('الحجز غير موجود / Booking not found');
  if (booking.user_id !== req.user.id) throw forbidden('مش حجزك / Not your booking');
  if (booking.status === 'cancelled') throw conflict('الحجز ملغي / Booking is cancelled');
  if (booking.payment_status === 'paid') throw conflict('الحجز مدفوع بالفعل / Already paid');

  await withTx(async (tx) => {
    await tx.q(`UPDATE ${table} SET payment_status = 'paid', payment_method = $2 WHERE id = $1`, [id, method]);
    await tx.q(
      `INSERT INTO payments (booking_type, ${type === 'hotel' ? 'hotel_booking_id' : 'tour_booking_id'}, amount, method, status, transaction_ref, paid_at, created_by, note)
       VALUES ($1, $2, $3, $4, 'completed', $5, now(), $6, $7)`,
      [type, id, Number(booking.total_amount), method, `PAY-${booking.reference}`, req.user.id, 'دفع من حساب العميل / paid by customer'],
    );
  });

  const fresh = type === 'hotel' ? await loadHotelBooking(id) : await loadTourBooking(id);
  res.json({ booking: type === 'hotel' ? mapHotelBooking(fresh) : mapTourBooking(fresh) });
}));

/* ------------------------------------------------------------------ */
/* admin                                                               */
/* ------------------------------------------------------------------ */

router.get('/admin/stats', requireAdmin, asyncHandler(async (req, res) => {
  const [customers, hotels, tours, bookings, revenue, pending, recent] = await Promise.all([
    scalar(`SELECT count(*)::int AS c FROM users WHERE role = 'customer'`),
    scalar('SELECT count(*)::int AS c FROM hotels WHERE is_active = true'),
    scalar('SELECT count(*)::int AS c FROM tours WHERE is_active = true'),
    scalar(`SELECT count(*)::int AS c FROM (
              SELECT id FROM hotel_bookings UNION ALL SELECT id FROM tour_bookings) x`),
    scalar(`SELECT COALESCE(sum(amount), 0)::float8 AS s FROM payments WHERE status = 'completed'`),
    scalar(`SELECT count(*)::int AS c FROM (
              SELECT id FROM hotel_bookings WHERE status = 'pending'
              UNION ALL SELECT id FROM tour_bookings WHERE status = 'pending') x`),
    q(`SELECT 'hotel' AS type, b.id, b.reference, b.status, b.payment_status, b.total_amount::float8 AS total, b.created_at,
              u.full_name AS customer, h.name_ar AS title_ar, h.name_en AS title_en
         FROM hotel_bookings b JOIN users u ON u.id = b.user_id JOIN hotels h ON h.id = b.hotel_id
        UNION ALL
       SELECT 'tour' AS type, b.id, b.reference, b.status, b.payment_status, b.total_amount::float8 AS total, b.created_at,
              u.full_name AS customer, t.name_ar AS title_ar, t.name_en AS title_en
         FROM tour_bookings b JOIN users u ON u.id = b.user_id JOIN tours t ON t.id = b.tour_id
        ORDER BY created_at DESC LIMIT 8`),
  ]);
  res.json({
    stats: {
      customers, hotels, tours, bookings,
      revenue: Number(revenue || 0),
      pendingBookings: pending,
    },
    recent: recent.map((r) => ({
      type: r.type, id: r.id, reference: r.reference, status: r.status, paymentStatus: r.payment_status,
      total: Number(r.total), createdAt: r.created_at, customer: r.customer, titleAr: r.title_ar, titleEn: r.title_en,
    })),
  });
}));

/* ---- hotels CRUD ---- */
function hotelPayload(body) {
  return {
    slug: str(body.slug, { field: 'slug', max: 120 }).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    name_ar: str(body.nameAr, { field: 'الاسم بالعربي', max: 160 }),
    name_en: str(body.nameEn, { field: 'Name (English)', max: 160 }),
    city_ar: str(body.cityAr, { field: 'المدينة', max: 80 }),
    city_en: str(body.cityEn, { field: 'City', max: 80 }),
    country_ar: str(body.countryAr ?? 'مصر', { field: 'country', max: 80 }),
    country_en: str(body.countryEn ?? 'Egypt', { field: 'country', max: 80 }),
    address_ar: str(body.addressAr, { field: 'العنوان', max: 200, required: false }),
    address_en: str(body.addressEn, { field: 'Address', max: 200, required: false }),
    stars: int(body.stars ?? 4, { field: 'النجوم', min: 1, max: 5 }),
    description_ar: str(body.descriptionAr, { field: 'الوصف', max: 3000, required: false }),
    description_en: str(body.descriptionEn, { field: 'Description', max: 3000, required: false }),
    image_url: str(body.image, { field: 'الصورة', max: 500, required: false }),
    amenities: JSON.stringify(Array.isArray(body.amenities) ? body.amenities : []),
    rating: num(body.rating ?? 4.5, { field: 'التقييم', min: 0, max: 5 }),
    free_cancellation_days: int(body.freeCancellationDays ?? 2, { field: 'أيام الإلغاء المجاني', min: 0, max: 60 }),
    cancellation_fee_percent: num(body.cancellationFeePercent ?? 25, { field: 'نسبة رسوم الإلغاء', min: 0, max: 100 }),
    is_active: bool(body.isActive, true),
  };
}

router.get('/admin/hotels', requireAdmin, asyncHandler(async (req, res) => {
  const rows = await q(
    `SELECT h.*, (SELECT count(*)::int FROM room_types rt WHERE rt.hotel_id = h.id) AS rooms_count
       FROM hotels h ORDER BY h.id ASC`,
  );
  res.json({ hotels: rows.map(mapHotel) });
}));

router.post('/admin/hotels', requireAdmin, asyncHandler(async (req, res) => {
  const p = hotelPayload(req.body);
  const row = await one(
    `INSERT INTO hotels (slug, name_ar, name_en, city_ar, city_en, country_ar, country_en, address_ar, address_en,
                         stars, description_ar, description_en, image_url, amenities, rating,
                         free_cancellation_days, cancellation_fee_percent, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING *`,
    Object.values(p),
  );
  res.status(201).json({ hotel: mapHotel(row) });
}));

router.patch('/admin/hotels/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const existing = await one('SELECT * FROM hotels WHERE id = $1', [id]);
  if (!existing) throw notFound('الفندق غير موجود / Hotel not found');
  const merged = {
    slug: req.body.slug ?? existing.slug,
    nameAr: req.body.nameAr ?? existing.name_ar,
    nameEn: req.body.nameEn ?? existing.name_en,
    cityAr: req.body.cityAr ?? existing.city_ar,
    cityEn: req.body.cityEn ?? existing.city_en,
    countryAr: req.body.countryAr ?? existing.country_ar,
    countryEn: req.body.countryEn ?? existing.country_en,
    addressAr: req.body.addressAr ?? existing.address_ar,
    addressEn: req.body.addressEn ?? existing.address_en,
    stars: req.body.stars ?? existing.stars,
    descriptionAr: req.body.descriptionAr ?? existing.description_ar,
    descriptionEn: req.body.descriptionEn ?? existing.description_en,
    image: req.body.image ?? existing.image_url,
    amenities: req.body.amenities ?? parseJsonArray(existing.amenities),
    rating: req.body.rating ?? existing.rating,
    freeCancellationDays: req.body.freeCancellationDays ?? existing.free_cancellation_days,
    cancellationFeePercent: req.body.cancellationFeePercent ?? existing.cancellation_fee_percent,
    isActive: req.body.isActive ?? existing.is_active,
  };
  const p = hotelPayload(merged);
  const row = await one(
    `UPDATE hotels SET slug=$2, name_ar=$3, name_en=$4, city_ar=$5, city_en=$6, country_ar=$7, country_en=$8,
            address_ar=$9, address_en=$10, stars=$11, description_ar=$12, description_en=$13, image_url=$14,
            amenities=$15, rating=$16, free_cancellation_days=$17, cancellation_fee_percent=$18, is_active=$19
      WHERE id=$1 RETURNING *`,
    [id, ...Object.values(p)],
  );
  res.json({ hotel: mapHotel(row) });
}));

router.delete('/admin/hotels/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const used = await scalar('SELECT count(*)::int AS c FROM hotel_bookings WHERE hotel_id = $1', [id]);
  if (Number(used) > 0) {
    await q('UPDATE hotels SET is_active = false WHERE id = $1', [id]);
    return res.json({ ok: true, deactivated: true, message: 'الفندق عنده حجوزات، تم إخفاؤه بدل الحذف / Hotel has bookings, so it was hidden instead of deleted' });
  }
  await q('DELETE FROM hotels WHERE id = $1', [id]);
  res.json({ ok: true, deleted: true });
}));

/* ---- rooms CRUD ---- */
function roomPayload(body) {
  return {
    hotel_id: int(body.hotelId, { field: 'الفندق', min: 1 }),
    name_ar: str(body.nameAr, { field: 'اسم الغرفة', max: 120 }),
    name_en: str(body.nameEn, { field: 'Room name', max: 120 }),
    description_ar: str(body.descriptionAr, { field: 'الوصف', max: 2000, required: false }),
    description_en: str(body.descriptionEn, { field: 'Description', max: 2000, required: false }),
    capacity: int(body.capacity ?? 2, { field: 'السعة', min: 1, max: 20 }),
    beds: str(body.beds ?? '1 سرير مزدوج', { field: 'الأسرّة', max: 60, required: false }),
    price_per_night: num(body.pricePerNight, { field: 'السعر لليلة', min: 1 }),
    total_rooms: int(body.totalRooms ?? 5, { field: 'عدد الغرف', min: 1, max: 500 }),
    image_url: str(body.image, { field: 'الصورة', max: 500, required: false }),
    is_active: bool(body.isActive, true),
  };
}

router.get('/admin/rooms', requireAdmin, asyncHandler(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.hotelId) { params.push(int(req.query.hotelId, { field: 'hotelId', min: 1 })); where = 'WHERE rt.hotel_id = $1'; }
  const rows = await q(
    `SELECT rt.*, h.name_ar AS hotel_name_ar, h.name_en AS hotel_name_en
       FROM room_types rt JOIN hotels h ON h.id = rt.hotel_id
       ${where} ORDER BY rt.hotel_id ASC, rt.price_per_night ASC`,
    params,
  );
  res.json({ rooms: rows.map((r) => ({ ...mapRoom(r), hotelNameAr: r.hotel_name_ar, hotelNameEn: r.hotel_name_en })) });
}));

router.post('/admin/rooms', requireAdmin, asyncHandler(async (req, res) => {
  const p = roomPayload(req.body);
  const row = await one(
    `INSERT INTO room_types (hotel_id, name_ar, name_en, description_ar, description_en, capacity, beds,
                             price_per_night, total_rooms, image_url, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    Object.values(p),
  );
  res.status(201).json({ room: mapRoom(row) });
}));

router.patch('/admin/rooms/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const existing = await one('SELECT * FROM room_types WHERE id = $1', [id]);
  if (!existing) throw notFound('الغرفة غير موجودة / Room not found');
  const p = roomPayload({
    hotelId: req.body.hotelId ?? existing.hotel_id,
    nameAr: req.body.nameAr ?? existing.name_ar,
    nameEn: req.body.nameEn ?? existing.name_en,
    descriptionAr: req.body.descriptionAr ?? existing.description_ar,
    descriptionEn: req.body.descriptionEn ?? existing.description_en,
    capacity: req.body.capacity ?? existing.capacity,
    beds: req.body.beds ?? existing.beds,
    pricePerNight: req.body.pricePerNight ?? existing.price_per_night,
    totalRooms: req.body.totalRooms ?? existing.total_rooms,
    image: req.body.image ?? existing.image_url,
    isActive: req.body.isActive ?? existing.is_active,
  });
  const row = await one(
    `UPDATE room_types SET hotel_id=$2, name_ar=$3, name_en=$4, description_ar=$5, description_en=$6,
            capacity=$7, beds=$8, price_per_night=$9, total_rooms=$10, image_url=$11, is_active=$12
      WHERE id=$1 RETURNING *`,
    [id, ...Object.values(p)],
  );
  res.json({ room: mapRoom(row) });
}));

router.delete('/admin/rooms/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const used = await scalar('SELECT count(*)::int AS c FROM hotel_bookings WHERE room_type_id = $1', [id]);
  if (Number(used) > 0) {
    await q('UPDATE room_types SET is_active = false WHERE id = $1', [id]);
    return res.json({ ok: true, deactivated: true });
  }
  await q('DELETE FROM room_types WHERE id = $1', [id]);
  res.json({ ok: true, deleted: true });
}));

/* ---- tours CRUD ---- */
function tourPayload(body) {
  return {
    slug: str(body.slug, { field: 'slug', max: 120 }).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    name_ar: str(body.nameAr, { field: 'اسم الرحلة', max: 160 }),
    name_en: str(body.nameEn, { field: 'Tour name', max: 160 }),
    destination_ar: str(body.destinationAr, { field: 'المقصد', max: 120 }),
    destination_en: str(body.destinationEn, { field: 'Destination', max: 120 }),
    departure_city_ar: str(body.departureCityAr, { field: 'مدينة الانطلاق', max: 120, required: false }),
    departure_city_en: str(body.departureCityEn, { field: 'Departure city', max: 120, required: false }),
    description_ar: str(body.descriptionAr, { field: 'الوصف', max: 3000, required: false }),
    description_en: str(body.descriptionEn, { field: 'Description', max: 3000, required: false }),
    duration_days: int(body.durationDays ?? 1, { field: 'المدة', min: 1, max: 60 }),
    price_per_person: num(body.pricePerPerson, { field: 'السعر للفرد', min: 1 }),
    image_url: str(body.image, { field: 'الصورة', max: 500, required: false }),
    includes: JSON.stringify(Array.isArray(body.includes) ? body.includes : []),
    free_cancellation_days: int(body.freeCancellationDays ?? 3, { field: 'أيام الإلغاء المجاني', min: 0, max: 60 }),
    cancellation_fee_percent: num(body.cancellationFeePercent ?? 30, { field: 'نسبة رسوم الإلغاء', min: 0, max: 100 }),
    is_active: bool(body.isActive, true),
  };
}

router.get('/admin/tours', requireAdmin, asyncHandler(async (req, res) => {
  const rows = await q('SELECT * FROM tours ORDER BY id ASC');
  res.json({ tours: rows.map(mapTour) });
}));

router.post('/admin/tours', requireAdmin, asyncHandler(async (req, res) => {
  const p = tourPayload(req.body);
  const row = await one(
    `INSERT INTO tours (slug, name_ar, name_en, destination_ar, destination_en, departure_city_ar, departure_city_en,
                        description_ar, description_en, duration_days, price_per_person, image_url, includes,
                        free_cancellation_days, cancellation_fee_percent, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    Object.values(p),
  );
  res.status(201).json({ tour: mapTour(row) });
}));

router.patch('/admin/tours/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const e = await one('SELECT * FROM tours WHERE id = $1', [id]);
  if (!e) throw notFound('الرحلة غير موجودة / Tour not found');
  const p = tourPayload({
    slug: req.body.slug ?? e.slug,
    nameAr: req.body.nameAr ?? e.name_ar,
    nameEn: req.body.nameEn ?? e.name_en,
    destinationAr: req.body.destinationAr ?? e.destination_ar,
    destinationEn: req.body.destinationEn ?? e.destination_en,
    departureCityAr: req.body.departureCityAr ?? e.departure_city_ar,
    departureCityEn: req.body.departureCityEn ?? e.departure_city_en,
    descriptionAr: req.body.descriptionAr ?? e.description_ar,
    descriptionEn: req.body.descriptionEn ?? e.description_en,
    durationDays: req.body.durationDays ?? e.duration_days,
    pricePerPerson: req.body.pricePerPerson ?? e.price_per_person,
    image: req.body.image ?? e.image_url,
    includes: req.body.includes ?? parseJsonArray(e.includes),
    freeCancellationDays: req.body.freeCancellationDays ?? e.free_cancellation_days,
    cancellationFeePercent: req.body.cancellationFeePercent ?? e.cancellation_fee_percent,
    isActive: req.body.isActive ?? e.is_active,
  });
  const row = await one(
    `UPDATE tours SET slug=$2, name_ar=$3, name_en=$4, destination_ar=$5, destination_en=$6, departure_city_ar=$7,
            departure_city_en=$8, description_ar=$9, description_en=$10, duration_days=$11, price_per_person=$12,
            image_url=$13, includes=$14, free_cancellation_days=$15, cancellation_fee_percent=$16, is_active=$17
      WHERE id=$1 RETURNING *`,
    [id, ...Object.values(p)],
  );
  res.json({ tour: mapTour(row) });
}));

router.delete('/admin/tours/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const used = await scalar('SELECT count(*)::int AS c FROM tour_bookings WHERE tour_id = $1', [id]);
  if (Number(used) > 0) {
    await q('UPDATE tours SET is_active = false WHERE id = $1', [id]);
    return res.json({ ok: true, deactivated: true });
  }
  await q('DELETE FROM tours WHERE id = $1', [id]);
  res.json({ ok: true, deleted: true });
}));

/* ---- tour schedules ---- */
router.get('/admin/schedules', requireAdmin, asyncHandler(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.tourId) { params.push(int(req.query.tourId, { field: 'tourId', min: 1 })); where = 'WHERE s.tour_id = $1'; }
  const rows = await q(
    `SELECT s.*, s.start_date::text AS start_date, s.end_date::text AS end_date,
            t.price_per_person, t.name_ar AS tour_name_ar, t.name_en AS tour_name_en,
            (SELECT COALESCE(sum(b.travellers),0)::int FROM tour_bookings b
              WHERE b.schedule_id = s.id AND b.status IN ('pending','confirmed')) AS booked
       FROM tour_schedules s JOIN tours t ON t.id = s.tour_id
       ${where} ORDER BY s.start_date ASC`,
    params,
  );
  res.json({
    schedules: rows.map((r) => ({
      ...mapSchedule(r),
      tourNameAr: r.tour_name_ar,
      tourNameEn: r.tour_name_en,
      booked: Number(r.booked || 0),
      seatsLeft: Math.max(0, Number(r.capacity) - Number(r.booked || 0)),
    })),
  });
}));

router.post('/admin/schedules', requireAdmin, asyncHandler(async (req, res) => {
  const tourId = int(req.body?.tourId, { field: 'الرحلة', min: 1 });
  const startDate = isoDate(req.body?.startDate, { field: 'تاريخ البداية' });
  const endDate = isoDate(req.body?.endDate ?? startDate, { field: 'تاريخ النهاية' });
  const capacity = int(req.body?.capacity ?? 20, { field: 'السعة', min: 1, max: 500 });
  const priceOverride = req.body?.price ? num(req.body.price, { field: 'السعر', min: 1 }) : null;
  if (endDate < startDate) throw bad('تاريخ النهاية قبل البداية / End date before start date');
  const row = await one(
    `INSERT INTO tour_schedules (tour_id, start_date, end_date, capacity, price_override)
     VALUES ($1,$2,$3,$4,$5) RETURNING *, start_date::text AS start_date, end_date::text AS end_date`,
    [tourId, startDate, endDate, capacity, priceOverride],
  );
  res.status(201).json({ schedule: mapSchedule(row) });
}));

router.delete('/admin/schedules/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const used = await scalar('SELECT count(*)::int AS c FROM tour_bookings WHERE schedule_id = $1', [id]);
  if (Number(used) > 0) {
    await q('UPDATE tour_schedules SET is_active = false WHERE id = $1', [id]);
    return res.json({ ok: true, deactivated: true });
  }
  await q('DELETE FROM tour_schedules WHERE id = $1', [id]);
  res.json({ ok: true, deleted: true });
}));

/* ---- customers ---- */
router.get('/admin/customers', requireAdmin, asyncHandler(async (req, res) => {
  const rows = await q(
    `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.created_at, u.role,
            (SELECT count(*)::int FROM hotel_bookings b WHERE b.user_id = u.id)
            + (SELECT count(*)::int FROM tour_bookings b WHERE b.user_id = u.id) AS bookings_count,
            (SELECT COALESCE(sum(total_amount),0)::float8 FROM hotel_bookings b WHERE b.user_id = u.id AND b.status <> 'cancelled')
            + (SELECT COALESCE(sum(total_amount),0)::float8 FROM tour_bookings b WHERE b.user_id = u.id AND b.status <> 'cancelled') AS spent
       FROM users u WHERE u.role = 'customer' ORDER BY u.created_at DESC`,
  );
  res.json({
    customers: rows.map((r) => ({
      id: r.id, fullName: r.full_name, email: r.email, phone: r.phone, isActive: r.is_active,
      createdAt: r.created_at, bookingsCount: Number(r.bookings_count), spent: Number(r.spent),
    })),
  });
}));

router.patch('/admin/customers/:id', requireAdmin, asyncHandler(async (req, res) => {
  const id = int(req.params.id, { field: 'id', min: 1 });
  const row = await one('UPDATE users SET is_active = $2 WHERE id = $1 AND role = \'customer\' RETURNING *',
    [id, bool(req.body?.isActive, true)]);
  if (!row) throw notFound('العميل غير موجود / Customer not found');
  res.json({ customer: { id: row.id, fullName: row.full_name, email: row.email, isActive: row.is_active } });
}));

/* ---- bookings management ---- */
router.get('/admin/bookings', requireAdmin, asyncHandler(async (req, res) => {
  const status = req.query.status ? String(req.query.status) : null;
  const hotelParams = [];
  const tourParams = [];
  let hotelWhere = '';
  let tourWhere = '';
  if (status && ['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
    hotelParams.push(status); hotelWhere = 'WHERE b.status = $1';
    tourParams.push(status); tourWhere = 'WHERE b.status = $1';
  }
  const hotelRows = await q(
    `SELECT b.*, h.name_ar AS hotel_name_ar, h.name_en AS hotel_name_en, h.city_ar, h.city_en, h.image_url AS hotel_image, h.stars,
            rt.name_ar AS room_name_ar, rt.name_en AS room_name_en, rt.price_per_night,
            u.full_name AS user_full_name, u.email AS user_email,
            b.check_in::text AS check_in, b.check_out::text AS check_out
       FROM hotel_bookings b JOIN hotels h ON h.id = b.hotel_id JOIN room_types rt ON rt.id = b.room_type_id
       JOIN users u ON u.id = b.user_id ${hotelWhere} ORDER BY b.created_at DESC`,
    hotelParams,
  );
  const tourRows = await q(
    `SELECT b.*, t.name_ar AS tour_name_ar, t.name_en AS tour_name_en, t.destination_ar, t.destination_en,
            t.image_url AS tour_image, t.duration_days,
            s.start_date::text AS start_date, s.end_date::text AS end_date,
            u.full_name AS user_full_name, u.email AS user_email
       FROM tour_bookings b JOIN tours t ON t.id = b.tour_id JOIN tour_schedules s ON s.id = b.schedule_id
       JOIN users u ON u.id = b.user_id ${tourWhere} ORDER BY b.created_at DESC`,
    tourParams,
  );
  res.json({
    hotelBookings: hotelRows.map(mapHotelBooking),
    tourBookings: tourRows.map(mapTourBooking),
  });
}));

router.patch('/admin/bookings/:type/:id', requireAdmin, asyncHandler(async (req, res) => {
  const type = req.params.type === 'tour' ? 'tour' : 'hotel';
  const id = int(req.params.id, { field: 'id', min: 1 });
  const table = type === 'hotel' ? 'hotel_bookings' : 'tour_bookings';
  const booking = await one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  if (!booking) throw notFound('الحجز غير موجود / Booking not found');

  const status = req.body?.status && ['pending', 'confirmed', 'cancelled', 'completed'].includes(req.body.status)
    ? req.body.status : null;
  const paymentStatus = req.body?.paymentStatus && ['unpaid', 'deposit', 'paid', 'refunded'].includes(req.body.paymentStatus)
    ? req.body.paymentStatus : null;

  await withTx(async (tx) => {
    if (status) {
      await tx.q(`UPDATE ${table} SET status = $2, cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END WHERE id = $1`, [id, status]);
    }
    if (paymentStatus && paymentStatus !== booking.payment_status) {
      await tx.q(`UPDATE ${table} SET payment_status = $2 WHERE id = $1`, [id, paymentStatus]);
      const amount = paymentStatus === 'deposit' ? money(Number(booking.total_amount) * 0.25) : Number(booking.total_amount);
      const recordStatus = paymentStatus === 'refunded' ? 'refunded' : paymentStatus === 'unpaid' ? 'pending' : 'completed';
      await tx.q(
        `INSERT INTO payments (booking_type, ${type === 'hotel' ? 'hotel_booking_id' : 'tour_booking_id'}, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ($1,$2,$3,$4,$5,$6,now(),$7,$8)`,
        [type, id, amount, booking.payment_method || 'cash', recordStatus, `ADM-${booking.reference}`, req.user.id,
          `تحديث حالة الدفع بواسطة الإدارة / payment status set by admin: ${paymentStatus}`],
      );
    }
  });

  const fresh = type === 'hotel' ? await loadHotelBooking(id) : await loadTourBooking(id);
  res.json({ booking: type === 'hotel' ? mapHotelBooking(fresh) : mapTourBooking(fresh) });
}));

router.get('/admin/maintenance', requireAdmin, asyncHandler(async (req, res) => {
  let fixes = [];
  let state = null;
  try {
    const m = await import('./maintenance.js');
    state = m.fixState;
    fixes = await q('SELECT name, applied_at, note FROM data_fixes ORDER BY applied_at DESC');
  } catch (err) {
    fixes = [{ name: 'data_fixes not available', note: String(err.message) }];
  }
  res.json({ fixes, state });
}));

router.post('/admin/maintenance/run', requireAdmin, asyncHandler(async (req, res) => {
  try {
    const { runDataFixes } = await import('./maintenance.js');
    const result = await runDataFixes();
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: String((err && err.message) || err),
      detail: err && err.detail ? String(err.detail) : null,
      code: err && err.code ? String(err.code) : null,
    });
  }
}));

router.get('/admin/payments', requireAdmin, asyncHandler(async (req, res) => {
  const rows = await q(
    `SELECT p.*, p.amount::float8 AS amount,
            COALESCE(hb.reference, tb.reference) AS booking_reference,
            COALESCE(hb.payment_status, tb.payment_status) AS booking_payment_status,
            COALESCE(hb.total_amount, tb.total_amount)::float8 AS booking_total,
            u.full_name AS customer_name, u.email AS customer_email,
            COALESCE(h.name_ar, t.name_ar) AS title_ar, COALESCE(h.name_en, t.name_en) AS title_en
       FROM payments p
       LEFT JOIN hotel_bookings hb ON hb.id = p.hotel_booking_id
       LEFT JOIN tour_bookings tb ON tb.id = p.tour_booking_id
       LEFT JOIN hotels h ON h.id = hb.hotel_id
       LEFT JOIN tours t ON t.id = tb.tour_id
       JOIN users u ON u.id = COALESCE(hb.user_id, tb.user_id)
      ORDER BY p.created_at DESC LIMIT 200`,
  );
  const totals = await one(
    `SELECT COALESCE(sum(CASE WHEN status = 'completed' THEN amount END),0)::float8 AS collected,
            COALESCE(sum(CASE WHEN status = 'refunded' THEN amount END),0)::float8 AS refunded,
            count(*)::int AS count FROM payments`,
  );
  res.json({
    payments: rows.map((r) => ({
      id: r.id,
      bookingType: r.booking_type,
      bookingReference: r.booking_reference,
      bookingPaymentStatus: r.booking_payment_status,
      amount: Number(r.amount),
      method: r.method,
      status: r.status,
      transactionRef: r.transaction_ref,
      note: r.note,
      paidAt: r.paid_at,
      createdAt: r.created_at,
      customerName: r.customer_name,
      customerEmail: r.customer_email,
      titleAr: r.title_ar,
      titleEn: r.title_en,
    })),
    totals: {
      collected: Number(totals?.collected || 0),
      refunded: Number(totals?.refunded || 0),
      count: Number(totals?.count || 0),
    },
  });
}));

/* ------------------------------------------------------------------ */
/* errors                                                              */
/* ------------------------------------------------------------------ */

router.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found', code: 'not_found' });
});

router.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = err instanceof HttpError ? err.status : 500;
  if (status >= 500) console.error('[api]', err);
  res.status(status).json({
    error: err.message || 'Server error',
    code: err.code || 'server_error',
    details: err.details || undefined,
  });
});

export default router;
export { router };
