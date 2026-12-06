-- 024: product_orders. A supplies order (ProductOrder, ORD-xxxx).
-- Paid online (pay_now) or cash on delivery (cod).

CREATE TABLE product_orders (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code             text           NOT NULL UNIQUE CHECK (code ~ '^ORD-[0-9]{4,}$'),
    customer_id      uuid           NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    address_id       uuid           REFERENCES addresses(id) ON DELETE SET NULL,
    delivery_address text           NOT NULL,              -- copied at order time
    city_id          smallint       NOT NULL REFERENCES cities(id),
    locality_id      smallint,
    payment_method   payment_method NOT NULL,
    payment_status   payment_status NOT NULL DEFAULT 'pending',
    status           order_status   NOT NULL DEFAULT 'placed',
    item_total       money_inr      NOT NULL,
    delivery_fee     money_inr      NOT NULL DEFAULT 0,
    total            numeric(10,2)  GENERATED ALWAYS AS (item_total + delivery_fee) STORED,
    placed_at        timestamptz    NOT NULL DEFAULT now(),
    delivered_at     timestamptz,
    cancelled_at     timestamptz,
    cancel_reason    text,
    updated_at       timestamptz    NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, city_id) REFERENCES localities (id, city_id),
    CHECK (payment_method IN ('pay_now', 'cod')),
    CHECK (payment_status IN ('pending', 'paid', 'refunded', 'failed')),
    CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);

CREATE INDEX product_orders_customer_idx ON product_orders (customer_id, placed_at DESC);
CREATE INDEX product_orders_open_idx     ON product_orders (city_id, placed_at) WHERE status IN ('placed', 'confirmed', 'out_for_delivery');

CREATE TRIGGER product_orders_set_updated_at
    BEFORE UPDATE ON product_orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
