import { EntityManager } from 'typeorm';

/** Count each retained file once per active document, including old revisions. */
export async function workspaceStorageMb(manager: EntityManager, organizationId: string): Promise<number> {
  const postgres = manager.connection.options.type === 'postgres';
  const parameter = postgres ? '$1' : '?';
  const rows = await manager.query(
    `SELECT
      (SELECT COALESCE(SUM(files.size_mb), 0) FROM (
        SELECT document_id, url, MAX(size_mb) AS size_mb FROM (
          SELECT CAST(d.id AS text) AS document_id, d.url, d.file_size_mb AS size_mb
            FROM documents d WHERE CAST(d.organization_id AS text) = CAST(${parameter} AS text) AND d.is_active = true
          UNION ALL
          SELECT CAST(v.document_id AS text) AS document_id, v.url, v.file_size_mb AS size_mb
            FROM document_versions v JOIN documents d ON CAST(d.id AS text) = CAST(v.document_id AS text)
            WHERE CAST(d.organization_id AS text) = CAST(${parameter} AS text) AND d.is_active = true
        ) entries GROUP BY document_id, url
      ) files) AS documents_mb,
      (SELECT COALESCE(SUM(i.size_bytes), 0) FROM catalog_product_images i
        JOIN catalog_products p ON CAST(p.id AS text) = CAST(i.product_id AS text)
        WHERE CAST(p.organization_id AS text) = CAST(${parameter} AS text) AND p.is_active = true AND i.is_active = true) AS images_bytes`,
    postgres ? [organizationId] : [organizationId, organizationId, organizationId],
  );
  return Number(rows[0]?.documents_mb || 0) + Number(rows[0]?.images_bytes || 0) / 1_048_576;
}
