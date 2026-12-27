-- The AI_ASSISTANTS module is the customer connecting their own assistant, so its name says so.
-- Only where the super admin hasn't renamed it. Modules are platform data, written in system
-- context only.
SELECT set_config('app.rls_system', 'on', true);--> statement-breakpoint
UPDATE "modules" SET "name_es" = 'Conexión con IA' WHERE "key" = 'AI_ASSISTANTS' AND "name_es" = 'Asistentes IA';--> statement-breakpoint
UPDATE "modules" SET "name_en" = 'AI connection' WHERE "key" = 'AI_ASSISTANTS' AND "name_en" = 'AI assistants';--> statement-breakpoint
SELECT set_config('app.rls_system', '', true);
