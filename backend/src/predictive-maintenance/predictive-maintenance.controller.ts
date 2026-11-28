import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { PredictiveMaintenanceService } from './predictive-maintenance.service';
import { SensorDataService } from './services/sensor-data.service';
import { EquipmentMonitoringService } from './services/equipment-monitoring.service';
import { FailurePredictionService } from './services/failure-prediction.service';
import { MaintenanceSchedulingService } from './services/maintenance-scheduling.service';
import { EquipmentEntity, EquipmentType, EquipmentStatus, EquipmentCriticality } from './entities/equipment.entity';
import { SensorReadingEntity, SensorType, SensorStatus } from './entities/sensor-reading.entity';
import { MaintenanceTaskEntity, MaintenanceType, MaintenanceStatus, MaintenancePriority } from './entities/maintenance-task.entity';
import { FailurePredictionEntity, PredictionType, PredictionStatus, PredictionSeverity } from './entities/failure-prediction.entity';
import { MaintenanceScheduleEntity, ScheduleFrequency, ScheduleStatus } from './entities/maintenance-schedule.entity';

@ApiTags('predictive-maintenance')
@Controller('api/v1/private/predictive-maintenance')
export class PredictiveMaintenanceController {
  constructor(
    private readonly pmService: PredictiveMaintenanceService,
    private readonly sensorDataService: SensorDataService,
    private readonly equipmentMonitoringService: EquipmentMonitoringService,
    private readonly failurePredictionService: FailurePredictionService,
    private readonly maintenanceSchedulingService: MaintenanceSchedulingService,
  ) {}

  // Equipment
  @Post('equipment')
  @ApiOperation({ summary: 'Register new equipment' })
  async createEquipment(@Body() body: Partial<EquipmentEntity>) {
    // Implementation would use equipment repository
    return { equipment: body };
  }

  @Get('equipment')
  @ApiOperation({ summary: 'List equipment' })
  @ApiQuery({ name: 'status', required: false, enum: EquipmentStatus })
  @ApiQuery({ name: 'type', required: false, enum: EquipmentType })
  @ApiQuery({ name: 'criticality', required: false, enum: EquipmentCriticality })
  @ApiQuery({ name: 'warehouseId', required: false })
  async getEquipment(
    @Query('organizationId') organizationId: string,
    @Query('status') status?: EquipmentStatus,
    @Query('type') type?: EquipmentType,
    @Query('criticality') criticality?: EquipmentCriticality,
    @Query('warehouseId') warehouseId?: string,
  ) {
    // Implementation would query equipment repository
    return { equipment: [] };
  }

  @Get('equipment/:id')
  @ApiOperation({ summary: 'Get equipment details' })
  async getEquipmentById(@Param('id') id: string) {
    return { equipment: null };
  }

  @Put('equipment/:id')
  @ApiOperation({ summary: 'Update equipment' })
  async updateEquipment(@Param('id') id: string, @Body() body: Partial<EquipmentEntity>) {
    return { equipment: body };
  }

  @Get('equipment/:id/health')
  @ApiOperation({ summary: 'Get equipment health score' })
  async getHealthScore(@Param('id') id: string) {
    const healthScore = await this.equipmentMonitoringService.calculateHealthScore(id);
    return { healthScore };
  }

  @Post('equipment/:id/monitor')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger equipment monitoring update' })
  async monitorEquipment(@Param('id') id: string) {
    const equipment = await this.equipmentMonitoringService.updateEquipmentStatus(id);
    return { equipment };
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get predictive maintenance dashboard' })
  async getDashboard(@Query('organizationId') organizationId: string) {
    const dashboard = await this.equipmentMonitoringService.getEquipmentDashboard(organizationId);
    return { dashboard };
  }

  // Sensor Data
  @Post('sensor-readings')
  @ApiOperation({ summary: 'Ingest sensor reading' })
  async ingestReading(@Body() body: {
    sensorId: string;
    sensorType: SensorType;
    value: number;
    unit: string;
    timestamp?: string;
    metadata?: Record<string, any>;
  }) {
    const reading = await this.sensorDataService.ingestReading({
      sensorId: body.sensorId,
      sensorType: body.sensorType,
      value: body.value,
      unit: body.unit,
      timestamp: body.timestamp ? new Date(body.timestamp) : new Date(),
      metadata: body.metadata,
    });
    return { reading };
  }

  @Post('sensor-readings/batch')
  @ApiOperation({ summary: 'Ingest batch sensor readings' })
  async ingestBatch(@Body() body: { readings: Array<any> }) {
    const readings = await this.sensorDataService.ingestBatch(body.readings);
    return { readings, count: readings.length };
  }

  @Get('equipment/:equipmentId/sensors/:sensorId/readings')
  @ApiOperation({ summary: 'Get sensor readings' })
  @ApiQuery({ name: 'from', required: true })
  @ApiQuery({ name: 'to', required: true })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getReadings(
    @Param('equipmentId') equipmentId: string,
    @Param('sensorId') sensorId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('limit') limit?: number,
  ) {
    const readings = await this.sensorDataService.getReadings(
      equipmentId,
      sensorId,
      new Date(from),
      new Date(to),
      limit,
    );
    return { readings };
  }

  @Get('equipment/:equipmentId/health-data')
  @ApiOperation({ summary: 'Get equipment health data' })
  @ApiQuery({ name: 'hours', required: false, type: Number })
  async getHealthData(
    @Param('equipmentId') equipmentId: string,
    @Query('hours') hours?: number,
  ) {
    const data = await this.sensorDataService.getEquipmentHealthData(equipmentId, hours);
    return { data };
  }

  @Get('equipment/:equipmentId/sensors/:sensorId/anomalies')
  @ApiOperation({ summary: 'Detect sensor anomalies' })
  @ApiQuery({ name: 'hours', required: false, type: Number })
  async detectAnomalies(
    @Param('equipmentId') equipmentId: string,
    @Param('sensorId') sensorId: string,
    @Query('hours') hours?: number,
  ) {
    const anomalies = await this.sensorDataService.detectAnomalies(equipmentId, sensorId, hours);
    return { anomalies };
  }

  // Failure Predictions
  @Post('equipment/:equipmentId/predict')
  @ApiOperation({ summary: 'Run failure predictions for equipment' })
  async predictFailures(@Param('equipmentId') equipmentId: string) {
    const predictions = await this.failurePredictionService.predictFailures(equipmentId);
    return { predictions };
  }

  @Get('equipment/:equipmentId/predictions')
  @ApiOperation({ summary: 'Get failure predictions' })
  @ApiQuery({ name: 'status', required: false, enum: PredictionStatus })
  @ApiQuery({ name: 'type', required: false, enum: PredictionType })
  @ApiQuery({ name: 'severity', required: false, enum: PredictionSeverity })
  async getPredictions(
    @Param('equipmentId') equipmentId: string,
    @Query('status') status?: PredictionStatus,
    @Query('type') type?: PredictionType,
    @Query('severity') severity?: PredictionSeverity,
  ) {
    const predictions = await this.failurePredictionService.getPredictions(equipmentId, { status, type, severity });
    return { predictions };
  }

  @Get('predictions/:id')
  @ApiOperation({ summary: 'Get prediction details' })
  async getPrediction(@Param('id') id: string) {
    return { prediction: null };
  }

  @Post('predictions/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Acknowledge prediction' })
  async acknowledgePrediction(@Param('id') id: string, @Body() body: { userId: string }) {
    const prediction = await this.failurePredictionService.acknowledgePrediction(id, body.userId);
    return { prediction };
  }

  @Post('predictions/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve prediction' })
  async resolvePrediction(
    @Param('id') id: string,
    @Body() body: { userId: string; notes: string; wasAccurate: boolean },
  ) {
    const prediction = await this.failurePredictionService.resolvePrediction(id, body.userId, body.notes, body.wasAccurate);
    return { prediction };
  }

  @Post('predictions/:id/create-task')
  @ApiOperation({ summary: 'Create maintenance task from prediction' })
  async createTaskFromPrediction(@Param('id') id: string, @Body() body: { userId: string }) {
    const task = await this.failurePredictionService.createMaintenanceTaskFromPrediction(id, body.userId);
    return { task };
  }

  @Get('predictions/accuracy')
  @ApiOperation({ summary: 'Get prediction accuracy stats' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getAccuracy(@Query('organizationId') organizationId: string, @Query('days') days?: number) {
    const accuracy = await this.failurePredictionService.getPredictionAccuracy(organizationId, days);
    return { accuracy };
  }

  // Maintenance Schedules
  @Post('schedules')
  @ApiOperation({ summary: 'Create maintenance schedule' })
  async createSchedule(@Body() body: {
    equipmentId: string;
    name: string;
    description?: string;
    frequency: ScheduleFrequency;
    customCron?: string;
    intervalDays?: number;
    intervalHours?: number;
    scheduleConfig: MaintenanceScheduleEntity['schedule_config'];
    taskTemplate: MaintenanceScheduleEntity['task_template'];
    createdBy: string;
    expiresAt?: string;
  }) {
    const schedule = await this.maintenanceSchedulingService.createSchedule({
      ...body,
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
    });
    return { schedule };
  }

  @Get('schedules')
  @ApiOperation({ summary: 'List maintenance schedules' })
  @ApiQuery({ name: 'equipmentId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ScheduleStatus })
  async getSchedules(
    @Query('equipmentId') equipmentId?: string,
    @Query('status') status?: ScheduleStatus,
  ) {
    const schedules = await this.maintenanceSchedulingService.getSchedules(equipmentId, status);
    return { schedules };
  }

  @Get('schedules/:id')
  @ApiOperation({ summary: 'Get schedule details' })
  async getSchedule(@Param('id') id: string) {
    const schedule = await this.maintenanceSchedulingService.getSchedule(id);
    if (!schedule) return { schedule: null };
    return { schedule };
  }

  @Put('schedules/:id')
  @ApiOperation({ summary: 'Update schedule' })
  async updateSchedule(@Param('id') id: string, @Body() body: Partial<MaintenanceScheduleEntity>) {
    const schedule = await this.maintenanceSchedulingService.updateSchedule(id, body);
    return { schedule };
  }

  @Post('schedules/:id/pause')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pause schedule' })
  async pauseSchedule(@Param('id') id: string) {
    const schedule = await this.maintenanceSchedulingService.pauseSchedule(id);
    return { schedule };
  }

  @Post('schedules/:id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resume schedule' })
  async resumeSchedule(@Param('id') id: string) {
    const schedule = await this.maintenanceSchedulingService.resumeSchedule(id);
    return { schedule };
  }

  @Post('schedules/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel schedule' })
  async cancelSchedule(@Param('id') id: string) {
    const schedule = await this.maintenanceSchedulingService.cancelSchedule(id);
    return { schedule };
  }

  // Maintenance Tasks
  @Get('tasks')
  @ApiOperation({ summary: 'List maintenance tasks' })
  @ApiQuery({ name: 'equipmentId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: MaintenanceStatus })
  @ApiQuery({ name: 'assignedTo', required: false })
  @ApiQuery({ name: 'type', required: false, enum: MaintenanceType })
  @ApiQuery({ name: 'fromDate', required: false })
  @ApiQuery({ name: 'toDate', required: false })
  async getTasks(
    @Query('equipmentId') equipmentId?: string,
    @Query('status') status?: MaintenanceStatus,
    @Query('assignedTo') assignedTo?: string,
    @Query('type') type?: MaintenanceType,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const tasks = await this.maintenanceSchedulingService.getTasks({
      equipmentId,
      status,
      assignedTo,
      type,
      fromDate: fromDate ? new Date(fromDate) : undefined,
      toDate: toDate ? new Date(toDate) : undefined,
    });
    return { tasks };
  }

  @Get('tasks/overdue')
  @ApiOperation({ summary: 'Get overdue tasks' })
  async getOverdueTasks() {
    const tasks = await this.maintenanceSchedulingService.getOverdueTasks();
    return { tasks };
  }

  @Get('tasks/upcoming')
  @ApiOperation({ summary: 'Get upcoming tasks' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  async getUpcomingTasks(@Query('days') days?: number) {
    const tasks = await this.maintenanceSchedulingService.getUpcomingTasks(days);
    return { tasks };
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: 'Get task details' })
  async getTask(@Param('id') id: string) {
    const task = await this.maintenanceSchedulingService.getTask(id);
    if (!task) return { task: null };
    return { task };
  }

  @Put('tasks/:id')
  @ApiOperation({ summary: 'Update task' })
  async updateTask(@Param('id') id: string, @Body() body: Partial<MaintenanceTaskEntity>) {
    const task = await this.maintenanceSchedulingService.updateTask(id, body);
    return { task };
  }

  @Post('tasks/:id/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Start task' })
  async startTask(@Param('id') id: string, @Body() body: { userId: string }) {
    const task = await this.maintenanceSchedulingService.startTask(id, body.userId);
    return { task };
  }

  @Post('tasks/:id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Complete task' })
  async completeTask(
    @Param('id') id: string,
    @Body() body: {
      userId: string;
      checklist?: MaintenanceTaskEntity['checklist'];
      partsUsed?: MaintenanceTaskEntity['parts_used'];
      labor?: MaintenanceTaskEntity['labor'];
      findings?: MaintenanceTaskEntity['findings'];
      downtime?: MaintenanceTaskEntity['downtime'];
      actualCost?: number;
      nextMaintenanceDue?: string;
    },
  ) {
    const task = await this.maintenanceSchedulingService.completeTask(id, body.userId, {
      ...body,
      nextMaintenanceDue: body.nextMaintenanceDue ? new Date(body.nextMaintenanceDue) : undefined,
    });
    return { task };
  }

  @Post('tasks/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel task' })
  async cancelTask(@Param('id') id: string, @Body() body: { reason: string }) {
    const task = await this.maintenanceSchedulingService.cancelTask(id, body.reason);
    return { task };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get maintenance statistics' })
  async getStats(@Query('organizationId') organizationId: string) {
    const stats = await this.maintenanceSchedulingService.getMaintenanceStats(organizationId);
    return { stats };
  }
}