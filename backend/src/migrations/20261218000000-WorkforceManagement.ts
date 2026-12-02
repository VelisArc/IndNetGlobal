import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Workforce Management & Payroll.
 *
 * Tables:
 *   workforce_employees        - employee master with pay configuration
 *   workforce_shifts           - planned/published shifts
 *   workforce_time_entries     - clock events with computed work/overtime
 *   workforce_leave_requests   - leave requests with computed chargeable days
 *   workforce_payroll_periods  - payroll runs and their immutable states
 *   workforce_payslips         - per-employee payslips with components
 */
export class WorkforceManagement20261218000000 implements MigrationInterface {
  name = 'WorkforceManagement20261218000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_employees (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        employee_code VARCHAR(60) NOT NULL,
        full_name VARCHAR(200) NOT NULL,
        email VARCHAR(200),
        department VARCHAR(120),
        designation VARCHAR(120),
        employment_type VARCHAR(30) NOT NULL DEFAULT 'full_time'
          CHECK (employment_type IN ('full_time','part_time','contract','intern')),
        status VARCHAR(30) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','on_leave','suspended','terminated')),
        joining_date DATE,
        base_salary NUMERIC(15,2) NOT NULL DEFAULT 0,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        standard_minutes_per_day INTEGER NOT NULL DEFAULT 480,
        overtime_eligible BOOLEAN NOT NULL DEFAULT FALSE,
        pf_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 12,
        professional_tax NUMERIC(10,2) NOT NULL DEFAULT 0,
        bank_reference VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_workforce_employee_code UNIQUE (organization_id, employee_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_emp_org ON workforce_employees(organization_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_shifts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        employee_id UUID NOT NULL,
        shift_date DATE NOT NULL,
        planned_start TIMESTAMPTZ,
        planned_end TIMESTAMPTZ,
        break_minutes INTEGER NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
        location VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','published','completed','cancelled')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_shift_org_emp ON workforce_shifts(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_shift_org_date ON workforce_shifts(organization_id, shift_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_time_entries (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        employee_id UUID NOT NULL,
        shift_id UUID,
        clock_in TIMESTAMPTZ NOT NULL,
        clock_out TIMESTAMPTZ,
        break_minutes INTEGER NOT NULL DEFAULT 0 CHECK (break_minutes >= 0),
        work_minutes INTEGER NOT NULL DEFAULT 0 CHECK (work_minutes >= 0),
        overtime_minutes INTEGER NOT NULL DEFAULT 0 CHECK (overtime_minutes >= 0),
        entry_type VARCHAR(20) NOT NULL DEFAULT 'manual'
          CHECK (entry_type IN ('automatic','manual','correction')),
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','rejected')),
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_entry_org_emp ON workforce_time_entries(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_entry_org_status ON workforce_time_entries(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_entry_clock_in ON workforce_time_entries(clock_in)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_leave_requests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        employee_id UUID NOT NULL,
        leave_type VARCHAR(20) NOT NULL
          CHECK (leave_type IN ('casual','sick','earned','unpaid','maternity')),
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        calendar_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        chargeable_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        excluded_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        reason TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','submitted','approved','rejected','cancelled')),
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        decision_notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_leave_org_emp ON workforce_leave_requests(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_leave_org_status ON workforce_leave_requests(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_leave_dates ON workforce_leave_requests(start_date, end_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_payroll_periods (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period_code VARCHAR(60) NOT NULL,
        period_start DATE NOT NULL,
        period_end DATE NOT NULL,
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        working_days INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','calculated','approved','paid','locked')),
        employee_count INTEGER NOT NULL DEFAULT 0,
        gross_total NUMERIC(16,2) NOT NULL DEFAULT 0,
        deduction_total NUMERIC(16,2) NOT NULL DEFAULT 0,
        net_total NUMERIC(16,2) NOT NULL DEFAULT 0,
        calculated_at TIMESTAMPTZ,
        approved_by VARCHAR(100),
        approved_at TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_wf_period_code UNIQUE (organization_id, period_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_period_org ON workforce_payroll_periods(organization_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workforce_payslips (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        period_id UUID NOT NULL,
        employee_id UUID NOT NULL,
        payslip_number VARCHAR(60) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        working_days INTEGER NOT NULL DEFAULT 0,
        present_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        paid_leave_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        unpaid_days NUMERIC(6,1) NOT NULL DEFAULT 0,
        overtime_minutes INTEGER NOT NULL DEFAULT 0,
        gross_salary NUMERIC(15,2) NOT NULL DEFAULT 0,
        components JSONB,
        total_deductions NUMERIC(15,2) NOT NULL DEFAULT 0,
        net_salary NUMERIC(15,2) NOT NULL DEFAULT 0,
        attendance_score NUMERIC(5,2) NOT NULL DEFAULT 0,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','approved','paid')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_wf_payslip_number UNIQUE (organization_id, payslip_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_slip_org_period ON workforce_payslips(organization_id, period_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_slip_org_emp ON workforce_payslips(organization_id, employee_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS workforce_payslips`);
    await runner.query(`DROP TABLE IF EXISTS workforce_payroll_periods`);
    await runner.query(`DROP TABLE IF EXISTS workforce_leave_requests`);
    await runner.query(`DROP TABLE IF EXISTS workforce_time_entries`);
    await runner.query(`DROP TABLE IF EXISTS workforce_shifts`);
    await runner.query(`DROP TABLE IF EXISTS workforce_employees`);
  }
}
