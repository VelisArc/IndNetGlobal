import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSkillsIntelligenceEntities1735920000002
  implements MigrationInterface
{
  name = 'AddSkillsIntelligenceEntities1735920000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "si_skills" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "skills" jsonb NOT NULL DEFAULT '[]',
        "skill_count" integer NOT NULL DEFAULT 0,
        "skill_taxonomy" jsonb,
        "bio" text,
        "headline" text,
        "work_preferences" jsonb,
        "last_assessed_at" timestamptz,
        "last_updated_by_user" timestamptz,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "si_gigs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "owner_user_id" uuid NOT NULL,
        "title" varchar(255) NOT NULL,
        "description" text NOT NULL,
        "department" varchar(100) NOT NULL,
        "requirements" jsonb NOT NULL DEFAULT '[]',
        "required_skills" jsonb,
        "status" varchar NOT NULL DEFAULT 'open',
        "effort" jsonb,
        "start_date" timestamptz,
        "end_date" timestamptz,
        "compensation" jsonb,
        "application_count" integer NOT NULL DEFAULT 0,
        "selected_user_id" uuid,
        "closed_at" timestamptz,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "si_gig_applications" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "gig_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "status" varchar NOT NULL DEFAULT 'applied',
        "cover_letter" text,
        "matched_skills" jsonb,
        "match_score" numeric(5,2),
        "proposed" jsonb,
        "reviewed_at" timestamptz,
        "review_notes" text,
        "accepted_at" timestamptz,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "si_career_paths" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "organization_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "target_role" varchar(255) NOT NULL,
        "current_role" varchar(255),
        "gap_skills" jsonb NOT NULL DEFAULT '[]',
        "recommended_learning" jsonb,
        "readiness_score" integer NOT NULL DEFAULT 0,
        "milestones" jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_si_skills_org_user" ON "si_skills" ("organization_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_gigs_org_status" ON "si_gigs" ("organization_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_gigs_org_department" ON "si_gigs" ("organization_id", "department")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_gigs_org_owner" ON "si_gigs" ("organization_id", "owner_user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_gig_applications_org_gig" ON "si_gig_applications" ("organization_id", "gig_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_gig_applications_org_user" ON "si_gig_applications" ("organization_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_si_gig_applications_gig_user" ON "si_gig_applications" ("gig_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_career_paths_org_user" ON "si_career_paths" ("organization_id", "user_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_si_career_paths_org_target_role" ON "si_career_paths" ("organization_id", "target_role")
    `);

    await queryRunner.query(`
      ALTER TABLE "si_gig_applications"
        ADD CONSTRAINT "FK_si_gig_applications_gig"
        FOREIGN KEY ("gig_id") REFERENCES "si_gigs"("id") ON DELETE CASCADE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "si_gig_applications" DROP CONSTRAINT "FK_si_gig_applications_gig"`);
    await queryRunner.query(`DROP TABLE "si_career_paths"`);
    await queryRunner.query(`DROP TABLE "si_gig_applications"`);
    await queryRunner.query(`DROP TABLE "si_gigs"`);
    await queryRunner.query(`DROP TABLE "si_skills"`);
  }
}
