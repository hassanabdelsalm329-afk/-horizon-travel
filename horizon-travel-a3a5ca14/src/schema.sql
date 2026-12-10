-- ============================================================
--  Horizon Travel  |  نظام إدارة الفنادق والرحلات السياحية
--  PostgreSQL schema (works on Neon Postgres and on embedded PGlite)
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id              serial PRIMARY KEY,
  full_name       text        NOT NULL,
  email           text        NOT NULL UNIQUE,
  phone           text,
  password_hash   text        NOT NULL,
  role            text        NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  locale          text        NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar','en')),
  is_active       boolean     NOT NULL DEFAULT true,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token       text        PRIMARY KEY,
  user_id     integer     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS hotels (
  id                        serial PRIMARY KEY,
  slug                      text        NOT NULL UNIQUE,
  name_ar                   text        NOT NULL,
  name_en                   text        NOT NULL,
  city_ar                   text        NOT NULL,
  city_en                   text        NOT NULL,
  country_ar                text        NOT NULL DEFAULT 'مصر',
  country_en                text        NOT NULL DEFAULT 'Egypt',
  address_ar                text,
  address_en                text,
  stars                     smallint    NOT NULL DEFAULT 4 CHECK (stars BETWEEN 1 AND 5),
  description_ar            text,
  description_en            text,
  image_url                 text,
  amenities                 text        NOT NULL DEFAULT '[]',   -- JSON array of amenity keys
  rating                    numeric(2,1) NOT NULL DEFAULT 4.5,
  free_cancellation_days    integer     NOT NULL DEFAULT 2,
  cancellation_fee_percent  numeric(5,2) NOT NULL DEFAULT 25,
  is_active                 boolean     NOT NULL DEFAULT true,
  created_at                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hotels_city_idx ON hotels(city_en);

CREATE TABLE IF NOT EXISTS room_types (
  id              serial PRIMARY KEY,
  hotel_id        integer     NOT NULL REFERENCES hotels(id) ON DELETE CASCADE,
  name_ar         text        NOT NULL,
  name_en         text        NOT NULL,
  description_ar  text,
  description_en  text,
  capacity        integer     NOT NULL DEFAULT 2 CHECK (capacity > 0),
  beds            text,
  price_per_night numeric(10,2) NOT NULL CHECK (price_per_night > 0),
  total_rooms     integer     NOT NULL DEFAULT 5 CHECK (total_rooms > 0),
  image_url       text,
  is_active       boolean     NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS room_types_hotel_idx ON room_types(hotel_id);

CREATE TABLE IF NOT EXISTS tours (
  id                        serial PRIMARY KEY,
  slug                      text        NOT NULL UNIQUE,
  name_ar                   text        NOT NULL,
  name_en                   text        NOT NULL,
  destination_ar            text        NOT NULL,
  destination_en            text        NOT NULL,
  departure_city_ar         text,
  departure_city_en         text,
  description_ar            text,
  description_en            text,
  duration_days             integer     NOT NULL DEFAULT 1 CHECK (duration_days > 0),
  price_per_person          numeric(10,2) NOT NULL CHECK (price_per_person > 0),
  image_url                 text,
  includes                  text        NOT NULL DEFAULT '[]',   -- JSON array of inclusion keys
  free_cancellation_days    integer     NOT NULL DEFAULT 3,
  cancellation_fee_percent  numeric(5,2) NOT NULL DEFAULT 30,
  is_active                 boolean     NOT NULL DEFAULT true,
  created_at                timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tour_schedules (
  id             serial PRIMARY KEY,
  tour_id        integer NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  start_date     date    NOT NULL,
  end_date       date    NOT NULL,
  capacity       integer NOT NULL DEFAULT 20 CHECK (capacity > 0),
  price_override numeric(10,2),
  is_active      boolean NOT NULL DEFAULT true,
  UNIQUE (tour_id, start_date),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS tour_schedules_tour_idx ON tour_schedules(tour_id);

CREATE TABLE IF NOT EXISTS hotel_bookings (
  id                        serial PRIMARY KEY,
  reference                 text        NOT NULL UNIQUE,
  user_id                   integer     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hotel_id                  integer     NOT NULL REFERENCES hotels(id),
  room_type_id              integer     NOT NULL REFERENCES room_types(id),
  check_in                  date        NOT NULL,
  check_out                 date        NOT NULL,
  nights                    integer     NOT NULL CHECK (nights > 0),
  rooms                     integer     NOT NULL DEFAULT 1 CHECK (rooms > 0),
  guests                    integer     NOT NULL DEFAULT 2 CHECK (guests > 0),
  total_amount              numeric(10,2) NOT NULL CHECK (total_amount >= 0),
  status                    text        NOT NULL DEFAULT 'pending'
                              CHECK (status IN ('pending','confirmed','cancelled','completed')),
  payment_status            text        NOT NULL DEFAULT 'unpaid'
                              CHECK (payment_status IN ('unpaid','deposit','paid','refunded')),
  payment_method            text,
  guest_name                text,
  guest_phone               text,
  notes                     text,
  free_cancellation_days    integer     NOT NULL DEFAULT 2,
  cancellation_fee_percent  numeric(5,2) NOT NULL DEFAULT 25,
  cancellation_fee          numeric(10,2) NOT NULL DEFAULT 0,
  cancelled_at              timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now(),
  CHECK (check_out > check_in)
);
CREATE INDEX IF NOT EXISTS hotel_bookings_user_idx ON hotel_bookings(user_id);
CREATE INDEX IF NOT EXISTS hotel_bookings_room_idx ON hotel_bookings(room_type_id, check_in, check_out);

CREATE TABLE IF NOT EXISTS tour_bookings (
  id                        serial PRIMARY KEY,
  reference                 text        NOT NULL UNIQUE,
  user_id                   integer     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tour_id                   integer     NOT NULL REFERENCES tours(id),
  schedule_id               integer     NOT NULL REFERENCES tour_schedules(id),
  travellers                integer     NOT NULL DEFAULT 1 CHECK (travellers > 0),
  total_amount              numeric(10,2) NOT NULL CHECK (total_amount >= 0),
  status                    text        NOT NULL DEFAULT 'pending'
                              CHECK (status IN ('pending','confirmed','cancelled','completed')),
  payment_status            text        NOT NULL DEFAULT 'unpaid'
                              CHECK (payment_status IN ('unpaid','deposit','paid','refunded')),
  payment_method            text,
  contact_name              text,
  contact_phone             text,
  notes                     text,
  free_cancellation_days    integer     NOT NULL DEFAULT 3,
  cancellation_fee_percent  numeric(5,2) NOT NULL DEFAULT 30,
  cancellation_fee          numeric(10,2) NOT NULL DEFAULT 0,
  cancelled_at              timestamptz,
  created_at                timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tour_bookings_user_idx ON tour_bookings(user_id);
CREATE INDEX IF NOT EXISTS tour_bookings_schedule_idx ON tour_bookings(schedule_id);

CREATE TABLE IF NOT EXISTS payments (
  id                 serial PRIMARY KEY,
  booking_type       text        NOT NULL CHECK (booking_type IN ('hotel','tour')),
  hotel_booking_id   integer     REFERENCES hotel_bookings(id) ON DELETE CASCADE,
  tour_booking_id    integer     REFERENCES tour_bookings(id) ON DELETE CASCADE,
  amount             numeric(10,2) NOT NULL,
  method             text        NOT NULL CHECK (method IN ('card','cash','bank_transfer','online')),
  status             text        NOT NULL DEFAULT 'completed'
                       CHECK (status IN ('pending','completed','refunded','failed')),
  transaction_ref    text,
  note               text,
  paid_at            timestamptz,
  created_by         integer     REFERENCES users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (booking_type = 'hotel' AND hotel_booking_id IS NOT NULL AND tour_booking_id IS NULL) OR
    (booking_type = 'tour'  AND tour_booking_id  IS NOT NULL AND hotel_booking_id IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS payments_hotel_idx ON payments(hotel_booking_id);
CREATE INDEX IF NOT EXISTS payments_tour_idx ON payments(tour_booking_id);
