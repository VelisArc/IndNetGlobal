import { MigrationInterface, QueryRunner } from 'typeorm';

export class PerformanceSchema20261219020000 implements MigrationInterface {
  name = 'PerformanceSchema20261219020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE performance_objective_status AS ENUM ('draft', 'active', 'completed', 'archived', 'cancelled');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_objective_type AS ENUM ('company', 'team', 'individual');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_key_result_status AS ENUM ('not_started', 'in_progress', 'achieved', 'at_risk', 'missed');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_review_cycle_status AS ENUM ('draft', 'open', 'closed', 'archived');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_review_status AS ENUM ('self_assessment', 'manager_review', 'hr_review', 'finalized');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_feedback_type AS ENUM ('peer', 'manager', 'self', 'upward');
    `);
    await queryRunner.query(`
      CREATE TYPE performance_feedback_visibility AS ENUM ('anonymous', 'attributed');
    `);

    await queryRunner.query(`
      CREATE TABLE performance_objectives (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        objective_key VARCHAR(40) NOT NULL,
        title VARCHAR(300) NOT NULL,
        description TEXT,
        objective_type performance_objective_type NOT NULL,
        status performance_objective_status NOT NULL DEFAULT 'draft',
        owner_id VARCHAR(100) NOT NULL,
        owner_name VARCHAR(200) NOT NULL,
        parent_id UUID,
        cycle_id UUID,
        target_value DECIMAL(10,2) NOT NULL DEFAULT 0,
        current_value DECIMAL(10,2) NOT NULL DEFAULT 0,
        weight INTEGER NOT NULL DEFAULT 100,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        due_date DATE,
        tags TEXT[] NOT NULL DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT performance_objectives_org_key_unique UNIQUE (organization_id, objective_key)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_performance_objectives_org ON performance_objectives(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_objectives_org_status ON performance_objectives(organization_id, status);`);
    await queryRunner.query(`CREATE INDEX idx_performance_objectives_org_type ON performance_objectives(organization_id, objective_type);`);
    await queryRunner.query(`CREATE INDEX idx_performance_objectives_org_owner ON performance_objectives(organization_id, owner_id);`);

    await queryRunner.query(`
      CREATE TABLE performance_key_results (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        objective_id UUID NOT NULL,
        title VARCHAR(300) NOT NULL,
        description TEXT,
        status performance_key_result_status NOT NULL DEFAULT 'not_started',
        target_value DECIMAL(10,2) NOT NULL,
        current_value DECIMAL(10,2) NOT NULL DEFAULT 0,
        unit VARCHAR(40) NOT NULL DEFAULT 'number',
        weight INTEGER NOT NULL DEFAULT 100,
        is_binary BOOLEAN NOT NULL DEFAULT false,
        due_date DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_performance_key_results_objective FOREIGN KEY (objective_id) REFERENCES performance_objectives(id) ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_performance_key_results_org ON performance_key_results(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_key_results_org_objective ON performance_key_results(organization_id, objective_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_key_results_org_status ON performance_key_results(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE performance_review_cycles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        cycle_key VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        status performance_review_cycle_status NOT NULL DEFAULT 'draft',
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        self_assessment_due DATE,
        manager_review_due DATE,
        hr_review_due DATE,
        is_default BOOLEAN NOT NULL DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT performance_review_cycles_org_key_unique UNIQUE (organization_id, cycle_key)
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_performance_review_cycles_org ON performance_review_cycles(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_review_cycles_org_status ON performance_review_cycles(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE performance_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        review_cycle_id UUID NOT NULL,
        reviewee_id VARCHAR(100) NOT NULL,
        reviewee_name VARCHAR(200) NOT NULL,
        reviewer_id VARCHAR(100),
        reviewer_name VARCHAR(200),
        status performance_review_status NOT NULL DEFAULT 'self_assessment',
        self_rating INTEGER,
        manager_rating INTEGER,
        final_rating INTEGER,
        self_comments TEXT,
        manager_comments TEXT,
        hr_comments TEXT,
        submitted_at TIMESTAMPTZ,
        finalized_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_performance_reviews_cycle FOREIGN KEY (review_cycle_id) REFERENCES performance_review_cycles(id) ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_performance_reviews_org ON performance_reviews(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_reviews_org_cycle ON performance_reviews(organization_id, review_cycle_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_reviews_org_reviewee ON performance_reviews(organization_id, reviewee_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_reviews_org_status ON performance_reviews(organization_id, status);`);

    await queryRunner.query(`
      CREATE TABLE performance_feedback (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id VARCHAR(100) NOT NULL,
        review_id UUID NOT NULL,
        from_id VARCHAR(100) NOT NULL,
        from_name VARCHAR(200) NOT NULL,
        feedback_type performance_feedback_type NOT NULL,
        visibility performance_feedback_visibility NOT NULL DEFAULT 'attributed',
        rating INTEGER,
        comments TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_performance_feedback_review FOREIGN KEY (review_id) REFERENCES performance_reviews(id) ON DELETE CASCADE
      );
    `);
    await queryRunner.query(`CREATE INDEX idx_performance_feedback_org ON performance_feedback(organization_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_feedback_org_review ON performance_feedback(organization_id, review_id);`);
    await queryRunner.query(`CREATE INDEX idx_performance_feedback_org_type ON performance_feedback(organization_id, feedback_type);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS performance_feedback;`);
    await queryRunner.query(`DROP TABLE IF EXISTS performance_reviews;`);
    await queryRunner.query(`DROP TABLE IF EXISTS performance_review_cycles;`);
    await queryRunner.query(`DROP TABLE IF EXISTS performance_key_results;`);
    await queryRunner.query(`DROP TABLE IF EXISTS performance_objectives;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_feedback_visibility;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_feedback_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_review_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_review_cycle_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_key_result_status;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_objective_type;`);
    await queryRunner.query(`DROP TYPE IF EXISTS performance_objective_status;`);
  }
}
