-- IndNetGlobal production test-data cleanup (scoped, single transaction).
-- Deletes ONLY the 11 inspected QA/verify organizations, their 11 users and
-- all dependent rows. Real accounts (personal workspace, platform owner and
-- platform admin) and platform configuration are preserved.
-- Run: sudo -u postgres psql -d indnetglobal -v ON_ERROR_STOP=1 -f cleanup.sql
BEGIN;

-- ============================ scope =========================================
CREATE TEMP TABLE _torgs(id text) ON COMMIT DROP;
INSERT INTO _torgs VALUES
 ('f661b888-d0c8-4a06-a4cd-44622ed79187'), -- Verify Harness Org
 ('f2182d4c-5339-4aa8-95db-7feb64a589e7'), -- QA Org 1794380283879
 ('ec6ffab5-8dfd-4b98-bbc0-5d0102dd6e2c'), -- QA Org 1794380396521 Pvt Ltd
 ('0dd30467-548e-4991-b140-eb98435b821a'), -- QA Org 1794380654681 Pvt Ltd
 ('f378a8de-c61c-4bee-a836-2307d6f9abec'), -- QA BUYER Corp 1794381142197
 ('d546c902-89b2-4d2c-a2fc-19b5c500580e'), -- QA SUPPLIER Corp 1794381150415
 ('83af8a39-ddca-4399-9912-097ef280aa2c'), -- QA BUYER Corp 1794381987060
 ('abd4bf7c-4edc-4e45-bda8-efb5dc59569b'), -- QA SUPPLIER Corp 1794381990401
 ('2f5f5808-a61e-4ae4-893e-0589a3cb412b'), -- IndNet Platform Team (qa.platform.admin.test)
 ('0bd85af0-7a66-402d-8397-ca0e5015571a'), -- Verify Harness Org
 ('adf87827-3f47-4b16-9ad8-0f04f71c9d3b'); -- Verify Harness Org

CREATE TEMP TABLE _tusers ON COMMIT DROP AS
SELECT id::text AS id FROM iam_users
WHERE email LIKE 'qa.%@indnet.in' OR email LIKE 'verify.%@indnet.in';

CREATE TEMP TABLE _tids ON COMMIT DROP AS
SELECT id FROM _torgs UNION SELECT id FROM _tusers;

-- ======================= safety assertions ==================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM iam_users
    WHERE id::text IN (SELECT id FROM _tusers)
      AND email IN ('manojmahatohindu@gmail.com','indnetglobal@gmail.com','platform.admin@indnet.in')
  ) THEN
    RAISE EXCEPTION 'SAFETY ABORT: real account in test-user scope';
  END IF;
  IF EXISTS (
    SELECT 1 FROM _torgs
    WHERE id IN ('0e80287d-b2e2-4965-b289-28edc1e71823','00000000-0000-4000-8000-000000000001')
  ) THEN
    RAISE EXCEPTION 'SAFETY ABORT: real organization in test-org scope';
  END IF;
  IF (SELECT count(*) FROM _tusers) <> 11 THEN
    RAISE EXCEPTION 'SAFETY ABORT: expected 11 test users, got %', (SELECT count(*) FROM _tusers);
  END IF;
  IF (SELECT count(*) FROM _torgs) <> 11 THEN
    RAISE EXCEPTION 'SAFETY ABORT: expected 11 test orgs';
  END IF;
END $$;

-- ================= capture intermediate ids =================================
CREATE TEMP TABLE _tproducts ON COMMIT DROP AS
  SELECT id::text AS id FROM catalog_products WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tcategories ON COMMIT DROP AS
  SELECT id::text AS id FROM catalog_categories WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tconversations ON COMMIT DROP AS
  SELECT id::text AS id FROM chat_conversations
  WHERE organization_id::text IN (SELECT id FROM _torgs)
     OR created_by::text IN (SELECT id FROM _tusers);
CREATE TEMP TABLE _tprofiles ON COMMIT DROP AS
  SELECT id::text AS id FROM company_profiles WHERE org_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tinquiries ON COMMIT DROP AS
  SELECT id::text AS id FROM inquiries WHERE buyer_org_id::text IN (SELECT id FROM _torgs) OR supplier_org_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tpos ON COMMIT DROP AS
  SELECT id::text AS id FROM procurement_purchase_orders WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tquotes ON COMMIT DROP AS
  SELECT id::text AS id FROM procurement_quotes WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tblueprints ON COMMIT DROP AS
  SELECT id::text AS id FROM procurement_blueprints WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _twarehouses ON COMMIT DROP AS
  SELECT id::text AS id FROM inventory_warehouses WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _titems ON COMMIT DROP AS
  SELECT id::text AS id FROM inventory_items WHERE warehouse_id::text IN (SELECT id FROM _twarehouses);
CREATE TEMP TABLE _tdocuments ON COMMIT DROP AS
  SELECT id::text AS id FROM documents WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tpolicies ON COMMIT DROP AS
  SELECT id::text AS id FROM procurement_approval_policies WHERE organization_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tsprofiles ON COMMIT DROP AS
  SELECT id::text AS id FROM public_supplier_profiles WHERE org_id::text IN (SELECT id FROM _torgs);
CREATE TEMP TABLE _tbomitems ON COMMIT DROP AS
  SELECT id::text AS id FROM procurement_bom_items WHERE blueprint_id::text IN (SELECT id FROM _tblueprints);

-- ========================= child rows =======================================
DELETE FROM catalog_attribute_values WHERE product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM catalog_attributes WHERE category_id::text IN (SELECT id FROM _tcategories);
DELETE FROM catalog_price_tiers WHERE product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM catalog_product_images WHERE product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM catalog_product_variants WHERE product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM catalog_specifications WHERE product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM catalog_supplier_product_links WHERE product_id::text IN (SELECT id FROM _tproducts) OR supplier_id::text IN (SELECT id FROM _torgs);

-- Pure-test conversations go entirely; in mixed conversations (real owner +
-- test user) only the test user's messages and participation are removed.
DELETE FROM chat_messages WHERE conversation_id::text IN (SELECT id FROM _tconversations) OR sender_id::text IN (SELECT id FROM _tusers);
DELETE FROM chat_participants WHERE conversation_id::text IN (SELECT id FROM _tconversations) OR user_id::text IN (SELECT id FROM _tusers);

DELETE FROM company_addresses WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM company_bank_details WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM company_certifications WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM company_contacts WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM company_documents WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM capabilities WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM product_specializations WHERE company_id::text IN (SELECT id FROM _tprofiles);
DELETE FROM reviews WHERE company_id::text IN (SELECT id FROM _tprofiles);

DELETE FROM document_versions WHERE document_id::text IN (SELECT id FROM _tdocuments);
DELETE FROM document_access WHERE document_id::text IN (SELECT id FROM _tdocuments);
DELETE FROM document_watermarks WHERE document_id::text IN (SELECT id FROM _tdocuments);

DELETE FROM inquiry_replies WHERE inquiry_id::text IN (SELECT id FROM _tinquiries);

DELETE FROM procurement_supplier_product_matches WHERE bom_item_id::text IN (SELECT id FROM _tbomitems) OR supplier_profile_id::text IN (SELECT id FROM _tsprofiles);
DELETE FROM procurement_order_items WHERE purchase_order_id::text IN (SELECT id FROM _tpos);
DELETE FROM procurement_quote_line_items WHERE quote_id::text IN (SELECT id FROM _tquotes);
DELETE FROM procurement_quote_requests WHERE blueprint_id::text IN (SELECT id FROM _tblueprints);
DELETE FROM procurement_shipments WHERE purchase_order_id::text IN (SELECT id FROM _tpos);
DELETE FROM procurement_supplier_blacklists WHERE supplier_profile_id::text IN (SELECT id FROM _tsprofiles);
DELETE FROM procurement_blueprint_items WHERE blueprint_id::text IN (SELECT id FROM _tblueprints) OR product_id::text IN (SELECT id FROM _tproducts);
DELETE FROM procurement_bom_items WHERE blueprint_id::text IN (SELECT id FROM _tblueprints);
DELETE FROM procurement_approval_steps WHERE policy_id::text IN (SELECT id FROM _tpolicies);

DELETE FROM inventory_lots WHERE item_id::text IN (SELECT id FROM _titems);
DELETE FROM inventory_movements WHERE warehouse_id::text IN (SELECT id FROM _twarehouses) OR item_id::text IN (SELECT id FROM _titems);
DELETE FROM inventory_adjustments WHERE warehouse_id::text IN (SELECT id FROM _twarehouses);
DELETE FROM inventory_items WHERE warehouse_id::text IN (SELECT id FROM _twarehouses);

-- ============ org/user-scoped rows (dynamic, protected tables skipped) ======
-- Detach self/team references first so parent deletes cannot be blocked.
UPDATE catalog_categories SET parent_id = NULL WHERE organization_id::text IN (SELECT id FROM _torgs);
UPDATE iam_users SET team_id = NULL WHERE id::text IN (SELECT id FROM _tusers);

-- Products reference categories; remove them before the dynamic pass so the
-- alphabetical table order cannot hit the category FK.
DELETE FROM catalog_products WHERE organization_id::text IN (SELECT id FROM _torgs);

DO $$
DECLARE r RECORD; n bigint; total bigint := 0;
BEGIN
  FOR r IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name NOT IN (
        'iam_users','iam_organizations','platform_feature_flags',
        'audit_integrity_checkpoints','subscription_plans','migrations','geo_entities'
      )
      AND (
        column_name ~ '(^|_)(org|organization)_id$'
        OR column_name IN ('org_id','supplier_id')
        OR column_name ~ 'user_id$'
        OR column_name IN ('requested_by','responded_by','created_by','updated_by',
                           'assigned_to','verified_by','reviewed_by','submitted_by',
                           'sender_id','lead_user_id')
      )
  LOOP
    EXECUTE format(
      'DELETE FROM %I WHERE %I::text IN (SELECT id FROM _tids)',
      r.table_name, r.column_name
    );
    GET DIAGNOSTICS n = ROW_COUNT;
    total := total + n;
  END LOOP;
  RAISE NOTICE 'dynamic org/user-scoped deletes removed % rows', total;
END $$;

-- Legacy platform QA keys: test keys whose secrets were exposed in git history.
DELETE FROM api_keys WHERE name IN ('QA-Platform-Key-1','QA-Platform-Key-2');

-- ========================= parents last =====================================
DELETE FROM iam_users WHERE id::text IN (SELECT id FROM _tusers);
DELETE FROM iam_organizations WHERE id::text IN (SELECT id FROM _torgs);

-- ======================= post-conditions ====================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM iam_organizations WHERE id::text IN (SELECT id FROM _torgs)) THEN
    RAISE EXCEPTION 'POST ABORT: test organizations remain';
  END IF;
  IF EXISTS (SELECT 1 FROM iam_users WHERE id::text IN (SELECT id FROM _tusers)) THEN
    RAISE EXCEPTION 'POST ABORT: test users remain';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM iam_users WHERE email = 'manojmahatohindu@gmail.com')
     OR NOT EXISTS (SELECT 1 FROM iam_users WHERE email = 'indnetglobal@gmail.com')
     OR NOT EXISTS (SELECT 1 FROM iam_users WHERE email = 'platform.admin@indnet.in') THEN
    RAISE EXCEPTION 'POST ABORT: a real account is missing';
  END IF;
  IF (SELECT count(*) FROM iam_organizations) <> 2 THEN
    RAISE EXCEPTION 'POST ABORT: expected exactly 2 surviving organizations, got %', (SELECT count(*) FROM iam_organizations);
  END IF;
  IF (SELECT count(*) FROM iam_users) <> 3 THEN
    RAISE EXCEPTION 'POST ABORT: expected exactly 3 surviving users, got %', (SELECT count(*) FROM iam_users);
  END IF;
END $$;

COMMIT;

-- ========================= summary ==========================================
SELECT 'organizations' AS t, count(*) FROM iam_organizations
UNION ALL SELECT 'users', count(*) FROM iam_users
UNION ALL SELECT 'products', count(*) FROM catalog_products
UNION ALL SELECT 'categories', count(*) FROM catalog_categories
UNION ALL SELECT 'api_keys', count(*) FROM api_keys
UNION ALL SELECT 'audit_logs', count(*) FROM audit_logs
UNION ALL SELECT 'activity_events', count(*) FROM activity_events
UNION ALL SELECT 'notifications', count(*) FROM notifications;