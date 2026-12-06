-- 008: partners. Agencies and individual pros (PartnerProfile).
-- owner_user_id is the login that registered the business.
-- Agency-only fields: staff_count, gstin. Individual-only: experience_years.
-- city_id is the partner's home city; base_locality_id must be inside it.

CREATE TABLE partners (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id        uuid                NOT NULL UNIQUE REFERENCES users(id) ON DELETE RESTRICT,
    provider_type        provider_type       NOT NULL,
    business_name        text                NOT NULL CHECK (length(trim(business_name)) > 0),
    owner_name           text                NOT NULL CHECK (length(trim(owner_name)) > 0),
    phone                phone_in            NOT NULL,          -- business contact number
    email                citext,
    city_id              smallint            NOT NULL REFERENCES cities(id),
    base_locality_id     smallint            NOT NULL,

    staff_count          smallint            CHECK (staff_count > 0),
    gstin                char(15)            CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
    experience_years     smallint            CHECK (experience_years BETWEEN 0 AND 70),
    license_no           text,                                  -- e.g. KSEB electrical licence

    verification_status  verification_status NOT NULL DEFAULT 'pending',
    verified_at          timestamptz,
    verified_by          uuid                REFERENCES users(id),
    rejection_reason     text,

    is_online            boolean             NOT NULL DEFAULT false,
    last_online_at       timestamptz,

    -- Platform commission on completed jobs. Starts at cities.default_commission_rate
    -- (15% in Kozhikode) and can be negotiated per partner. Copied onto each booking.
    commission_rate      numeric(5,4)        NOT NULL DEFAULT 0.15 CHECK (commission_rate BETWEEN 0 AND 1),

    -- Kept current by the review trigger (migration 019).
    rating_avg           numeric(3,2)        NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
    rating_count         integer             NOT NULL DEFAULT 0 CHECK (rating_count >= 0),

    joined_at            timestamptz         NOT NULL DEFAULT now(),
    updated_at           timestamptz         NOT NULL DEFAULT now(),

    CONSTRAINT partners_base_locality_in_city
        FOREIGN KEY (base_locality_id, city_id) REFERENCES localities (id, city_id),
    CONSTRAINT partners_agency_fields     CHECK (provider_type = 'agency'     OR (staff_count IS NULL AND gstin IS NULL)),
    CONSTRAINT partners_individual_fields CHECK (provider_type = 'individual' OR experience_years IS NULL),
    CONSTRAINT partners_verified_at       CHECK ((verification_status = 'verified') = (verified_at IS NOT NULL)),
    CONSTRAINT partners_online_needs_kyc  CHECK (NOT is_online OR verification_status = 'verified')
);

CREATE INDEX partners_status_idx ON partners (city_id, verification_status);
-- Dispatch looks for online, verified partners.
CREATE INDEX partners_online_idx ON partners (base_locality_id) WHERE is_online;

CREATE TRIGGER partners_set_updated_at
    BEFORE UPDATE ON partners FOR EACH ROW EXECUTE FUNCTION set_updated_at();
