-- 031: Read views for the apps.

-- Customer catalogue in the ServiceItem shape (src/lib/data/services.ts), plus
-- city columns so the app can filter: WHERE city_slug = 'kozhikode'.
-- Only services in live cities appear.
CREATE VIEW catalogue_services AS
SELECT s.slug                                     AS id,
       s.id                                       AS service_uuid,
       s.name,
       c.name                                     AS category,
       p.business_name                            AS provider_name,
       initcap(p.provider_type::text)             AS provider_type,
       l.name                                     AS location,
       s.price,
       CASE WHEN s.duration_minutes % 60 = 0 AND s.duration_minutes >= 120
            THEN (s.duration_minutes / 60) || ' hrs'
            ELSE s.duration_minutes || ' mins' END AS duration,
       s.rating_avg                               AS rating,
       s.review_count                             AS reviews,
       s.available_today,
       s.tag,
       s.description,
       s.inclusions,
       ci.id                                      AS city_id,
       ci.slug                                    AS city_slug,
       ci.name                                    AS city
  FROM services s
  JOIN partners p           ON p.id = s.partner_id
  JOIN service_categories c ON c.id = s.category_id
  JOIN localities l         ON l.id = p.base_locality_id
  JOIN cities ci            ON ci.id = p.city_id
 WHERE s.is_active
   AND s.deleted_at IS NULL
   AND p.verification_status = 'verified'
   AND ci.is_live;

-- Partner earnings summary for the Earnings tab.
CREATE VIEW partner_balances AS
SELECT p.id AS partner_id,
       COALESCE(sum(pl.amount), 0)                                                 AS withdrawable,
       COALESCE(sum(pl.amount) FILTER (WHERE pl.entry_type = 'job_earning'), 0)    AS lifetime_online_earnings,
       COALESCE(-sum(pl.amount) FILTER (WHERE pl.entry_type = 'cash_commission'), 0) AS commission_on_cash,
       COALESCE(-sum(pl.amount) FILTER (WHERE pl.entry_type = 'payout'), 0)
         - COALESCE(sum(pl.amount) FILTER (WHERE pl.entry_type = 'payout_reversal'), 0) AS total_paid_out
  FROM partners p
  LEFT JOIN partner_ledger pl ON pl.partner_id = p.id
 GROUP BY p.id;
