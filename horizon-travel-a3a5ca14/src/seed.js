/** Demo data: hotels, room types, tours, departure dates, users and a few bookings. */
import { q, one, scalar, exec, ensureSchema, closeDb } from './db.js';
import { hashPassword } from './auth.js';
import { addDaysIso, todayIso, nightsBetween, money } from './util.js';

const IMG = (name) => `/images/${name}.jpg`;

const HOTELS = [
  {
    slug: 'nile-view-cairo',
    nameAr: 'فندق نايل فيو القاهرة',
    nameEn: 'Nile View Hotel Cairo',
    cityAr: 'القاهرة',
    cityEn: 'Cairo',
    addressAr: 'كورنيش النيل، جاردن سيتي',
    addressEn: 'Nile Corniche, Garden City',
    stars: 5,
    rating: 4.8,
    image: IMG('hotel-cairo'),
    descriptionAr: 'فندق خمس نجوم على كورنيش النيل بإطلالة مباشرة على النهر، على 10 دقائق من ميدان التحرير والمتحف المصري. يضم مسبح على السطح ومطعم عالمي وسبا.',
    descriptionEn: 'Five-star hotel on the Nile corniche with direct river views, 10 minutes from Tahrir Square and the Egyptian Museum. Rooftop pool, international restaurant and spa.',
    amenities: ['wifi', 'pool', 'spa', 'restaurant', 'parking', 'gym'],
    rooms: [
      { nameAr: 'غرفة سوبيريور', nameEn: 'Superior Room', price: 2400, capacity: 2, beds: 'سرير كبير', total: 10, image: IMG('room-standard') },
      { nameAr: 'غرفة ديلوكس بإطلالة نيلية', nameEn: 'Deluxe Nile View', price: 3600, capacity: 2, beds: 'سرير كبير', total: 8, image: IMG('room-nile') },
      { nameAr: 'جناح تنفيذي', nameEn: 'Executive Suite', price: 6200, capacity: 3, beds: 'سرير كبير + كنبة', total: 4, image: IMG('room-suite') },
    ],
  },
  {
    slug: 'alexandria-sea-resort',
    nameAr: 'منتجع الإسكندرية البحري',
    nameEn: 'Alexandria Sea Resort',
    cityAr: 'الإسكندرية',
    cityEn: 'Alexandria',
    addressAr: 'طريق الكورنيش، سيدي بشر',
    addressEn: 'Corniche Road, Sidi Bishr',
    stars: 4,
    rating: 4.5,
    image: IMG('hotel-alexandria'),
    descriptionAr: 'منتجع على البحر المتوسط بشاطئ خاص، غرف بإطلالة بحرية ومطعم مأكولات بحرية. قريب من مكتبة الإسكندرية وقلعة قايتباي.',
    descriptionEn: 'Mediterranean resort with a private beach, sea-view rooms and a seafood restaurant. Close to the Bibliotheca Alexandrina and Qaitbay Citadel.',
    amenities: ['wifi', 'beach', 'restaurant', 'parking'],
    rooms: [
      { nameAr: 'غرفة قياسية', nameEn: 'Standard Room', price: 1500, capacity: 2, beds: 'سريران مفردان', total: 12, image: IMG('room-standard') },
      { nameAr: 'غرفة بإطلالة بحرية', nameEn: 'Sea View Room', price: 2200, capacity: 2, beds: 'سرير كبير', total: 8, image: IMG('room-sea') },
      { nameAr: 'غرفة عائلية', nameEn: 'Family Room', price: 2900, capacity: 4, beds: 'سرير كبير + سريرين', total: 5, image: IMG('room-family') },
    ],
  },
  {
    slug: 'sharm-coral-resort',
    nameAr: 'منتجع شرم كورال',
    nameEn: 'Sharm Coral Resort',
    cityAr: 'شرم الشيخ',
    cityEn: 'Sharm El Sheikh',
    addressAr: 'خليج نعمة، شرم الشيخ',
    addressEn: 'Naama Bay, Sharm El Sheikh',
    stars: 5,
    rating: 4.7,
    image: IMG('hotel-sharm'),
    descriptionAr: 'منتجع شامل على البحر الأحمر بشعاب مرجانية أمام الشاطئ، مسبح كبير وأنشطة غوص يومية.',
    descriptionEn: 'All-inclusive Red Sea resort with a house reef right off the beach, a large pool and daily diving trips.',
    amenities: ['wifi', 'beach', 'pool', 'diving', 'restaurant', 'spa'],
    rooms: [
      { nameAr: 'غرفة حدائق', nameEn: 'Garden Room', price: 2800, capacity: 2, beds: 'سرير كبير', total: 14, image: IMG('room-sea') },
      { nameAr: 'غرفة بإطلالة بحرية', nameEn: 'Sea View Room', price: 3900, capacity: 3, beds: 'سرير كبير + سرير', total: 10, image: IMG('hotel-sharm') },
      { nameAr: 'شاليه عائلي', nameEn: 'Family Chalet', price: 5200, capacity: 5, beds: 'غرفتان', total: 6, image: IMG('room-family') },
    ],
  },
  {
    slug: 'luxor-palace',
    nameAr: 'قصر الأقصر',
    nameEn: 'Luxor Palace Hotel',
    cityAr: 'الأقصر',
    cityEn: 'Luxor',
    addressAr: 'كورنيش النيل، الأقصر',
    addressEn: 'Nile Corniche, Luxor',
    stars: 5,
    rating: 4.6,
    image: IMG('hotel-luxor'),
    descriptionAr: 'فندق تاريخي على النيل في قلب الأقصر، على بعد دقائق من معبد الأقصر والكرنك، بحدائق واسعة ومسبح.',
    descriptionEn: 'Historic Nile-side hotel in the heart of Luxor, minutes from Luxor and Karnak temples, with gardens and a pool.',
    amenities: ['wifi', 'pool', 'restaurant', 'garden'],
    rooms: [
      { nameAr: 'غرفة كلاسيك', nameEn: 'Classic Room', price: 1800, capacity: 2, beds: 'سرير كبير', total: 10, image: IMG('room-standard') },
      { nameAr: 'غرفة بإطلالة على النيل', nameEn: 'Nile View Room', price: 2600, capacity: 2, beds: 'سرير كبير', total: 8, image: IMG('room-nile') },
      { nameAr: 'جناح ملكي', nameEn: 'Royal Suite', price: 5400, capacity: 4, beds: 'غرفتان', total: 3, image: IMG('room-suite') },
    ],
  },
  {
    slug: 'hurghada-blue-bay',
    nameAr: 'منتجع هورغادة بلو باي',
    nameEn: 'Hurghada Blue Bay',
    cityAr: 'الغردقة',
    cityEn: 'Hurghada',
    addressAr: 'طريق الكورنيش، الغردقة',
    addressEn: 'Corniche Road, Hurghada',
    stars: 4,
    rating: 4.4,
    image: IMG('hotel-hurghada'),
    descriptionAr: 'منتجع عائلي على البحر مباشرة، شاطئ رملي طويل وأنشطة مائية ومركز غوص معتمد.',
    descriptionEn: 'Family resort right on the sea, long sandy beach, water sports and a certified dive centre.',
    amenities: ['wifi', 'beach', 'pool', 'diving', 'kids_club'],
    rooms: [
      { nameAr: 'غرفة قياسية', nameEn: 'Standard Room', price: 1700, capacity: 2, beds: 'سريران مفردان', total: 12, image: IMG('room-standard') },
      { nameAr: 'غرفة ديلوكس', nameEn: 'Deluxe Room', price: 2500, capacity: 3, beds: 'سرير كبير', total: 8, image: IMG('room-deluxe') },
      { nameAr: 'جناح عائلي', nameEn: 'Family Suite', price: 4100, capacity: 5, beds: 'غرفتان', total: 4, image: IMG('room-family') },
    ],
  },
  {
    slug: 'aswan-nubian-lodge',
    nameAr: 'نوبيان لودج أسوان',
    nameEn: 'Aswan Nubian Lodge',
    cityAr: 'أسوان',
    cityEn: 'Aswan',
    addressAr: 'كورنيش النيل، أسوان',
    addressEn: 'Nile Corniche, Aswan',
    stars: 4,
    rating: 4.5,
    image: IMG('hotel-aswan'),
    descriptionAr: 'إقامة هادئة على النيل في أسوان بإطلالة على جزيرة إلفنتين، رحلات فلوكة مجانية يومياً.',
    descriptionEn: 'Quiet Nile-side stay in Aswan overlooking Elephantine Island, with a free daily felucca ride.',
    amenities: ['wifi', 'restaurant', 'garden'],
    rooms: [
      { nameAr: 'غرفة بإطلالة على النيل', nameEn: 'Nile View Room', price: 1600, capacity: 2, beds: 'سرير كبير', total: 10, image: IMG('room-nile') },
      { nameAr: 'غرفة عائلية', nameEn: 'Family Room', price: 2400, capacity: 4, beds: 'سرير كبير + سريران', total: 6, image: IMG('room-family') },
      { nameAr: 'جناح نوبي', nameEn: 'Nubian Suite', price: 3400, capacity: 3, beds: 'سرير كبير', total: 3, image: IMG('room-suite') },
    ],
  },
];

const TOURS = [
  {
    slug: 'giza-pyramids-day',
    nameAr: 'يوم في أهرامات الجيزة والمتحف المصري',
    nameEn: 'Giza Pyramids & Egyptian Museum Day',
    destinationAr: 'الجيزة',
    destinationEn: 'Giza',
    departureCityAr: 'القاهرة',
    departureCityEn: 'Cairo',
    durationDays: 1,
    price: 950,
    image: IMG('tour-giza'),
    includes: ['guide', 'transport', 'tickets', 'lunch'],
    descriptionAr: 'جولة يوم كامل مع مرشد سياحي: الأهرامات وأبو الهول، ثم المتحف المصري، ووجبة غداء.',
    descriptionEn: 'Full-day guided tour: the Pyramids and Sphinx, then the Egyptian Museum, with lunch included.',
  },
  {
    slug: 'luxor-karnak-two-days',
    nameAr: 'الأقصر والكرنك - يومان',
    nameEn: 'Luxor & Karnak - 2 Days',
    destinationAr: 'الأقصر',
    destinationEn: 'Luxor',
    departureCityAr: 'الأقصر',
    departureCityEn: 'Luxor',
    durationDays: 2,
    price: 2100,
    image: IMG('tour-karnak'),
    includes: ['guide', 'transport', 'tickets', 'hotel_1night'],
    descriptionAr: 'زيارة معبد الكرنك ووادي الملوك ومعبد حتشبسوت على مدى يومين مع إقامة ليلة.',
    descriptionEn: 'Karnak Temple, the Valley of the Kings and Hatshepsut Temple over two days, with one night of accommodation.',
  },
  {
    slug: 'abu-simbel-aswan',
    nameAr: 'أسوان وأبو سمبل - 3 أيام',
    nameEn: 'Aswan & Abu Simbel - 3 Days',
    destinationAr: 'أسوان',
    destinationEn: 'Aswan',
    departureCityAr: 'أسوان',
    departureCityEn: 'Aswan',
    durationDays: 3,
    price: 3200,
    image: IMG('tour-abusimbel'),
    includes: ['guide', 'transport', 'tickets', 'hotel_2nights', 'felucca'],
    descriptionAr: 'معبد أبو سمبل، جزيرة فيلة، ورحلة فلوكة على النيل مع إقامة فندقية ليلتين.',
    descriptionEn: 'Abu Simbel, Philae Temple and a Nile felucca ride, with two nights of hotel accommodation.',
  },
  {
    slug: 'siwa-oasis',
    nameAr: 'واحة سيوة - 3 أيام',
    nameEn: 'Siwa Oasis - 3 Days',
    destinationAr: 'سيوة',
    destinationEn: 'Siwa',
    departureCityAr: 'القاهرة',
    departureCityEn: 'Cairo',
    durationDays: 3,
    price: 2700,
    image: IMG('tour-siwa'),
    includes: ['guide', 'transport', 'hotel_2nights', 'meals'],
    descriptionAr: 'سفاري في الصحراء الغربية، عيون سيوة الطبيعية، وغروب الشمس على بحيرة الملح.',
    descriptionEn: 'Western Desert safari, Siwa natural springs and sunset over the salt lake.',
  },
  {
    slug: 'red-sea-diving',
    nameAr: 'غوص في البحر الأحمر - يومان',
    nameEn: 'Red Sea Diving - 2 Days',
    destinationAr: 'الغردقة',
    destinationEn: 'Hurghada',
    departureCityAr: 'الغردقة',
    departureCityEn: 'Hurghada',
    durationDays: 2,
    price: 2400,
    image: IMG('tour-redsea'),
    includes: ['diving_equipment', 'instructor', 'boat', 'lunch'],
    descriptionAr: 'رحلتا غوص بالبحر الأحمر مع مدرب معتمد ومعدات كاملة وغداء على المركب.',
    descriptionEn: 'Two Red Sea dives with a certified instructor, full equipment and lunch on the boat.',
  },
  {
    slug: 'alexandria-coast',
    nameAr: 'الإسكندرية الساحلية - يوم',
    nameEn: 'Alexandria Coast Day',
    destinationAr: 'الإسكندرية',
    destinationEn: 'Alexandria',
    departureCityAr: 'القاهرة',
    departureCityEn: 'Cairo',
    durationDays: 1,
    price: 1050,
    image: IMG('tour-alex'),
    includes: ['guide', 'transport', 'tickets', 'lunch'],
    descriptionAr: 'مكتبة الإسكندرية، قلعة قايتباي، وكورنيش البحر مع مرشد سياحي.',
    descriptionEn: 'Bibliotheca Alexandrina, Qaitbay Citadel and the seafront corniche with a guide.',
  },
];

const CUSTOMERS = [
  { name: 'سارة عبد الرحمن', email: 'sara@example.com', phone: '01001234567', locale: 'ar' },
  { name: 'Ahmed Mostafa', email: 'ahmed@example.com', phone: '01122334455', locale: 'en' },
  { name: 'منة الله سامي', email: 'mona@example.com', phone: '01233445566', locale: 'ar' },
];

export async function isSeeded() {
  const count = await scalar('SELECT count(*)::int AS c FROM hotels');
  return Number(count) > 0;
}

export async function resetAll() {
  await exec(`TRUNCATE payments, hotel_bookings, tour_bookings, tour_schedules, room_types, hotels, tours, sessions, users RESTART IDENTITY CASCADE`);
}

export async function seed({ force = false } = {}) {
  await ensureSchema();
  if (force) await resetAll();
  if (await isSeeded()) {
    return { seeded: false, reason: 'already seeded' };
  }

  // ---- users ----
  const admin = await one(
    `INSERT INTO users (full_name, email, phone, password_hash, role, locale)
     VALUES ($1,$2,$3,$4,'admin','ar') RETURNING *`,
    ['مدير النظام / System Admin', 'admin@horizon-travel.com', '01000000000', hashPassword('Admin@12345')],
  );

  const customerRows = [];
  for (const c of CUSTOMERS) {
    const row = await one(
      `INSERT INTO users (full_name, email, phone, password_hash, role, locale)
       VALUES ($1,$2,$3,$4,'customer',$5) RETURNING *`,
      [c.name, c.email, c.phone, hashPassword('Customer@123'), c.locale],
    );
    customerRows.push(row);
  }

  // ---- hotels + rooms ----
  const hotelIds = {};
  const roomIds = {};
  for (const h of HOTELS) {
    const row = await one(
      `INSERT INTO hotels (slug, name_ar, name_en, city_ar, city_en, address_ar, address_en, stars,
                           description_ar, description_en, image_url, amenities, rating,
                           free_cancellation_days, cancellation_fee_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,2,25) RETURNING *`,
      [h.slug, h.nameAr, h.nameEn, h.cityAr, h.cityEn, h.addressAr, h.addressEn, h.stars,
        h.descriptionAr, h.descriptionEn, h.image, JSON.stringify(h.amenities), h.rating],
    );
    hotelIds[h.slug] = row.id;
    roomIds[h.slug] = [];
    for (const r of h.rooms) {
      const room = await one(
        `INSERT INTO room_types (hotel_id, name_ar, name_en, description_ar, description_en, capacity, beds,
                                 price_per_night, total_rooms, image_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [row.id, r.nameAr, r.nameEn,
          'غرفة مكيفة مع حمام خاص وواي فاي مجاني.', 'Air-conditioned room with private bathroom and free Wi-Fi.',
          r.capacity, r.beds, r.price, r.total, r.image],
      );
      roomIds[h.slug].push(room.id);
    }
  }

  // ---- tours + departure dates ----
  const tourIds = {};
  const scheduleIds = {};
  const today = todayIso();
  for (const t of TOURS) {
    const row = await one(
      `INSERT INTO tours (slug, name_ar, name_en, destination_ar, destination_en, departure_city_ar, departure_city_en,
                          description_ar, description_en, duration_days, price_per_person, image_url, includes,
                          free_cancellation_days, cancellation_fee_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,3,30) RETURNING *`,
      [t.slug, t.nameAr, t.nameEn, t.destinationAr, t.destinationEn, t.departureCityAr, t.departureCityEn,
        t.descriptionAr, t.descriptionEn, t.durationDays, t.price, t.image, JSON.stringify(t.includes)],
    );
    tourIds[t.slug] = row.id;
    scheduleIds[t.slug] = [];
    for (const offset of [7, 21, 45, 75]) {
      const start = addDaysIso(today, offset);
      const end = addDaysIso(start, t.durationDays - 1);
      const sched = await one(
        `INSERT INTO tour_schedules (tour_id, start_date, end_date, capacity) VALUES ($1,$2,$3,$4) RETURNING *`,
        [row.id, start, end, 20],
      );
      scheduleIds[t.slug].push(sched.id);
    }
  }

  // ---- demo bookings so the admin dashboard is not empty ----
  const mkHotelBooking = async (userId, hotelSlug, roomIndex, inDays, nights, rooms, status, payStatus) => {
    const hotel = await one('SELECT * FROM hotels WHERE slug = $1', [hotelSlug]);
    const room = await one('SELECT * FROM room_types WHERE id = $1', [roomIds[hotelSlug][roomIndex]]);
    const checkIn = addDaysIso(today, inDays);
    const checkOut = addDaysIso(checkIn, nights);
    const total = money(Number(room.price_per_night) * nights * rooms);
    const ref = `HB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const row = await one(
      `INSERT INTO hotel_bookings (reference, user_id, hotel_id, room_type_id, check_in, check_out, nights, rooms, guests,
                                   total_amount, status, payment_status, payment_method, guest_name, guest_phone,
                                   free_cancellation_days, cancellation_fee_percent, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,2,25, now() - interval '3 days') RETURNING *`,
      [ref, userId, hotel.id, room.id, checkIn, checkOut, nightsBetween(checkIn, checkOut), rooms, rooms * 2,
        total, status, payStatus, payStatus === 'unpaid' ? 'cash' : 'card', 'Demo Guest', '01000000000'],
    );
    if (payStatus === 'paid') {
      await q(
        `INSERT INTO payments (booking_type, hotel_booking_id, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ('hotel',$1,$2,'card','completed',$3, now() - interval '3 days', $4, 'دفع تجريبي / demo payment')`,
        [row.id, total, `PAY-${ref}`, userId],
      );
    }
    return row;
  };

  const mkTourBooking = async (userId, tourSlug, scheduleIndex, travellers, status, payStatus) => {
    const tour = await one('SELECT * FROM tours WHERE slug = $1', [tourSlug]);
    const schedule = await one('SELECT * FROM tour_schedules WHERE id = $1', [scheduleIds[tourSlug][scheduleIndex]]);
    const total = money(Number(tour.price_per_person) * travellers);
    const ref = `TB-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const row = await one(
      `INSERT INTO tour_bookings (reference, user_id, tour_id, schedule_id, travellers, total_amount, status,
                                  payment_status, payment_method, contact_name, contact_phone,
                                  free_cancellation_days, cancellation_fee_percent, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,3,30, now() - interval '2 days') RETURNING *`,
      [ref, userId, tour.id, schedule.id, travellers, total, status, payStatus,
        payStatus === 'unpaid' ? 'cash' : 'card', 'Demo Guest', '01000000000'],
    );
    if (payStatus === 'paid') {
      await q(
        `INSERT INTO payments (booking_type, tour_booking_id, amount, method, status, transaction_ref, paid_at, created_by, note)
         VALUES ('tour',$1,$2,'card','completed',$3, now() - interval '2 days', $4, 'دفع تجريبي / demo payment')`,
        [row.id, total, `PAY-${ref}`, userId],
      );
    }
    return row;
  };

  await mkHotelBooking(customerRows[0].id, 'nile-view-cairo', 1, 12, 3, 1, 'confirmed', 'paid');
  await mkHotelBooking(customerRows[0].id, 'sharm-coral-resort', 0, 30, 4, 2, 'pending', 'unpaid');
  await mkHotelBooking(customerRows[1].id, 'alexandria-sea-resort', 1, 8, 2, 1, 'confirmed', 'deposit');
  await mkHotelBooking(customerRows[1].id, 'luxor-palace', 0, -25, 2, 1, 'completed', 'paid');
  await mkHotelBooking(customerRows[2].id, 'hurghada-blue-bay', 2, 18, 5, 1, 'confirmed', 'paid');
  await mkHotelBooking(customerRows[2].id, 'aswan-nubian-lodge', 0, 40, 2, 1, 'pending', 'unpaid');

  await mkTourBooking(customerRows[0].id, 'giza-pyramids-day', 0, 2, 'confirmed', 'paid');
  await mkTourBooking(customerRows[1].id, 'abu-simbel-aswan', 1, 3, 'pending', 'unpaid');
  await mkTourBooking(customerRows[2].id, 'red-sea-diving', 0, 2, 'confirmed', 'deposit');
  await mkTourBooking(customerRows[2].id, 'luxor-karnak-two-days', 2, 4, 'cancelled', 'refunded');

  return { seeded: true, hotels: HOTELS.length, tours: TOURS.length, customers: CUSTOMER_ROWS_COUNT() };
}

function CUSTOMER_ROWS_COUNT() {
  return CUSTOMERS.length;
}

export async function seedIfEmpty() {
  if (await isSeeded()) return { seeded: false };
  return seed();
}

// CLI: node src/seed.js [--force]
const isCli = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isCli) {
  const force = process.argv.includes('--force');
  seed({ force })
    .then((r) => {
      console.log('[seed]', JSON.stringify(r));
      return closeDb();
    })
    .catch(async (err) => {
      console.error('[seed] failed:', err);
      await closeDb();
      process.exit(1);
    });
}
