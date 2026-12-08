import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SemanticReasoningService } from '../services/semantic-reasoning.service';
import { OntologyStatus, KnowledgeGraphStatus } from '../entities';

@ApiTags('semantic-reasoning')
@Controller('api/v1/semantic-reasoning')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class SemanticReasoningController {
  constructor(private readonly service: SemanticReasoningService) {}

  // Ontology Management
  @Post('ontologies')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new ontology' })
  async createOntology(
    @Request() req,
    @Body() data: {
      name: string;
      namespace: string;
      description?: string;
      concepts?: any[];
      relationships?: any[];
      inference_rules?: any[];
      reasoning_config?: any;
    },
  ) {
    return this.service.createOntology(req.user.organizationId, data);
  }

  @Get('ontologies')
  @ApiOperation({ summary: 'List ontologies' })
  async getOntologies(
    @Request() req,
    @Query('status') status?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getOntologies(req.user.organizationId, {
      status: status as OntologyStatus,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('ontologies/:id')
  @ApiOperation({ summary: 'Get ontology by ID' })
  async getOntology(@Request() req, @Param('id') id: string) {
    return this.service.getOntology(req.user.organizationId, id);
  }

  @Put('ontologies/:id')
  @ApiOperation({ summary: 'Update ontology' })
  async updateOntology(
    @Request() req,
    @Param('id') id: string,
    @Body() data: Partial<{ status: OntologyStatus; concepts: any[]; relationships: any[] }>,
  ) {
    return this.service.updateOntology(req.user.organizationId, id, data);
  }

  @Delete('ontologies/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete ontology' })
  async deleteOntology(@Request() req, @Param('id') id: string) {
    return this.service.deleteOntology(req.user.organizationId, id);
  }

  @Post('ontologies/:id/inference')
  @ApiOperation({ summary: 'Run inference on ontology' })
  async runInference(
    @Request() req,
    @Param('id') id: string,
    @Body() data: { max_iterations?: number; explanation_required?: boolean },
  ) {
    return this.service.runInference(req.user.organizationId, id, data);
  }

  @Get('ontologies/:id/query')
  @ApiOperation({ summary: 'Query ontology' })
  async queryOntology(
    @Request() req,
    @Param('id') id: string,
    @Query('type') type: 'subclasses' | 'superclasses' | 'instances' | 'properties' | 'neighbors',
    @Query('entity') entityId: string,
    @Query('maxDepth') maxDepth = '2',
  ) {
    return this.service.queryOntology(req.user.organizationId, id, {
      type,
      entity_id: entityId,
      max_depth: parseInt(maxDepth, 10),
    });
  }

  // Knowledge Graph Management
  @Post('knowledge-graphs')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a knowledge graph' })
  async createKnowledgeGraph(
    @Request() req,
    @Body() data: {
      name: string;
      description?: string;
      graph_type?: any;
      nodes?: any[];
      edges?: any[];
    },
  ) {
    return this.service.createKnowledgeGraph(req.user.organizationId, data);
  }

  @Get('knowledge-graphs')
  @ApiOperation({ summary: 'List knowledge graphs' })
  async getKnowledgeGraphs(
    @Request() req,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.service.getKnowledgeGraphs(req.user.organizationId, {
      status: status as KnowledgeGraphStatus,
      type,
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 20,
    });
  }

  @Get('knowledge-graphs/:id')
  @ApiOperation({ summary: 'Get knowledge graph by ID' })
  async getKnowledgeGraph(@Request() req, @Param('id') id: string) {
    return this.service.getKnowledgeGraph(req.user.organizationId, id);
  }

  @Post('knowledge-graphs/:id/nodes')
  @ApiOperation({ summary: 'Add a node to knowledge graph' })
  async addNode(
    @Request() req,
    @Param('id') id: string,
    @Body() node: {
      id: string;
      label: string | string[];
      properties?: Record<string, any>;
      source?: string;
    },
  ) {
    return this.service.addNode(req.user.organizationId, id, node);
  }

  @Post('knowledge-graphs/:id/edges')
  @ApiOperation({ summary: 'Add an edge to knowledge graph' })
  async addEdge(
    @Request() req,
    @Param('id') id: string,
    @Body() edge: {
      source: string;
      target: string;
      type: string;
      label?: string;
      properties?: Record<string, any>;
      directed?: boolean;
    },
  ) {
    return this.service.addEdge(req.user.organizationId, id, edge);
  }

  @Post('knowledge-graphs/:id/query')
  @ApiOperation({ summary: 'Query knowledge graph' })
  async queryGraph(
    @Request() req,
    @Param('id') id: string,
    @Body() query: {
      cypher?: string;
      sparql?: string;
      limit?: number;
    },
  ) {
    return this.service.queryKnowledgeGraph(req.user.organizationId, id, query);
  }

  @Post('knowledge-graphs/:id/shortest-path')
  @ApiOperation({ summary: 'Compute shortest path' })
  async shortestPath(
    @Request() req,
    @Param('id') id: string,
    @Body() data: {
      source: string;
      target: string;
      algorithm: 'dijkstra' | 'bfs' | 'a_star';
      weight_property?: string;
    },
  ) {
    return this.service.computeShortestPath(req.user.organizationId, id, data);
  }

  @Post('knowledge-graphs/:id/pagerank')
  @ApiOperation({ summary: 'Run PageRank algorithm' })
  async pageRank(
    @Request() req,
    @Param('id') id: string,
    @Body() data: { damping?: number; iterations?: number },
  ) {
    return this.service.runPageRank(req.user.organizationId, id, data);
  }

  @Post('knowledge-graphs/:id/infer-relationships')
  @ApiOperation({ summary: 'Infer relationships between nodes' })
  async inferRelationships(
    @Request() req,
    @Param('id') id: string,
    @Body() data: {
      source_node: string;
      relationship_type: string;
      candidate_nodes: string[];
    },
  ) {
    return this.service.inferRelationships(req.user.organizationId, id, data);
  }

  @Get('knowledge-graphs/:id/export')
  @ApiOperation({ summary: 'Export knowledge graph' })
  async exportGraph(
    @Request() req,
    @Param('id') id: string,
    @Query('format') format: 'json' | 'graphml' | 'gexf' | 'neptune' | 'cypher',
  ) {
    return this.service.exportGraph(id, format);
  }
}