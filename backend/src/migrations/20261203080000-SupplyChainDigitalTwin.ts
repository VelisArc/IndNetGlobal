import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supply Chain Digital Twin Module: Real-time network modeling, simulation,
 * optimization, and anomaly detection for end-to-end supply chain visibility.
 */
export class SupplyChainDigitalTwin20261203080000 implements MigrationInterface {
  name = 'SupplyChainDigitalTwin20261203080000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "postgis"`); // For geospatial queries

    // ============================================================
    // NETWORK NODES
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_network_nodes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        node_type VARCHAR(50) NOT NULL CHECK (node_type IN ('supplier','manufacturing','warehouse','distribution_center','cross_dock','retail','customer','port','transport_hub','virtual')),
        external_id VARCHAR(200) NOT NULL,
        name VARCHAR(300) NOT NULL,
        location JSONB DEFAULT '{}',
        capacity JSONB DEFAULT '{}',
        operating_hours JSONB DEFAULT '{}',
        cost_structure JSONB DEFAULT '{}',
        performance_profile JSONB DEFAULT '{}',
        risk_factors JSONB DEFAULT '{}',
        certifications JSONB DEFAULT '[]',
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive','maintenance','decommissioned','planned')),
        metadata JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scdn_org_type ON scdt_network_nodes(organization_id, node_type)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_scdn_org_ext ON scdt_network_nodes(organization_id, node_type, external_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scdn_org_status ON scdt_network_nodes(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scdn_location_gist ON scdt_network_nodes USING GIST (ST_MakePoint((location->>'longitude')::float, (location->>'latitude')::float))`);

    // ============================================================
    // NETWORK EDGES
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_network_edges (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        source_id UUID NOT NULL,
        target_id UUID NOT NULL,
        edge_type VARCHAR(50) NOT NULL CHECK (edge_type IN ('road','rail','sea','air','pipeline','conveyor','virtual','multi_modal')),
        transport_mode JSONB DEFAULT '{}',
        distance JSONB DEFAULT '{}',
        cost JSONB DEFAULT '{}',
        capacity JSONB DEFAULT '{}',
        service_level JSONB DEFAULT '{}',
        constraints JSONB DEFAULT '{}',
        carbon_footprint JSONB DEFAULT '{}',
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive','disrupted','maintenance','planned')),
        metadata JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scde_org_type ON scdt_network_edges(organization_id, edge_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scde_source_target ON scdt_network_edges(source_id, target_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scde_org_status ON scdt_network_edges(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scde_source ON scdt_network_edges(source_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scde_target ON scdt_network_edges(target_id)`);

    // ============================================================
    // PRODUCT FLOWS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_product_flows (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        product_id VARCHAR(200) NOT NULL,
        product_name VARCHAR(300) NOT NULL,
        category VARCHAR(100),
        bill_of_materials JSONB DEFAULT '[]',
        manufacturing_flow JSONB DEFAULT '[]',
        distribution_flow JSONB DEFAULT '[]',
        demand_profile JSONB DEFAULT '{}',
        inventory_policy JSONB DEFAULT '{}',
        status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft','active','simulating','optimized','archived')),
        simulation_results JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scpf_org_product ON scdt_product_flows(organization_id, product_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scpf_org_status ON scdt_product_flows(organization_id, status)`);

    // ============================================================
    // SIMULATION SCENARIOS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_simulation_scenarios (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(300) NOT NULL,
        description TEXT,
        scenario_type VARCHAR(50) NOT NULL CHECK (scenario_type IN ('baseline','demand_surge','demand_drop','supplier_disruption','transport_disruption','capacity_expansion','network_redesign','cost_optimization','service_improvement','risk_mitigation','sustainability','custom')),
        parameters JSONB DEFAULT '{}',
        simulation_config JSONB DEFAULT '{}',
        results JSONB DEFAULT '{}',
        execution_log JSONB DEFAULT '{}',
        status VARCHAR(30) DEFAULT 'configured' CHECK (status IN ('configured','queued','running','completed','failed','cancelled')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scs_org_status ON scdt_simulation_scenarios(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scs_org_type ON scdt_simulation_scenarios(organization_id, scenario_type)`);

    // ============================================================
    // REAL-TIME STATE
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_real_time_state (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        node_id UUID,
        edge_id UUID,
        product_id VARCHAR(200),
        state_type VARCHAR(50) NOT NULL CHECK (state_type IN ('inventory','in_transit','production','order','shipment','capacity','disruption','quality')),
        state_data JSONB DEFAULT '{}',
        timestamp TIMESTAMPTZ NOT NULL,
        source VARCHAR(50) DEFAULT 'actual' CHECK (source IN ('actual','predicted','simulated','manual')),
        metadata JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scrt_org_node_time ON scdt_real_time_state(organization_id, node_id, timestamp DESC)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scrt_org_product_time ON scdt_real_time_state(organization_id, product_id, timestamp DESC)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scrt_org_edge_time ON scdt_real_time_state(organization_id, edge_id, timestamp DESC)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scrt_timestamp ON scdt_real_time_state(timestamp DESC)`);

    // ============================================================
    // OPTIMIZATION RUNS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_optimization_runs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(300) NOT NULL,
        optimization_type VARCHAR(50) NOT NULL CHECK (optimization_type IN ('network_design','inventory_optimization','transport_optimization','production_scheduling','supplier_selection','risk_mitigation','multi_objective')),
        problem_definition JSONB DEFAULT '{}',
        solver_config JSONB DEFAULT '{}',
        solution JSONB DEFAULT '{}',
        sensitivity_analysis JSONB DEFAULT '{}',
        business_interpretation JSONB DEFAULT '{}',
        status VARCHAR(30) DEFAULT 'formulated' CHECK (status IN ('formulated','solving','optimal','feasible','infeasible','unbounded','time_limit','failed')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scor_org_type ON scdt_optimization_runs(organization_id, optimization_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scor_org_status ON scdt_optimization_runs(organization_id, status)`);

    // ============================================================
    // ALERTS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        node_id UUID,
        edge_id UUID,
        product_id VARCHAR(200),
        alert_type VARCHAR(50) NOT NULL CHECK (alert_type IN ('inventory_stockout','inventory_excess','capacity_exceeded','lead_time_violation','cost_overrun','service_level_breach','quality_issue','disruption','demand_anomaly','supplier_risk','transport_delay','carbon_threshold')),
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('info','warning','critical','emergency')),
        title VARCHAR(300) NOT NULL,
        description TEXT NOT NULL,
        trigger_data JSONB DEFAULT '{}',
        impact_assessment JSONB DEFAULT '{}',
        recommended_actions JSONB DEFAULT '[]',
        status VARCHAR(30) DEFAULT 'open' CHECK (status IN ('open','acknowledged','investigating','resolving','resolved','false_alarm','suppressed')),
        assigned_to UUID,
        acknowledged_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sca_org_status ON scdt_alerts(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sca_org_severity_status ON scdt_alerts(organization_id, severity, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sca_org_node_status ON scdt_alerts(organization_id, node_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sca_org_type_status ON scdt_alerts(organization_id, alert_type, status)`);

    // ============================================================
    // DASHBOARDS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS scdt_dashboards (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        name VARCHAR(300) NOT NULL,
        dashboard_type VARCHAR(50) NOT NULL CHECK (dashboard_type IN ('executive','operations','planning','risk','sustainability','financial','custom')),
        layout JSONB DEFAULT '[]',
        filters JSONB DEFAULT '{}',
        is_default BOOLEAN DEFAULT FALSE,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_scd_org_type ON scdt_dashboards(organization_id, dashboard_type)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS scdt_dashboards`);
    await runner.query(`DROP TABLE IF EXISTS scdt_alerts`);
    await runner.query(`DROP TABLE IF EXISTS scdt_optimization_runs`);
    await runner.query(`DROP TABLE IF EXISTS scdt_real_time_state`);
    await runner.query(`DROP TABLE IF EXISTS scdt_simulation_scenarios`);
    await runner.query(`DROP TABLE IF EXISTS scdt_product_flows`);
    await runner.query(`DROP TABLE IF EXISTS scdt_network_edges`);
    await runner.query(`DROP TABLE IF EXISTS scdt_network_nodes`);
  }
}