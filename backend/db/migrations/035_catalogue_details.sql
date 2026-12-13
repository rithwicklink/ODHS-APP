-- 035: catalogue details.
--
-- 1. City booking rules shown to customers: visiting fee, platform fee and how
--    many hours before the slot a booking can be cancelled for free. One set
--    per city for now; per-service overrides can come later.
-- 2. service_photos: photos for a service listing, in display order. Partners
--    will upload them from the partner app once file storage is chosen.
-- 3. An index for "how many bookings does this partner have in this slot?",
--    used to decide whether a slot (and "available today") is still open.

ALTER TABLE cities
    ADD COLUMN visiting_fee            money_inr NOT NULL DEFAULT 0 CHECK (visiting_fee >= 0),
    ADD COLUMN platform_fee            money_inr NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
    ADD COLUMN free_cancellation_hours smallint  NOT NULL DEFAULT 2 CHECK (free_cancellation_hours BETWEEN 0 AND 72);

CREATE TABLE service_photos (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    service_id  uuid        NOT NULL REFERENCES services(id) ON DELETE CASCADE,
    -- https://… for uploaded files, or /… for images served by the web app
    url         text        NOT NULL CHECK (url ~ '^(https://|/)'),
    caption     text,
    sort_order  smallint    NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX service_photos_service_idx ON service_photos (service_id, sort_order);

-- Slot capacity: bookings per service, date and slot (cancelled ones do not count).
CREATE INDEX bookings_slot_idx ON bookings (service_id, scheduled_date, time_slot_id)
    WHERE status <> 'cancelled';
