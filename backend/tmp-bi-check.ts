import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { DataSource } from 'typeorm';
import { BiService } from './src/business-intelligence/bi.service';
import { BiDashboard } from './src/business-intelligence/entities/bi-dashboard.entity';
import { BiReport } from './src/business-intelligence/entities/bi-report.entity';
import { BiDataset } from './src/business-intelligence/entities/bi-dataset.entity';
import { BiDatasetRecord } from './src/business-intelligence/entities/bi-dataset-record.entity';
import { Organization } from './src/iam/entities/organization.entity';
import { User } from './src/iam/entities/user.entity';
import { Team } from './src/iam/entities/team.entity';
import { ReportFormat } from './src/business-intelligence/entities/bi-report.entity';
import { evaluateExpression } from './src/business-intelligence/expression';

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER_ORG = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

function assert(condition: any, message: string): void {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
  console.log(`ok - ${message}`);
}

async function main(): Promise<void> {
  // expression evaluator
  assert(evaluateExpression('a + b * 2', { a: 1, b: 2 }) === 5, 'expression arithmetic');
  assert(
    evaluateExpression('round(amount * 1.5, 2)', { amount: 10 }) === 15,
    'expression function',
  );
  assert(
    evaluateExpression('status == "won" && amount > 100', { status: 'won', amount: 200 }) === true,
    'expression comparison',
  );
  assert(evaluateExpression('coalesce(missing, 7)', {}) === 7, 'expression coalesce');

  const dataSource = new DataSource({
    type: 'better-sqlite3',
    database: ':memory:',
    entities: [Organization, User, Team, BiDashboard, BiReport, BiDataset, BiDatasetRecord],
    synchronize: true,
  });
  await dataSource.initialize();

  const organizationRepo = dataSource.getRepository(Organization);
  const userRepo = dataSource.getRepository(User);
  await organizationRepo.save([
    { id: ORG, name: 'Org one', type: 'Buyer' },
    { id: OTHER_ORG, name: 'Org two', type: 'Buyer' },
  ]);
  await userRepo.save({
    id: USER,
    email: 'admin@org.test',
    first_name: 'Ada',
    last_name: 'Admin',
    role: 'org_admin',
    organization_id: ORG,
  });

  const auditCalls: any[] = [];
  const service = new BiService(
    dataSource.getRepository(BiDashboard),
    dataSource.getRepository(BiReport),
    dataSource.getRepository(BiDataset),
    dataSource.getRepository(BiDatasetRecord),
    organizationRepo,
    userRepo,
    dataSource,
    { log: async (entry: any) => auditCalls.push(entry) } as any,
    {
      sendEmail: async () => true,
      sendInApp: async () => true,
    } as any,
    { record: () => undefined } as any,
    { decrypt: (value: string) => value, encrypt: (value: string) => value } as any,
    { emit: () => undefined } as any,
  );

  // source table for the ETL
  await dataSource.query(
    'CREATE TABLE bi_source_rows (id TEXT PRIMARY KEY, organization_id TEXT, stage TEXT, amount REAL)',
  );
  await dataSource.query(
    `INSERT INTO bi_source_rows (id, organization_id, stage, amount) VALUES
      ('r1', '${ORG}', 'lead', 100),
      ('r2', '${ORG}', 'won', 200),
      ('r3', '${OTHER_ORG}', 'lead', 999)`,
  );

  // ---- ETL -------------------------------------------------------------
  const dataset = await service.createDataset(ORG, USER, {
    name: 'Pipeline rows',
    connector: {
      type: 'custom' as any,
      name: 'app-db',
      config: {
        customOptions: {
          query:
            'SELECT * FROM bi_source_rows WHERE organization_id = {{organizationId}}',
        },
      },
    },
    incremental: { enabled: true, keyFields: ['id'], strategy: 'upsert' },
    transformations: [
      {
        id: 't1',
        name: 'double amount',
        type: 'javascript',
        config: { fields: [{ name: 'double', expression: 'amount * 2' }] },
        order: 1,
        isEnabled: true,
      },
    ],
  });
  assert(!!dataset.id, 'dataset created');

  const refresh = await service.refreshDataset(ORG, dataset.id, USER, {});
  assert(refresh.rowsAffected === 2, `ETL wrote only the tenant rows (${refresh.rowsAffected})`);
  assert(refresh.errors.length === 0, `ETL reported no errors (${refresh.errors.join('; ')})`);

  const records = await dataSource
    .getRepository(BiDatasetRecord)
    .find({ where: { organization_id: ORG, dataset_id: dataset.id } });
  assert(records.length === 2, `materialized records stored (${records.length})`);
  assert(
    records.every((record) => record.payload.double === record.payload.amount * 2),
    'transformation applied to the stored rows',
  );
  assert(
    records.every((record) => record.created_by === USER && record.organization_id === ORG),
    'stored rows carry the tenant and the actor',
  );

  const refreshed = await service.refreshDataset(ORG, dataset.id, USER, {});
  assert(refreshed.rowsAffected === 0, `incremental refresh skipped unchanged rows (${refreshed.rowsAffected})`);

  let tenantError: any = null;
  try {
    await service.refreshDataset(OTHER_ORG, dataset.id, USER, {});
  } catch (error) {
    tenantError = error;
  }
  assert(tenantError?.getStatus?.() === 404, 'a dataset of another tenant is not found');

  // ---- custom function ------------------------------------------------
  const sum = await service.executeDataSource(
    ORG,
    {
      id: 'fn1',
      type: 'custom_function' as any,
      name: 'sum',
      config: {
        functionName: 'sum',
        functionParams: { datasetId: dataset.id, field: 'amount' },
      },
    },
    {},
    USER,
  );
  assert(sum.data[0].amount === 300, `custom function summed the stored rows (${JSON.stringify(sum.data)})`);

  let foreignSum: any = null;
  try {
    foreignSum = await service.executeDataSource(
      OTHER_ORG,
      {
        id: 'fn1',
        type: 'custom_function' as any,
        name: 'sum',
        config: {
          functionName: 'sum',
          functionParams: { datasetId: dataset.id, field: 'amount' },
        },
      },
      {},
      USER,
    );
  } catch (error) {
    foreignSum = error;
  }
  assert(
    foreignSum instanceof Error || foreignSum?.getStatus === 404,
    'a custom function cannot read the dataset of another tenant',
  );

  // ---- report ---------------------------------------------------------
  const report = await service.createReport(ORG, USER, {
    name: 'Pipeline report',
    layout: {
      type: 'page',
      pageSize: 'A4',
      orientation: 'portrait',
      margins: { top: 20, right: 20, bottom: 20, left: 20 },
      columns: 1,
      gap: 0,
    },
    sections: [],
    dataSources: [
      {
        id: 'ds1',
        name: 'Pipeline rows',
        type: 'function',
        config: {
          functionName: 'rows',
          functionParams: { datasetId: dataset.id },
        },
      },
    ],
  });
  assert(!!report.id && report.created_by === USER, 'report created with its actor');

  const run = await service.runReport(ORG, report.id, USER, {}, ReportFormat.PDF);
  assert(run.status === 'success', `report run succeeded (${run.status} ${run.error || ''})`);
  assert(run.rowCount === 2, `report run read the rows (${run.rowCount})`);
  assert(
    typeof run.outputPath === 'string' && fs.existsSync(run.outputPath),
    `report artifact written (${run.outputPath})`,
  );
  const pdf = fs.readFileSync(run.outputPath).toString('binary');
  assert(pdf.startsWith('%PDF-1.4'), 'report artifact is a PDF');

  const storedReport = await dataSource
    .getRepository(BiReport)
    .findOne({ where: { id: report.id, organization_id: ORG } });
  assert(storedReport?.status === 'completed', 'report persisted with its run status');
  assert(storedReport?.run_count === 1, 'report run counter persisted');
  assert(storedReport?.created_by === USER, 'report keeps its creator');

  // ---- dashboard permissions -------------------------------------------
  const dashboard = await service.createDashboard(ORG, USER, { name: 'Dash' });
  assert(!!dashboard.id, 'dashboard created');
  const fetched = await service.getDashboardById(ORG, dashboard.id, USER);
  assert(fetched.id === dashboard.id, 'dashboard readable by its organisation');

  console.log('\nALL CHECKS PASSED');
  await dataSource.destroy();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
