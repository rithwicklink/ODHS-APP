-- 025: cart_items. The customer's shopping bag, stored on the server so it
-- follows them across devices.

CREATE TABLE cart_items (
    user_id    uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id uuid        NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity   smallint    NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    added_at   timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, product_id)
);

CREATE TRIGGER cart_items_set_updated_at
    BEFORE UPDATE ON cart_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
