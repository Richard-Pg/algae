-- AlgaeAI schema for Neon Postgres. Run once on an empty database.
-- Browsers never connect to the database: every read and write goes through
-- the backend, which connects as the owner and does its own ownership checks.
-- User accounts are in the neon_auth schema, managed by Neon Auth.

CREATE TABLE public.algae_species (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    genus VARCHAR(100) NOT NULL UNIQUE,
    common_species TEXT[],
    taxonomy JSONB,
    toxin JSONB,
    ecology JSONB,
    description TEXT,
    morphology TEXT,
    reference_images TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    "references" JSONB DEFAULT '[]'::jsonb,
    review_status TEXT NOT NULL DEFAULT 'reviewed'
        CONSTRAINT algae_species_review_status_check CHECK (review_status IN ('draft', 'reviewed')),
    image_credits JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE UNIQUE INDEX idx_algae_species_genus_lower ON public.algae_species (lower(genus));
CREATE INDEX idx_algae_species_review_status ON public.algae_species (review_status);

-- user_id is the Neon Auth user id, or NULL for anonymous identifications.
CREATE TABLE public.identification_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    filename TEXT,
    image_url TEXT,
    result JSONB NOT NULL,
    image_path TEXT,
    is_shared BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX idx_history_user_created ON public.identification_history (user_id, created_at DESC);

CREATE TABLE public.species_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    user_email TEXT,
    user_name TEXT,
    status TEXT DEFAULT 'pending'
        CONSTRAINT species_submissions_status_check
        CHECK (status IN ('pending', 'needs_revision', 'approved', 'rejected')),
    proposed_genus TEXT NOT NULL,
    proposed_species TEXT,
    location_found TEXT,
    user_notes TEXT,
    image_url TEXT,
    ai_analysis JSONB,
    admin_notes TEXT,
    reviewed_by TEXT,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    submitted_taxonomy JSONB DEFAULT '{}'::jsonb,
    submitted_toxin JSONB DEFAULT '{}'::jsonb,
    submitted_ecology JSONB DEFAULT '{}'::jsonb,
    submitted_references JSONB DEFAULT '[]'::jsonb,
    submitted_morphology TEXT,
    collection_date TEXT,
    sample_type TEXT,
    microscopy_method TEXT,
    contributor_confidence TEXT,
    image_path TEXT,
    identification_id UUID REFERENCES public.identification_history(id) ON DELETE SET NULL,
    published_image_url TEXT
);
CREATE INDEX idx_species_submissions_user_id ON public.species_submissions (user_id);
CREATE INDEX idx_species_submissions_status ON public.species_submissions (status);
CREATE INDEX idx_species_submissions_genus ON public.species_submissions (lower(proposed_genus));

CREATE TABLE public.admin_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Accounts from before the move to Neon. The first time someone signs in with
-- the same, verified email address, their old records are given to them.
CREATE TABLE public.legacy_users (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL,
    display_name TEXT,
    claimed_by UUID,
    claimed_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_legacy_users_email ON public.legacy_users (lower(email));

-- One-time tickets the backend hands to the `images` function (neon/functions/images),
-- which signs storage links. Only a hash of each ticket is kept.
CREATE TABLE public.storage_tickets (
    hash TEXT PRIMARY KEY,
    links JSONB NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
