-- 017: services. A partner's service listing (PartnerService). The customer
-- catalogue (ServiceItem) is this table joined to partners (provider name,
-- type, base locality). slug is the customer URL id: /services/ac-foam-wash.

CREATE TABLE services (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id       uuid         NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    category_id      smallint     NOT NULL REFERENCES service_categories(id),
    template_id      uuid         REFERENCES service_templates(id) ON DELETE SET NULL,
    slug             text         NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name             text         NOT NULL CHECK (length(trim(name)) > 0),
    price            money_inr    NOT NULL CHECK (price > 0),
    duration_minutes smallint     NOT NULL CHECK (duration_minutes > 0),
    tag              text,                        -- 'Most Booked', 'KSEB Licensed', ...
    description      text         NOT NULL DEFAULT '',
    inclusions       text[]       NOT NULL DEFAULT '{}',
    is_active        boolean      NOT NULL DEFAULT true,   -- listed in the catalogue
    available_today  boolean      NOT NULL DEFAULT true,   -- takes same-day bookings
    rating_avg       numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
    review_count     integer      NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    deleted_at       timestamptz,                 -- soft delete keeps booking history intact
    created_at       timestamptz  NOT NULL DEFAULT now(),
    updated_at       timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX services_partner_idx ON services (partner_id) WHERE deleted_at IS NULL;
-- Customer catalogue: active listings by category.
CREATE INDEX services_catalogue_idx ON services (category_id, rating_avg DESC)
    WHERE is_active AND deleted_at IS NULL;

CREATE TRIGGER services_set_updated_at
    BEFORE UPDATE ON services FOR EACH ROW EXECUTE FUNCTION set_updated_at();
