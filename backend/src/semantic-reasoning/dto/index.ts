export interface CreateOntologyDto {
  name: string;
  namespace: string;
  description?: string;
  concepts?: any[];
  relationships?: any[];
  inference_rules?: any[];
  reasoning_config?: any;
}

export interface CreateKnowledgeGraphDto {
  name: string;
  description?: string;
  graph_type?: any;
  nodes?: any[];
  edges?: any[];
  query_endpoints?: any[];
}

export interface AddNodeDto {
  id: string;
  label: string | string[];
  properties?: Record<string, any>;
  source?: string;
}

export interface AddEdgeDto {
  source: string;
  target: string;
  type: string;
  label?: string;
  properties?: Record<string, any>;
  directed?: boolean;
}