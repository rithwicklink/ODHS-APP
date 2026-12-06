-- End-to-end check of the schema. Runs inside a transaction and rolls back.
-- From backend/:  python db/migrate.py test   (or psql -f db/tests/smoke_test.sql)
BEGIN;

-- Expect a statement to fail with a given SQLSTATE.
CREATE FUNCTION pg_temp.expect_fail(sql text, state text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE sql;
    RAISE EXCEPTION 'expected failure (%) but succeeded: %', state, sql;
EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> state THEN RAISE EXCEPTION 'expected % got % (%): %', state, SQLSTATE, SQLERRM, sql; END IF;
END $$;

-- phone-OTP user, Google user who later verified a phone, Google-only admin
INSERT INTO users (id, phone, phone_verified_at, email, email_verified_at, full_name) VALUES
    ('00000000-0000-0000-0000-00000000000a', '9876543210', now(), NULL,               NULL,  'Owner'),
    ('00000000-0000-0000-0000-00000000000c', '9123456780', now(), 'cust@gmail.com',   now(), 'Customer'),
    ('00000000-0000-0000-0000-0000000000ad', NULL,         NULL,  'OPS@need.example', now(), 'Ops');
-- every user needs a phone or an email; emails are unique regardless of case
SELECT pg_temp.expect_fail($$INSERT INTO users (full_name) VALUES ('Nobody')$$, '23514');
SELECT pg_temp.expect_fail($$INSERT INTO users (email) VALUES ('ops@need.example')$$, '23505');

-- Google account linking: one Google `sub` per user, one user per `sub`
INSERT INTO oauth_accounts (user_id, provider, provider_user_id, email, email_verified)
VALUES ('00000000-0000-0000-0000-00000000000c', 'google', '108234567890123456789', 'cust@gmail.com', true);
SELECT pg_temp.expect_fail($$INSERT INTO oauth_accounts (user_id, provider, provider_user_id)
    VALUES ('00000000-0000-0000-0000-0000000000ad', 'google', '108234567890123456789')$$, '23505');
SELECT pg_temp.expect_fail($$INSERT INTO oauth_accounts (user_id, provider, provider_user_id)
    VALUES ('00000000-0000-0000-0000-00000000000c', 'google', '999')$$, '23505');

-- sign-in attempt: redirect -> callback -> exchange
INSERT INTO oauth_logins (id, state_hash, code_verifier, nonce, client_app, redirect_after, expires_at)
VALUES ('00000000-0000-0000-0000-00000000001a', 'h-state', 'v', 'n', 'partner_app', 'needpartner://auth', now() + interval '10 minutes');
-- a callback must end with either a user or an error
SELECT pg_temp.expect_fail($$UPDATE oauth_logins SET callback_at = now()$$, '23514');
-- an exchange code needs its expiry
SELECT pg_temp.expect_fail($$UPDATE oauth_logins SET callback_at = now(), user_id = '00000000-0000-0000-0000-00000000000c',
    exchange_code_hash = 'h-code'$$, '23514');
UPDATE oauth_logins SET callback_at = now(), user_id = '00000000-0000-0000-0000-00000000000c', is_new_user = false,
       exchange_code_hash = 'h-code', exchange_expires_at = now() + interval '60 seconds';
UPDATE oauth_logins SET exchanged_at = now();
INSERT INTO auth_sessions (user_id, login_method, client_app, refresh_token_hash, expires_at)
VALUES ('00000000-0000-0000-0000-00000000000c', 'google', 'partner_app', 'h-refresh', now() + interval '30 days');

-- a second, not-yet-live city
INSERT INTO cities (slug, name, state) VALUES ('kochi', 'Kochi', 'Kerala');
INSERT INTO localities (city_id, name) SELECT id, 'Edappally' FROM cities WHERE slug = 'kochi';

-- a partner's base locality must be inside the partner's city
SELECT pg_temp.expect_fail($$INSERT INTO partners (owner_user_id, provider_type, business_name, owner_name, phone, city_id, base_locality_id)
    VALUES ('00000000-0000-0000-0000-00000000000a', 'individual', 'X', 'X', '9876543210',
            (SELECT id FROM cities WHERE slug = 'kozhikode'), (SELECT id FROM localities WHERE name = 'Edappally'))$$, '23503');
-- a city cannot be live without a launch date
SELECT pg_temp.expect_fail($$UPDATE cities SET is_live = true WHERE slug = 'kochi'$$, '23514');

INSERT INTO partners (id, owner_user_id, provider_type, business_name, owner_name, phone, city_id, base_locality_id, staff_count)
VALUES ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'agency',
        'Malabar Deep Cleaners', 'Owner', '9876543210', (SELECT id FROM cities WHERE slug = 'kozhikode'),
        (SELECT id FROM localities WHERE name = 'Mavoor Road'), 12);

-- an individual-only field on an agency is rejected
SELECT pg_temp.expect_fail($$UPDATE partners SET experience_years = 5$$, '23514');
-- cannot go online before KYC is verified
SELECT pg_temp.expect_fail($$UPDATE partners SET is_online = true$$, '23514');
UPDATE partners SET verification_status = 'verified', verified_at = now(), is_online = true;

INSERT INTO partner_documents (partner_id, kind, label) VALUES
    ('00000000-0000-0000-0000-0000000000a1', 'aadhaar', 'Aadhaar card (owner)');
SELECT pg_temp.expect_fail($$UPDATE partner_documents SET status = 'pending_review'$$, '23514');  -- no file

INSERT INTO team_members (id, partner_id, name, phone, skill_id)
VALUES ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1', 'Anwar', '9800000001',
        (SELECT id FROM service_categories WHERE code = 'cleaning'));

INSERT INTO services (id, partner_id, category_id, slug, name, price, duration_minutes, tag, inclusions)
VALUES ('00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000000a1',
        (SELECT id FROM service_categories WHERE code = 'cleaning'),
        'full-home-deep-clean', '2BHK Full Home Deep Cleaning', 2499, 240, 'Top Agency',
        ARRAY['3 trained staff', 'Kitchen degreasing']);

-- catalogue view returns the ServiceItem shape
DO $$ DECLARE r record; BEGIN
    SELECT * INTO STRICT r FROM catalogue_services WHERE id = 'full-home-deep-clean';
    ASSERT r.provider_type = 'Agency' AND r.duration = '4 hrs' AND r.location = 'Mavoor Road'
       AND r.city_slug = 'kozhikode', 'catalogue view shape';
END $$;

-- services in a city that is not live yet are hidden from the catalogue
DO $$ BEGIN
    UPDATE cities SET is_live = false WHERE slug = 'kozhikode';
    ASSERT NOT EXISTS (SELECT 1 FROM catalogue_services), 'non-live city hidden';
    UPDATE cities SET is_live = true WHERE slug = 'kozhikode';
END $$;

-- customer books (pay after service)
SET LOCAL app.actor_type = 'customer';
INSERT INTO bookings (id, code, customer_id, service_id, service_name, category_id, amount, scheduled_date,
                      time_slot_id, address_text, contact_phone, city_id, payment_method, payment_status, start_otp)
SELECT '00000000-0000-0000-0000-0000000000b1', 'KC-8492', '00000000-0000-0000-0000-00000000000c', s.id, s.name,
       s.category_id, s.price, current_date, (SELECT id FROM time_slots WHERE sort_order = 1),
       'Nadakkavu, Kozhikode', '9123456780', (SELECT id FROM cities WHERE slug = 'kozhikode'), 'pay_after', 'pay_after_service', '4821'
  FROM services s WHERE s.slug = 'full-home-deep-clean';

-- pay_after booking cannot be marked 'pending'
SELECT pg_temp.expect_fail($$UPDATE bookings SET payment_status = 'pending'$$, '23514');
-- cannot accept without a partner
SELECT pg_temp.expect_fail($$UPDATE bookings SET status = 'accepted'$$, '23514');

-- ping -> accept
INSERT INTO booking_offers (booking_id, partner_id, distance_km, expires_at)
VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 2.4, now() + interval '30 seconds');
SET LOCAL app.actor_type = 'partner';
UPDATE booking_offers SET status = 'accepted', responded_at = now();
UPDATE bookings SET status = 'accepted', partner_id = '00000000-0000-0000-0000-0000000000a1', accepted_at = now(),
                    assigned_member_id = '00000000-0000-0000-0000-0000000000e1';

-- review not allowed before completion
SELECT pg_temp.expect_fail($$INSERT INTO reviews (booking_id, rating) VALUES ('00000000-0000-0000-0000-0000000000b1', 5)$$, '23514');

UPDATE bookings SET status = 'in_progress', started_at = now();
UPDATE bookings SET status = 'completed', completed_at = now(), payment_status = 'collected';

DO $$ DECLARE b record; BEGIN
    SELECT * INTO b FROM bookings WHERE code = 'KC-8492';
    ASSERT b.commission_amount = 374.85 AND b.partner_earning = 2124.15, 'commission math';
    ASSERT (SELECT count(*) FROM booking_events WHERE booking_id = b.id) = 4, 'status history';
    ASSERT (SELECT actor_type FROM booking_events WHERE booking_id = b.id AND to_status = 'searching') = 'customer', 'actor';
END $$;

-- review -> rating aggregates
INSERT INTO reviews (booking_id, rating, comment) VALUES ('00000000-0000-0000-0000-0000000000b1', 4, 'Good');
DO $$ BEGIN
    ASSERT (SELECT rating_avg FROM services WHERE slug = 'full-home-deep-clean') = 4.00, 'service rating';
    ASSERT (SELECT rating_count FROM partners) = 1, 'partner rating count';
    ASSERT (SELECT customer_id FROM reviews) = '00000000-0000-0000-0000-00000000000c', 'review filled from booking';
END $$;

-- ledger: cash job -> commission owed; then an online job earning and a payout
INSERT INTO partner_ledger (partner_id, entry_type, amount, booking_id)
SELECT partner_id, 'cash_commission', -commission_amount, id FROM bookings WHERE code = 'KC-8492';
SELECT pg_temp.expect_fail($$INSERT INTO partner_ledger (partner_id, entry_type, amount, booking_id)
    SELECT partner_id, 'cash_commission', -commission_amount, id FROM bookings WHERE code = 'KC-8492'$$, '23505');  -- no double posting
INSERT INTO partner_ledger (partner_id, entry_type, amount, note)
VALUES ('00000000-0000-0000-0000-0000000000a1', 'adjustment', 1000, 'Opening balance');

INSERT INTO partner_bank_accounts (id, partner_id, account_holder, account_number_encrypted, account_last4, ifsc)
VALUES ('00000000-0000-0000-0000-0000000000ba', '00000000-0000-0000-0000-0000000000a1', 'Malabar Deep Cleaners',
        '\x00', '4321', 'SBIN0070123');
INSERT INTO payouts (id, partner_id, bank_account_id, amount)
VALUES ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000ba', 500);
INSERT INTO partner_ledger (partner_id, entry_type, amount, payout_id)
VALUES ('00000000-0000-0000-0000-0000000000a1', 'payout', -500, '00000000-0000-0000-0000-0000000000f1');
SELECT pg_temp.expect_fail($$UPDATE payouts SET status = 'paid', paid_at = now()$$, '23514');   -- needs UTR
UPDATE payouts SET status = 'paid', paid_at = now(), reference = 'UTR 1234 5678';
SELECT pg_temp.expect_fail($$DELETE FROM partner_ledger$$, '23001');                              -- append-only

DO $$ BEGIN
    ASSERT (SELECT withdrawable FROM partner_balances) = 125.15, 'balance = 1000 - 374.85 - 500';
    ASSERT (SELECT total_paid_out FROM partner_balances) = 500, 'paid out';
END $$;

-- supplies: cart -> order -> payment
INSERT INTO sellers (id, name, city_id, locality_id) VALUES
    ('00000000-0000-0000-0000-0000000005e0', 'Malabar Cleaning Supplies', (SELECT id FROM cities WHERE slug = 'kozhikode'),
     (SELECT id FROM localities WHERE name = 'Mavoor Road'));
INSERT INTO products (id, seller_id, category_id, slug, name, unit, price, original_price, stock_quantity)
VALUES ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000005e0',
        (SELECT id FROM product_categories WHERE code = 'cleaning'), 'spin-mop-set', 'Spin Mop Set', '1 Set + 2 Refills', 799, 1099, 5);
SELECT pg_temp.expect_fail($$UPDATE products SET original_price = 500$$, '23514');   -- MRP below price
INSERT INTO cart_items (user_id, product_id, quantity) VALUES ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-0000000000d1', 2);

INSERT INTO product_orders (id, code, customer_id, delivery_address, city_id, payment_method, item_total, delivery_fee)
VALUES ('00000000-0000-0000-0000-0000000000c1', 'ORD-1001', '00000000-0000-0000-0000-00000000000c', 'Nadakkavu',
        (SELECT id FROM cities WHERE slug = 'kozhikode'), 'cod', 1598, 40);
SELECT pg_temp.expect_fail($$UPDATE product_orders SET payment_method = 'pay_after'$$, '23514');
INSERT INTO product_order_items (order_id, product_id, seller_id, product_name, unit, unit_price, quantity)
VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000005e0',
        'Spin Mop Set', '1 Set + 2 Refills', 799, 2);
INSERT INTO payments (product_order_id, payer_user_id, amount, instrument, status, paid_at)
VALUES ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000c', 1638, 'cash', 'succeeded', now());
SELECT pg_temp.expect_fail($$INSERT INTO payments (booking_id, product_order_id, payer_user_id, amount, instrument)
    VALUES ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000c', 1, 'cash')$$, '23514');

DO $$ BEGIN
    ASSERT (SELECT total FROM product_orders) = 1638, 'order total';
    ASSERT (SELECT line_total FROM product_order_items) = 1598, 'line total';
END $$;

-- deleting a team member clears the assignment but keeps the booking's partner
DELETE FROM team_members;
DO $$ BEGIN
    ASSERT (SELECT assigned_member_id IS NULL AND partner_id IS NOT NULL FROM bookings), 'member delete';
END $$;

\echo 'SMOKE TEST PASSED'
ROLLBACK;
