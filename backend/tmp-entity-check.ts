import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { BiDashboard } from './src/business-intelligence/entities/bi-dashboard.entity';
import { BiReport } from './src/business-intelligence/entities/bi-report.entity';
import { BiDataset } from './src/business-intelligence/entities/bi-dataset.entity';
import { BiDatasetRecord } from './src/business-intelligence/entities/bi-dataset-record.entity';
import { Organization } from './src/iam/entities/organization.entity';
import { User } from './src/iam/entities/user.entity';
import { Team } from './src/iam/entities/team.entity';

async function tryEntity(name: string, entities: any[]): Promise<void> {
  const ds = new DataSource({
    type: 'better-sqlite3',
    database: ':memory:',
    entities,
    synchronize: true,
  });
  try {
    await ds.initialize();
    console.log(`ok - ${name}`);
  } catch (error: any) {
    console.log(`FAIL - ${name}: ${error.message}`);
  } finally {
    if (ds.isInitialized) await ds.destroy();
  }
}

(async () => {
  await tryEntity('BiDashboard', [Organization, User, Team, BiDashboard]);
  await tryEntity('BiReport', [Organization, User, Team, BiReport]);
  await tryEntity('BiDataset', [Organization, User, Team, BiDataset]);
  await tryEntity('BiDatasetRecord', [Organization, User, Team, BiDataset, BiDatasetRecord]);
})();
