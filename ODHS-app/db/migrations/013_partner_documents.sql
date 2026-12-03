-- 013: partner_documents. KYC documents (Aadhaar, PAN, KSEB licence, GST,
-- bank proof). The required set depends on provider type and categories
-- (see documentsFor() in partner-app/src/data/seed.ts).

CREATE TABLE partner_documents (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id       uuid            NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    kind             document_kind   NOT NULL,
    label            text            NOT NULL,
    is_required      boolean         NOT NULL DEFAULT true,
    status           document_status NOT NULL DEFAULT 'not_uploaded',
    file_url         text,
    document_number  text,                     -- store masked, e.g. XXXX-XXXX-1234
    uploaded_at      timestamptz,
    reviewed_by      uuid            REFERENCES users(id),
    reviewed_at      timestamptz,
    rejection_reason text,
    created_at       timestamptz     NOT NULL DEFAULT now(),
    updated_at       timestamptz     NOT NULL DEFAULT now(),
    UNIQUE (partner_id, kind),
    CHECK ((status = 'not_uploaded') = (file_url IS NULL)),
    CHECK (status <> 'rejected' OR rejection_reason IS NOT NULL)
);

-- Ops review queue.
CREATE INDEX partner_documents_review_idx ON partner_documents (created_at) WHERE status = 'pending_review';

CREATE TRIGGER partner_documents_set_updated_at
    BEFORE UPDATE ON partner_documents FOR EACH ROW EXECUTE FUNCTION set_updated_at();
