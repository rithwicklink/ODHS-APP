-- 027: product_order_items. Lines of a supplies order. Name, unit and price
-- are copied at order time.

CREATE TABLE product_order_items (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id     uuid          NOT NULL REFERENCES product_orders(id) ON DELETE CASCADE,
    product_id   uuid          NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    seller_id    uuid          NOT NULL REFERENCES sellers(id) ON DELETE RESTRICT,
    product_name text          NOT NULL,
    unit         text          NOT NULL,
    unit_price   money_inr     NOT NULL CHECK (unit_price > 0),
    quantity     smallint      NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    line_total   numeric(10,2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
    UNIQUE (order_id, product_id)
);

CREATE INDEX product_order_items_seller_idx ON product_order_items (seller_id);
