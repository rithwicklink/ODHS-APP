-- Demo catalogue (DEVELOPMENT ONLY): the 8 sample services the web app used to
-- hard-code, as verified demo partners in Kozhikode. Loaded only with
--   python db/migrate.py up --demo
-- and refused when ENVIRONMENT=production.
--
-- Demo partner owners use phone numbers 70000 0000N. Every demo partner serves
-- every active Kozhikode locality.

CREATE TEMP TABLE demo_catalogue (
    n               int,
    owner_name      text,
    provider_type   provider_type,
    business_name   text,
    locality        text,
    category_code   text,
    slug            text,
    service_name    text,
    price           numeric,
    duration        smallint,
    rating          numeric,
    reviews         int,
    available_today boolean,
    tag             text,
    description     text,
    inclusions      text[]
) ON COMMIT DROP;

INSERT INTO demo_catalogue VALUES
(1, 'Anoop Varghese', 'agency', 'Calicut CoolTech AC Care', 'Thondayad Bypass', 'ac_repair',
 'ac-foam-wash', 'Split AC Foam-Jet Deep Service', 599, 60, 4.9, 340, true, 'Most Booked',
 'Complete indoor & outdoor unit foam-jet cleaning for better cooling and lower KSEB bills.',
 ARRAY['Filter, cooling coil & drain tray deep wash', 'Outdoor condenser jet cleaning',
       'Gas pressure & cooling temperature check', '30-day service warranty']),
(2, 'Fathima Rasheed', 'agency', 'Malabar Deep Cleaners', 'Mavoor Road', 'cleaning',
 'full-home-deep-clean', '2BHK Full Home Deep Cleaning', 2499, 240, 4.9, 512, true, 'Top Agency',
 'End-to-end mechanized scrubbing, bathroom descaling, kitchen degreasing, and balcony wash.',
 ARRAY['3 trained staff with industrial vacuum & scrubbers', 'Kitchen chimney exterior & cabinet wipe-down',
       '2 bathrooms complete acid-free descaling', 'Window grills, fans & floor polishing']),
(3, 'Shaji P.', 'individual', 'Shaji Plumbing Works', 'Eranhipaalam', 'plumbing',
 'pipe-leak-fix', 'Leaking Pipe & Tap Repair', 249, 45, 4.8, 215, true, '30m Arrival',
 'Quick inspection and repair of concealed or exposed pipe leaks, mixer taps, and angle valves.',
 ARRAY['Inspection & leak source detection', 'Tap washer / cartridge replacement',
       'Teflon sealing & pressure testing', 'Spare parts billed at actuals if needed']),
(4, 'Rajan K.', 'individual', 'Rajan K. (Master Electrician)', 'Nadakkavu', 'electrical',
 'switchboard-repair', 'Switchboard & MCB Repair', 199, 30, 4.9, 410, true, 'KSEB Licensed',
 'Safe repair or replacement of burnt sockets, regulators, modular switches, and tripping MCBs.',
 ARRAY['Circuit load & earthing check', 'Up to 3 switch/socket replacements',
       'Loose wiring & short-circuit troubleshooting']),
(5, 'Nizar Ahammed', 'agency', 'Zamorin Car & Sofa Spa', 'West Hill', 'cleaning',
 'car-interior-spa', 'Doorstep Car Interior & Wash', 699, 90, 4.8, 190, false, 'Eco Products',
 'Complete doorstep foam wash, vacuuming, dashboard polish, and seat stain removal.',
 ARRAY['Exterior snow-foam wash & wax', 'Deep seat & carpet vacuuming', 'Dashboard, trim & tyre dressing']),
(6, 'Suresh Babu', 'agency', 'ElectroFix Malabar Solutions', 'Kallai Road', 'electrical',
 'inverter-install', 'Inverter & Battery Installation', 499, 90, 4.8, 275, true, 'Verified Pro',
 'Single or double battery inverter setup with dedicated backup line integration to your DB.',
 ARRAY['Inverter & battery terminal setup', 'Distribution board phase wiring', 'Backup load & changeover testing']),
(7, 'Jayan M.', 'agency', 'AquaFlow Plumbing Syndicate', 'Meenchanda', 'plumbing',
 'water-tank-clean', 'Overhead Water Tank Cleaning', 799, 75, 4.9, 320, false, '6-Stage Wash',
 'Hygienic 6-stage mechanized dewatering, sludge removal, high-pressure jet wash & UV treatment.',
 ARRAY['Up to 1500L tank capacity', 'Sludge vacuuming & high-pressure wall wash',
       'Anti-bacterial food-grade sanitization']),
(8, 'Biju Thomas', 'individual', 'BreezeCare AC & Fridge Pros', 'Kovoor', 'ac_repair',
 'ac-gas-refill', 'AC Gas Refill & Leak Check', 1899, 90, 4.7, 165, true, 'Same Day Fix',
 'Nitrogen leak testing, vacuuming, and full R32/R410A refrigerant refill for split or window ACs.',
 ARRAY['Nitrogen pressure leak detection', 'Minor brazing & flare nut tightening',
       'Complete gas top-up & cooling check']);

-- partner owners
INSERT INTO users (phone, phone_verified_at, full_name)
SELECT '700000000' || n, now(), owner_name FROM demo_catalogue;

-- verified partners
INSERT INTO partners (owner_user_id, provider_type, business_name, owner_name, phone, city_id, base_locality_id,
                      staff_count, experience_years, verification_status, verified_at, rating_avg, rating_count)
SELECT u.id, d.provider_type, d.business_name, d.owner_name, u.phone, c.id, l.id,
       CASE WHEN d.provider_type = 'agency' THEN 5 END,
       CASE WHEN d.provider_type = 'individual' THEN 10 END,
       'verified', now(), d.rating, d.reviews
  FROM demo_catalogue d
  JOIN users u      ON u.phone = '700000000' || d.n
  JOIN cities c     ON c.slug = 'kozhikode'
  JOIN localities l ON l.city_id = c.id AND l.name = d.locality;

INSERT INTO partner_categories (partner_id, category_id)
SELECT p.id, sc.id
  FROM demo_catalogue d
  JOIN partners p            ON p.business_name = d.business_name
  JOIN service_categories sc ON sc.code = d.category_code;

INSERT INTO partner_service_areas (partner_id, locality_id)
SELECT p.id, l.id
  FROM demo_catalogue d
  JOIN partners p   ON p.business_name = d.business_name
  JOIN localities l ON l.city_id = p.city_id AND l.is_active;

INSERT INTO services (partner_id, category_id, slug, name, price, duration_minutes, tag, description,
                      inclusions, available_today, rating_avg, review_count)
SELECT p.id, sc.id, d.slug, d.service_name, d.price, d.duration, d.tag, d.description,
       d.inclusions, d.available_today, d.rating, d.reviews
  FROM demo_catalogue d
  JOIN partners p            ON p.business_name = d.business_name
  JOIN service_categories sc ON sc.code = d.category_code;
