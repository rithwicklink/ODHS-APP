-- Demo data, part 2 (DEVELOPMENT ONLY; runs after 001_demo_catalogue.sql).
--   python db/migrate.py up --demo
--
-- 1. Service areas: each demo provider serves its own locality and a few
--    nearby ones (Malabar Deep Cleaners still covers all of Kozhikode), so the
--    Services page location filter shows different results per area.
-- 2. More services for some providers ("More from this provider").
-- 3. Demo customers (phones 71000 0000N) with completed past bookings and a
--    review each. The reviews trigger recalculates every demo service's and
--    partner's rating from these reviews, replacing the sample numbers.

-- 1. service areas ---------------------------------------------------------------

CREATE TEMP TABLE demo_areas (business_name text, localities text[]) ON COMMIT DROP;
INSERT INTO demo_areas VALUES
('Calicut CoolTech AC Care',      ARRAY['Thondayad Bypass', 'Mavoor Road', 'Kovoor', 'Palayam', 'Nadakkavu']),
('Shaji Plumbing Works',          ARRAY['Eranhipaalam', 'Nadakkavu', 'West Hill', 'Mavoor Road']),
('Rajan K. (Master Electrician)', ARRAY['Nadakkavu', 'West Hill', 'Eranhipaalam', 'SM Street', 'Palayam']),
('Zamorin Car & Sofa Spa',        ARRAY['West Hill', 'Nadakkavu', 'Eranhipaalam']),
('ElectroFix Malabar Solutions',  ARRAY['Kallai Road', 'Meenchanda', 'Palayam', 'SM Street', 'Mavoor Road']),
('AquaFlow Plumbing Syndicate',   ARRAY['Meenchanda', 'Kallai Road', 'Palayam']),
('BreezeCare AC & Fridge Pros',   ARRAY['Kovoor', 'Thondayad Bypass', 'Mavoor Road']);

DELETE FROM partner_service_areas a
 USING partners p, demo_areas d
 WHERE a.partner_id = p.id AND p.business_name = d.business_name;

INSERT INTO partner_service_areas (partner_id, locality_id)
SELECT p.id, l.id
  FROM demo_areas d
  JOIN partners p   ON p.business_name = d.business_name
  JOIN localities l ON l.city_id = p.city_id AND l.name = ANY (d.localities);

-- 2. more services -----------------------------------------------------------------

INSERT INTO services (partner_id, category_id, slug, name, price, duration_minutes, tag, description, inclusions,
                      available_today)
SELECT p.id, p_cat.category_id, x.slug, x.name, x.price, x.minutes, x.tag, x.description, x.inclusions, x.today
  FROM (VALUES
    ('Malabar Deep Cleaners', 'sofa-shampoo', 'Sofa & Carpet Shampooing', 899, 120, NULL::text,
     'Foam shampoo and hot-water extraction for fabric sofas, cushions and carpets.',
     ARRAY['Up to 5-seater sofa', 'Stain pre-treatment', 'Quick-dry extraction'], true),
    ('Malabar Deep Cleaners', 'bathroom-deep-clean', 'Bathroom Deep Cleaning', 499, 60, NULL,
     'Acid-free descaling of tiles, fittings, mirrors and the exhaust fan.',
     ARRAY['Hard-water stain removal', 'Fittings & mirror polish', 'Floor scrub & disinfection'], true),
    ('Rajan K. (Master Electrician)', 'fan-installation', 'Ceiling Fan Installation', 249, 45, NULL,
     'Fitting of a new ceiling fan, or replacement of an old one, with regulator wiring.',
     ARRAY['Hook & canopy check', 'Fan assembly & balancing', 'Regulator connection'], true),
    ('Calicut CoolTech AC Care', 'ac-installation', 'Split AC Installation', 1299, 120, NULL,
     'Wall mounting of indoor and outdoor units with copper piping up to 3 metres.',
     ARRAY['Indoor & outdoor unit mounting', 'Up to 3 m copper piping', 'Drain line & test run'], true),
    ('AquaFlow Plumbing Syndicate', 'motor-pump-repair', 'Water Motor & Pump Repair', 399, 60, NULL,
     'Diagnosis and repair of water motors that will not start, run dry or leak.',
     ARRAY['Starter & capacitor check', 'Seal & impeller inspection', 'Priming and test run'], false)
  ) AS x(business_name, slug, name, price, minutes, tag, description, inclusions, today)
  JOIN partners p ON p.business_name = x.business_name
  JOIN LATERAL (SELECT category_id FROM partner_categories pc WHERE pc.partner_id = p.id LIMIT 1) p_cat ON true;

-- 3. demo customers, completed bookings and reviews ---------------------------------------

INSERT INTO users (phone, phone_verified_at, full_name)
SELECT '710000000' || k, now(), name
  FROM (VALUES (1, 'Asha Menon'), (2, 'Rahul Nair'), (3, 'Fathima Koya'), (4, 'Vivek Das'),
               (5, 'Neethu Joseph'), (6, 'Arjun Prakash')) AS c(k, name);

CREATE TEMP TABLE demo_review_text (category_code text, k int, rating smallint, comment text) ON COMMIT DROP;
INSERT INTO demo_review_text VALUES
('cleaning', 1, 5, 'Team arrived on time and the place looks brand new. Very thorough.'),
('cleaning', 2, 5, 'Kitchen tiles finally clean after years. Worth every rupee.'),
('cleaning', 3, 4, 'Good work overall. Missed a couple of corners but fixed them when I pointed it out.'),
('cleaning', 4, 5, 'Polite staff, and they brought all their own equipment.'),
('cleaning', 5, 4, 'Took a little longer than promised, but the result was great.'),
('cleaning', 6, 3, 'Decent job. The bathroom was spotless, the balcony could have been better.'),
('plumbing', 1, 5, 'Found the leak in minutes and fixed it properly. No mess left behind.'),
('plumbing', 2, 4, 'Reasonable price and quick work. Spare parts were billed fairly.'),
('plumbing', 3, 5, 'Came within the slot and explained the problem clearly.'),
('plumbing', 4, 5, 'Very professional, tested everything before leaving.'),
('plumbing', 5, 3, 'Fixed the problem but arrived near the end of the slot.'),
('plumbing', 6, 4, 'Good service, will call again.'),
('electrical', 1, 5, 'Neat wiring work and checked the earthing too. Felt safe.'),
('electrical', 2, 5, 'Replaced three burnt sockets quickly. Fair price.'),
('electrical', 3, 4, 'Knows his work. Had to wait a bit for a spare part.'),
('electrical', 4, 5, 'Explained what caused the MCB to trip. Very helpful.'),
('electrical', 5, 4, 'Good job, cleaned up after the work.'),
('electrical', 6, 3, 'Work was fine but he called twice to find the house.'),
('ac_repair', 1, 5, 'Cooling is like new again. Very clean work on the indoor unit.'),
('ac_repair', 2, 4, 'Good service, showed me the dirty filter before and after.'),
('ac_repair', 3, 5, 'On time and polite. Covered the furniture before washing.'),
('ac_repair', 4, 5, 'Fixed the gas leak that two others could not find.'),
('ac_repair', 5, 4, 'Good work. A bit of water dripped on the floor, wiped it up.'),
('ac_repair', 6, 3, 'Okay service, cooling improved but took longer than expected.');

-- Every demo service gets 3 to 6 completed bookings, each from a different demo customer.
WITH svc AS (
    SELECT s.id, s.name, s.category_id, s.price, s.duration_minutes, s.partner_id, p.city_id,
           row_number() OVER (ORDER BY s.slug) AS sn
      FROM services s
      JOIN partners p ON p.id = s.partner_id
      JOIN users o    ON o.id = p.owner_user_id
     WHERE o.phone LIKE '70000000%'
), plan AS (
    SELECT svc.*, g.k, (current_date - (g.k * 9 + svc.sn)::int) AS day
      FROM svc
      CROSS JOIN LATERAL generate_series(1, 3 + (svc.sn % 4)::int) AS g(k)
), timed AS (
    SELECT plan.*, slot.id AS slot_id,
           ((plan.day + slot.starts_at) AT TIME ZONE 'Asia/Kolkata') AS starts
      FROM plan
      CROSS JOIN LATERAL (
          SELECT id, starts_at FROM time_slots
           WHERE is_active AND NOT is_express
           ORDER BY sort_order, id
          OFFSET ((plan.k + plan.sn) % 5) LIMIT 1
      ) AS slot
)
INSERT INTO bookings (code, customer_id, service_id, partner_id, service_name, category_id, amount,
                      scheduled_date, time_slot_id, address_text, city_id, contact_phone,
                      payment_method, payment_status, status, start_otp,
                      accepted_at, started_at, completed_at, created_at)
SELECT 'KC-9' || lpad((t.sn * 10 + t.k)::text, 4, '0'), u.id, t.id, t.partner_id, t.name, t.category_id, t.price,
       t.day, t.slot_id, 'Demo address, Kozhikode', t.city_id, u.phone,
       'pay_after', 'collected', 'completed', '1234',
       t.starts - interval '1 day', t.starts + interval '20 minutes',
       t.starts + make_interval(mins => t.duration_minutes + 20), t.starts - interval '1 day'
  FROM timed t
  JOIN users u ON u.phone = '710000000' || t.k;

INSERT INTO reviews (booking_id, rating, comment, created_at)
SELECT b.id, r.rating, r.comment, b.completed_at + interval '3 hours'
  FROM bookings b
  JOIN service_categories sc ON sc.id = b.category_id
  JOIN users u               ON u.id = b.customer_id AND u.phone LIKE '71000000%'
  JOIN demo_review_text r    ON r.category_code = sc.code
                            AND r.k = ((substring(b.code FROM 4)::int / 10) + substring(b.code FROM 4)::int) % 6 + 1
 WHERE b.code LIKE 'KC-9%';
