-- 016: bookings. A service booking: the customer app's BookedOrder and the
-- partner app's Job. `code` is the KC-xxxx id both apps show.
--
-- Lifecycle: searching -> accepted -> in_progress -> completed
--            (cancelled is possible from searching / accepted / in_progress)
-- The customer app shows searching/accepted as "Confirmed".
--
-- Service name, category, price and address are copied at booking time, so
-- later edits to the listing or the saved address never change the order.

CREATE TABLE bookings (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code               text           NOT NULL UNIQUE CHECK (code ~ '^KC-[0-9]{4,}$'),
    customer_id        uuid           NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    service_id         uuid           NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    partner_id         uuid           REFERENCES partners(id) ON DELETE RESTRICT,   -- set on accept
    assigned_member_id uuid,                                                         -- agency staff

    -- copies taken at booking time
    service_name       text           NOT NULL,
    category_id        smallint       NOT NULL REFERENCES service_categories(id),
    amount             money_inr      NOT NULL CHECK (amount > 0),
    commission_rate    numeric(5,4)   NOT NULL DEFAULT 0.15 CHECK (commission_rate BETWEEN 0 AND 1),
    commission_amount  numeric(10,2)  GENERATED ALWAYS AS (round(amount * commission_rate, 2)) STORED,
    partner_earning    numeric(10,2)  GENERATED ALWAYS AS (amount - round(amount * commission_rate, 2)) STORED,

    -- when and where
    scheduled_date     date           NOT NULL,
    time_slot_id       smallint       NOT NULL REFERENCES time_slots(id),
    location_type      location_type  NOT NULL DEFAULT 'home',
    address_id         uuid           REFERENCES addresses(id) ON DELETE SET NULL,
    address_text       text           NOT NULL,
    city_id            smallint       NOT NULL REFERENCES cities(id),
    locality_id        smallint,
    latitude           numeric(9,6)   CHECK (latitude  BETWEEN -90  AND 90),
    longitude          numeric(9,6)   CHECK (longitude BETWEEN -180 AND 180),
    notes              text           NOT NULL DEFAULT '',
    contact_phone      phone_in       NOT NULL,     -- number the partner calls; defaults to the customer's verified phone

    -- payment
    payment_method     payment_method NOT NULL,
    payment_status     payment_status NOT NULL,

    -- status and Service Start OTP. The customer must be able to read the
    -- OTP, so it is stored in clear text and checked on the server only.
    status             booking_status NOT NULL DEFAULT 'searching',
    start_otp          char(4)        NOT NULL CHECK (start_otp ~ '^[0-9]{4}$'),
    start_otp_attempts smallint       NOT NULL DEFAULT 0 CHECK (start_otp_attempts BETWEEN 0 AND 10),

    accepted_at        timestamptz,
    started_at         timestamptz,
    completed_at       timestamptz,
    cancelled_at       timestamptz,
    cancelled_by       actor_type,
    cancel_reason      text,

    created_at         timestamptz    NOT NULL DEFAULT now(),
    updated_at         timestamptz    NOT NULL DEFAULT now(),

    -- the assigned staff member must belong to the accepting partner
    CONSTRAINT bookings_member_belongs_to_partner
        FOREIGN KEY (assigned_member_id, partner_id)
        REFERENCES team_members (id, partner_id) ON DELETE SET NULL (assigned_member_id),

    CONSTRAINT bookings_locality_in_city
        FOREIGN KEY (locality_id, city_id) REFERENCES localities (id, city_id),

    CONSTRAINT bookings_service_payment_method CHECK (payment_method IN ('pay_now', 'pay_after')),
    CONSTRAINT bookings_payment_status_matches_method CHECK (
        (payment_method = 'pay_now'   AND payment_status IN ('pending', 'paid', 'refunded', 'failed'))
     OR (payment_method = 'pay_after' AND payment_status IN ('pay_after_service', 'collected', 'paid', 'refunded'))
    ),
    CONSTRAINT bookings_partner_when_accepted CHECK (
        status IN ('searching', 'cancelled') OR (partner_id IS NOT NULL AND accepted_at IS NOT NULL)
    ),
    CONSTRAINT bookings_started_at   CHECK (status NOT IN ('in_progress', 'completed') OR started_at IS NOT NULL),
    CONSTRAINT bookings_completed_at CHECK ((status = 'completed') = (completed_at IS NOT NULL)),
    CONSTRAINT bookings_cancelled_at CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL))
);

-- Customer booking history (/history)
CREATE INDEX bookings_customer_idx ON bookings (customer_id, created_at DESC);
-- Partner Jobs tab (upcoming / completed / cancelled)
CREATE INDEX bookings_partner_idx  ON bookings (partner_id, status, scheduled_date);
-- Dispatcher: bookings still waiting for a partner, per city
CREATE INDEX bookings_searching_idx ON bookings (city_id, created_at) WHERE status = 'searching';
-- City operations dashboards
CREATE INDEX bookings_city_idx ON bookings (city_id, scheduled_date);
CREATE INDEX bookings_service_idx  ON bookings (service_id);

CREATE TRIGGER bookings_set_updated_at
    BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
