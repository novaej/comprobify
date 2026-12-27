-- ADR-078: a plan change's modules the new plan lacks, kept as add-ons when it applies.
ALTER TABLE "payments" ADD COLUMN "kept_module_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;
