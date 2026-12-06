-- 024: sellers. Shops selling supplies in the Sales tab
-- (e.g. Malabar Cleaning Supplies, Kallai Electrical Hub).

CREATE TABLE sellers (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id uuid        REFERENCES users(id) ON DELETE SET NULL,
    name          text        NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
    phone         phone_in,
    city_id       smallint    NOT NULL REFERENCES cities(id),
    locality_id   smallint,
    address       text,
    gstin         char(15)    CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
    is_active     boolean     NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, city_id) REFERENCES localities (id, city_id)
);

CREATE INDEX sellers_city_idx ON sellers (city_id) WHERE is_active;

CREATE TRIGGER sellers_set_updated_at
    BEFORE UPDATE ON sellers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
