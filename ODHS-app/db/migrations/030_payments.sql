-- 030: payments. Payment transactions (gateway or cash) for either a service
-- booking or a supplies order. Several attempts per order are allowed;
-- the successful one sets the order's payment_status.

CREATE TABLE payments (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id         uuid               REFERENCES bookings(id) ON DELETE RESTRICT,
    product_order_id   uuid               REFERENCES product_orders(id) ON DELETE RESTRICT,
    payer_user_id      uuid               NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    amount             money_inr          NOT NULL CHECK (amount > 0),
    instrument         payment_instrument NOT NULL,
    status             transaction_status NOT NULL DEFAULT 'created',
    gateway            text,                                   -- e.g. 'razorpay'; NULL for cash
    gateway_order_id   text,
    gateway_payment_id text               UNIQUE,
    failure_reason     text,
    refunded_amount    money_inr          NOT NULL DEFAULT 0,
    paid_at            timestamptz,
    created_at         timestamptz        NOT NULL DEFAULT now(),
    updated_at         timestamptz        NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(booking_id, product_order_id) = 1),
    CHECK (refunded_amount <= amount),
    CHECK (status NOT IN ('succeeded', 'refunded') OR paid_at IS NOT NULL),
    CHECK (instrument = 'cash' OR gateway IS NOT NULL)
);

CREATE INDEX payments_booking_idx       ON payments (booking_id)       WHERE booking_id IS NOT NULL;
CREATE INDEX payments_product_order_idx ON payments (product_order_id) WHERE product_order_id IS NOT NULL;

CREATE TRIGGER payments_set_updated_at
    BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
