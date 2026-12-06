-- 026: products. Supplies catalogue (ProductItem). in_stock is derived from
-- stock_quantity. original_price is the struck-through MRP.

CREATE TABLE products (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id      uuid         NOT NULL REFERENCES sellers(id) ON DELETE RESTRICT,
    category_id    smallint     NOT NULL REFERENCES product_categories(id),
    slug           text         NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name           text         NOT NULL CHECK (length(trim(name)) > 0),
    description    text         NOT NULL DEFAULT '',
    unit           text         NOT NULL,              -- '2 Litre Can', 'Pack of 4'
    price          money_inr    NOT NULL CHECK (price > 0),
    original_price money_inr,
    tag            text,
    image_url      text,
    stock_quantity integer      NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    in_stock       boolean      GENERATED ALWAYS AS (stock_quantity > 0) STORED,
    rating_avg     numeric(3,2) NOT NULL DEFAULT 0 CHECK (rating_avg BETWEEN 0 AND 5),
    rating_count   integer      NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
    is_active      boolean      NOT NULL DEFAULT true,
    created_at     timestamptz  NOT NULL DEFAULT now(),
    updated_at     timestamptz  NOT NULL DEFAULT now(),
    CHECK (original_price IS NULL OR original_price > price)
);

CREATE INDEX products_catalogue_idx ON products (category_id) WHERE is_active;
CREATE INDEX products_seller_idx    ON products (seller_id);

CREATE TRIGGER products_set_updated_at
    BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
