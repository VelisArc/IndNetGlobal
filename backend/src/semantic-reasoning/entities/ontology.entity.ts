import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum OntologyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DEPRECATED = 'deprecated',
  ERROR = 'error',
}

@Entity('ontologies')
@Index(['organization_id'])
@Index(['namespace'])
export class Ontology {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  namespace: string;

  @Column({ type: 'jsonb' })
  version: {
    major: number;
    minor: number;
    patch: number;
    build?: number;
  };

  @Column({ type: 'enum', enum: OntologyStatus })
  status: OntologyStatus;

  @Column({ nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  concepts: Array<{
    id: string;
    label: string;
    description?: string;
    type: 'class' | 'individual' | 'property' | 'datatype' | 'enumeration';
    axioms: Array<{
      type: 'subclass' | 'superclass' | 'equivalent' | 'disjoint' | 'inverse' | 'symmetric' | 'transitive' | 'functional' | 'inverse_functional';
      target?: string;
    }>;
    properties: Array<{
      name: string;
      type: 'object' | 'data';
      domain?: string;
      range?: string;
      cardinality?: { min: number; max: number | 'unbounded' };
    }>;
    instances: Array<{
      id: string;
      value?: any;
      properties: Record<string, any>;
    }>;
    restrictions: Array<{
      property: string;
      restriction_type: 'some_values_from' | 'all_values_from' | 'cardinality' | 'has_value' | 'one_of';
      value: any;
    }>;
  }>;

  @Column({ type: 'jsonb' })
  relationships: Array<{
    from: string;
    to: string;
    type: 'rdfs:subClassOf' | 'rdfs:domain' | 'rdfs:range' | 'owl:sameAs' | 'owl:differentFrom' | 'owl:inverseOf' | 'owl:equivalentClass' | 'owl:equivalentProperty';
    label?: string;
    annotations: Record<string, string>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  reasoning_config: {
    reasoner: 'hermit' | 'pellet' | 'fact++' | 'elk' | 'jFact';
    reasoning_profile: 'OWL2_DL' | 'OWL2_EL' | 'OWL2_QL' | 'OWL2_Full';
    incremental_reasoning: boolean;
    classification_on_load: boolean;
    explanation_generation: boolean;
    axiom_logging: boolean;
  };

  @Column({ type: 'jsonb' })
  inference_rules: Array<{
    id: string;
    name: string;
    antecedent: any;
    consequent: any;
    confidence: number;
    priority: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  import_statements: Array<{
    ontology_iri: string;
    prefix: string;
    import_type: 'full' | 'partial' | 'axioms_only';
  }>;

  @Column({ type: 'jsonb', nullable: true })
  query_endpoints: Array<{
    protocol: 'SPARQL' | 'GraphQL' | 'GraphQL-LD' | 'REST';
    endpoint: string;
    authentication: {
      type: 'none' | 'api_key' | 'oauth' | 'jwt';
      credentials: Record<string, string>;
    };
    caching: boolean;
    rate_limit?: number;
  }>;

  @Column({ type: 'jsonb' })
  analytics: {
    concept_count: number;
    relationship_count: number;
    inference_count: number;
    query_count: number;
    last_query_time?: Date;
    avg_query_time_ms: number;
    cache_hit_rate: number;
  };

  @Column({ default: 0 })
  last_modified_version: number;

  @Column({ type: 'timestamp', nullable: true })
  last_inference: Date;

  @Column({ nullable: true })
  inference_count: number;

  @Column({ type: 'text', nullable: true })
  last_error: string;

  @Column({ default: false })
  validated: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}