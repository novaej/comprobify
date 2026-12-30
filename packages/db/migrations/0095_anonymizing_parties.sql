-- ADR-083: the operator anonymizes a client or provider on request (FR-MD-2, FR-MD-3). The entry
-- is marked; the activity log, which the app may not update, has its labels for the entry
-- replaced by this function, owned by the owner role and callable only in system context.
ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_action_check";--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "anonymized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "providers" ADD COLUMN "anonymized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_action_check" CHECK (action IN ('organization.created', 'organization.went_live', 'organization.imported', 'organization.twin_reset', 'organization.two_factor_requirement_changed', 'organization.settings_changed', 'branch.created', 'branch.updated', 'issue_point.created', 'issue_point.document_types_changed', 'issue_point.paused_changed', 'sequence.starting_set', 'certificate.uploaded', 'member.invited', 'member.invitation_revoked', 'member.joined', 'member.role_changed', 'member.removed', 'member.ownership_transferred', 'member.issue_points_changed', 'agreements.accepted', 'session.started', 'api_key.created', 'api_key.revoked', 'webhook_endpoint.created', 'webhook_endpoint.updated', 'webhook_endpoint.secret_rotated', 'webhook_endpoint.enabled', 'webhook_endpoint.disabled', 'webhook_endpoint.removed', 'assistant.authorized', 'assistant.revoked', 'subscription.plan_changed', 'subscription.billing_changed', 'subscription.price_changed', 'subscription.module_added', 'subscription.module_removed', 'subscription.limit_set', 'subscription.limit_cleared', 'entitlements.override_set', 'entitlements.override_cleared', 'payment.created', 'payment.reported', 'payment.cancelled', 'payment.verified', 'payment.rejected', 'payment.refunded', 'subscription.change_scheduled', 'subscription.cancelled', 'subscription.resumed', 'organization.suspended', 'organization.reactivated', 'subscription.renewal_due', 'subscription.grace_started', 'subscription.past_due', 'subscription.moved_to_free', 'payment.card_duplicate', 'payment.invoiced', 'payment.invoice_waived', 'payment.card_resolved', 'payment.repriced', 'subscription.custom_billing_started', 'subscription.moved_to_custom', 'subscription.module_complimentary', 'document.voided', 'stock.adjusted', 'stock.opening_set', 'stock.opening_imported', 'stock.counted', 'product.created', 'product.updated', 'product.active_changed', 'product.imported', 'client.created', 'client.updated', 'client.active_changed', 'client.imported', 'client.anonymized', 'provider.created', 'provider.updated', 'provider.active_changed', 'provider.anonymized', 'purchase_order.cancelled', 'sale_order.cancelled', 'sale_order.invoiced', 'receivable.payment_recorded', 'receivable.payment_voided', 'bulk.batch_started', 'data.exported'));
--> statement-breakpoint
CREATE FUNCTION public.app_anonymize_audit_labels(p_tenant_id uuid, p_actions text[], p_identification text, p_label text) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  changed integer;
BEGIN
  IF NOT public.app_is_system() THEN
    RAISE EXCEPTION 'app_anonymize_audit_labels needs system context' USING ERRCODE = '42501';
  END IF;
  IF p_identification IS NULL OR length(p_identification) < 3 THEN
    RAISE EXCEPTION 'An identification is required' USING ERRCODE = '22023';
  END IF;
  -- Labels read "<identification> · <name>": the entry's own events, and nothing else.
  UPDATE audit_events
    SET details = jsonb_set(details, '{label}', to_jsonb(p_label))
    WHERE tenant_id = p_tenant_id
      AND action = ANY(p_actions)
      AND left(details->>'label', length(p_identification) + 3) = p_identification || ' · ';
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION public.app_anonymize_audit_labels(uuid, text[], text, text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.app_anonymize_audit_labels(uuid, text[], text, text) TO comprobify_app, comprobify_system;
