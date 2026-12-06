-- Expense ↔ document many-to-many mapping. Existing expenses and documents are untouched.
-- Run after supabase-feature-migration.sql and supabase-storage-documents-migration.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS public.expense_document_links (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
    document_id uuid NOT NULL REFERENCES public.trip_documents(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (expense_id, document_id)
);

ALTER TABLE public.expense_document_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Family can read expense document links" ON public.expense_document_links;
CREATE POLICY "Family can read expense document links"
ON public.expense_document_links FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.expenses e
        JOIN public.family_access a ON a.user_id = auth.uid()
        WHERE e.id = expense_document_links.expense_id
    )
);

DROP POLICY IF EXISTS "Family can add expense document links" ON public.expense_document_links;
CREATE POLICY "Family can add expense document links"
ON public.expense_document_links FOR INSERT TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.expenses e
        JOIN public.trip_documents d ON d.id = expense_document_links.document_id
        JOIN public.family_access a ON a.user_id = auth.uid()
        WHERE e.id = expense_document_links.expense_id
          AND e.trip_id = d.trip_id
    )
);

DROP POLICY IF EXISTS "Family can remove expense document links" ON public.expense_document_links;
CREATE POLICY "Family can remove expense document links"
ON public.expense_document_links FOR DELETE TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.expenses e
        JOIN public.family_access a ON a.user_id = auth.uid()
        WHERE e.id = expense_document_links.expense_id
    )
);

GRANT SELECT, INSERT, DELETE ON public.expense_document_links TO authenticated;
CREATE INDEX IF NOT EXISTS expense_document_links_document_id_idx
    ON public.expense_document_links(document_id);

COMMIT;
