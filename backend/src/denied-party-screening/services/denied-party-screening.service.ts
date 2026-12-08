import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import {
  DeniedPartyList,
  DeniedPartyEntry,
  ScreeningRecord,
  ScreeningMatch,
  ListType,
  ListSource,
  ListStatus,
  PartyType,
  ScreeningType,
  ScreeningStatus,
  MatchStatus,
  MatchConfidence,
} from '../entities';
import {
  CreateDeniedPartyListDto,
  UpdateDeniedPartyListDto,
  DeniedPartyListResponseDto,
  ListDeniedPartyListsDto,
  CreateDeniedPartyEntryDto,
  DeniedPartyEntryResponseDto,
  CreateScreeningRecordDto,
  ScreeningRecordResponseDto,
  ListScreeningRecordsDto,
  ScreeningMatchResponseDto,
  UpdateScreeningMatchDto,
  ScreenEntityDto,
  ScreeningResultDto,
  DeniedPartyStatsDto,
} from '../dto';

@Injectable()
export class DeniedPartyScreeningService {
  private readonly logger = new Logger(DeniedPartyScreeningService.name);

  constructor(
    @InjectRepository(DeniedPartyList)
    private readonly listRepository: Repository<DeniedPartyList>,
    @InjectRepository(DeniedPartyEntry)
    private readonly entryRepository: Repository<DeniedPartyEntry>,
    @InjectRepository(ScreeningRecord)
    private readonly screeningRepository: Repository<ScreeningRecord>,
    @InjectRepository(ScreeningMatch)
    private readonly matchRepository: Repository<ScreeningMatch>,
  ) {}

  async createList(
    organizationId: string,
    createDto: CreateDeniedPartyListDto,
    userId: string,
  ): Promise<DeniedPartyList> {
    const listId = `LIST-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const list = this.listRepository.create({
        ...createDto,
        organizationId,
        listId,
        createdById: userId,
        status: ListStatus.ACTIVE,
        entryCount: 0,
      });
      return await this.listRepository.save(list);
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create denied party list: ${error.message}`,
      );
    }
  }

  async findLists(
    organizationId: string,
    filters: ListDeniedPartyListsDto,
  ): Promise<{ data: DeniedPartyList[]; total: number }> {
    const query = this.listRepository
      .createQueryBuilder('list')
      .where('list.organizationId = :organizationId', { organizationId });

    if (filters.listType) {
      query.andWhere('list.listType = :listType', { listType: filters.listType });
    }
    if (filters.source) {
      query.andWhere('list.source = :source', { source: filters.source });
    }
    if (filters.status) {
      query.andWhere('list.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        '(list.name ILIKE :search OR list.listId ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit).orderBy('list.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findListById(
    organizationId: string,
    listId: string,
  ): Promise<DeniedPartyList> {
    const list = await this.listRepository.findOne({
      where: { id: listId, organizationId },
      relations: ['entries'],
    });

    if (!list) {
      throw new NotFoundException(`Denied party list not found: ${listId}`);
    }
    return list;
  }

  async updateList(
    organizationId: string,
    listId: string,
    updateDto: UpdateDeniedPartyListDto,
    userId: string,
  ): Promise<DeniedPartyList> {
    const list = await this.findListById(organizationId, listId);
    Object.assign(list, updateDto, { updatedById: userId });
    return await this.listRepository.save(list);
  }

  async deleteList(organizationId: string, listId: string): Promise<void> {
    const list = await this.findListById(organizationId, listId);
    await this.listRepository.remove(list);
  }

  async createEntry(
    organizationId: string,
    listId: string,
    createDto: CreateDeniedPartyEntryDto,
  ): Promise<DeniedPartyEntry> {
    const list = await this.findListById(organizationId, listId);

    const entryId = `ENTRY-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    try {
      const entry = this.entryRepository.create({
        ...createDto,
        organizationId,
        listId,
        entryId,
      });
      const saved = await this.entryRepository.save(entry);

      list.entryCount += 1;
      list.lastUpdatedAt = new Date();
      await this.listRepository.save(list);

      return saved;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to create denied party entry: ${error.message}`,
      );
    }
  }

  async findEntries(
    organizationId: string,
    listId: string,
  ): Promise<DeniedPartyEntry[]> {
    return this.entryRepository.find({
      where: { organizationId, listId },
      order: { createdAt: 'DESC' },
    });
  }

  async screenEntity(
    organizationId: string,
    screenDto: ScreenEntityDto,
  ): Promise<ScreeningResultDto> {
    const screeningId = `SCREEN-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .substring(2, 6)
      .toUpperCase()}`;

    const listsToScreen = screenDto.listsScreened || [];

    const lists = await this.listRepository.find({
      where: {
        organizationId,
        status: ListStatus.ACTIVE,
        ...(listsToScreen.length > 0 ? { listId: In(listsToScreen) } : {}),
      },
    });

    let totalMatches = 0;
    let truePositives = 0;
    let falsePositives = 0;
    let matchScore = 0;
    const matches: ScreeningMatchResponseDto[] = [];

    const screeningRecord = this.screeningRepository.create({
      organizationId,
      screeningId,
      screeningType: screenDto.screeningType,
      status: ScreeningStatus.COMPLETED,
      entityName: screenDto.entityName,
      entityType: screenDto.entityType,
      entityId: screenDto.entityId,
      entityAttributes: screenDto.entityAttributes,
      listsScreened: lists.map((l) => l.listId),
      totalMatches: 0,
      truePositives: 0,
      falsePositives: 0,
      matchScore: 0,
    });
    const savedScreening = await this.screeningRepository.save(screeningRecord);

    for (const list of lists) {
      const entries = await this.entryRepository.find({
        where: { organizationId, listId: list.id },
      });

      for (const entry of entries) {
        const similarity = this.calculateSimilarity(
          screenDto.entityName,
          entry.name,
        );

        if (similarity > 0.7) {
          const matchId = `MATCH-${Date.now().toString(36)}-${Math.random()
            .toString(36)
            .substring(2, 6)
            .toUpperCase()}`;

          let confidence: MatchConfidence = MatchConfidence.LOW;
          if (similarity > 0.95) confidence = MatchConfidence.EXACT;
          else if (similarity > 0.85) confidence = MatchConfidence.HIGH;
          else if (similarity > 0.75) confidence = MatchConfidence.MEDIUM;

          const match = this.matchRepository.create({
            organizationId,
            screeningRecordId: savedScreening.id,
            listId: list.id,
            entryId: entry.id,
            matchId,
            matchedName: entry.name,
            listName: list.name,
            listType: list.listType,
            confidence,
            similarityScore: Math.round(similarity * 100) / 100,
            matchStatus: MatchStatus.PENDING_REVIEW,
            matchReason: `Name similarity ${Math.round(similarity * 100)}% with denied party entry`,
          });
          const savedMatch = await this.matchRepository.save(match);

          totalMatches++;
          matchScore += Number(savedMatch.similarityScore);

          matches.push({
            id: savedMatch.id,
            screeningRecordId: savedMatch.screeningRecordId,
            matchId: savedMatch.matchId,
            matchedName: savedMatch.matchedName,
            listName: savedMatch.listName,
            listType: savedMatch.listType,
            confidence: savedMatch.confidence,
            similarityScore: Number(savedMatch.similarityScore),
            matchStatus: savedMatch.matchStatus,
            matchReason: savedMatch.matchReason,
            analystDecision: savedMatch.analystDecision,
            analystNotes: savedMatch.analystNotes,
            decidedAt: savedMatch.decidedAt,
            createdAt: savedMatch.createdAt,
            updatedAt: savedMatch.updatedAt,
          });
        }
      }
    }

    if (totalMatches > 0) {
      matchScore = Math.round((matchScore / totalMatches) * 100) / 100;
      savedScreening.status = ScreeningStatus.MATCH_FOUND;
    } else {
      savedScreening.status = ScreeningStatus.NO_MATCH;
    }

    savedScreening.totalMatches = totalMatches;
    savedScreening.matchScore = matchScore;
    await this.screeningRepository.save(savedScreening);

    return {
      screeningId: savedScreening.screeningId,
      entityName: savedScreening.entityName,
      status: savedScreening.status,
      totalMatches: savedScreening.totalMatches,
      truePositives: savedScreening.truePositives,
      falsePositives: savedScreening.falsePositives,
      matchScore: Number(savedScreening.matchScore),
      matches,
    };
  }

  async findScreeningRecords(
    organizationId: string,
    filters: ListScreeningRecordsDto,
  ): Promise<{ data: ScreeningRecord[]; total: number }> {
    const query = this.screeningRepository
      .createQueryBuilder('screening')
      .where('screening.organizationId = :organizationId', { organizationId });

    if (filters.screeningType) {
      query.andWhere('screening.screeningType = :type', {
        type: filters.screeningType,
      });
    }
    if (filters.status) {
      query.andWhere('screening.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        'screening.entityName ILIKE :search',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    query.skip((page - 1) * limit).take(limit).orderBy('screening.createdAt', 'DESC');

    const [data, total] = await query.getManyAndCount();
    return { data, total };
  }

  async findScreeningRecordById(
    organizationId: string,
    screeningId: string,
  ): Promise<ScreeningRecord> {
    const record = await this.screeningRepository.findOne({
      where: { id: screeningId, organizationId },
      relations: ['matches'],
    });

    if (!record) {
      throw new NotFoundException(`Screening record not found: ${screeningId}`);
    }
    return record;
  }

  async findMatches(
    organizationId: string,
    screeningRecordId: string,
  ): Promise<ScreeningMatch[]> {
    return this.matchRepository.find({
      where: { organizationId, screeningRecordId },
      order: { similarityScore: 'DESC', createdAt: 'DESC' },
    });
  }

  async updateMatch(
    organizationId: string,
    matchId: string,
    updateDto: UpdateScreeningMatchDto,
    userId: string,
  ): Promise<ScreeningMatch> {
    const match = await this.matchRepository.findOne({
      where: { id: matchId, organizationId },
    });

    if (!match) {
      throw new NotFoundException(`Screening match not found: ${matchId}`);
    }

    Object.assign(match, updateDto);

    if (
      updateDto.matchStatus &&
      updateDto.matchStatus !== MatchStatus.PENDING_REVIEW
    ) {
      match.decidedAt = new Date();
      match.decidedById = userId;
    }

    return await this.matchRepository.save(match);
  }

  async deleteMatch(
    organizationId: string,
    matchId: string,
  ): Promise<void> {
    const match = await this.matchRepository.findOne({
      where: { id: matchId, organizationId },
    });

    if (!match) {
      throw new NotFoundException(`Screening match not found: ${matchId}`);
    }

    await this.matchRepository.remove(match);
  }

  async getStats(organizationId: string): Promise<DeniedPartyStatsDto> {
    const lists = await this.listRepository.find({ where: { organizationId } });
    const entries = await this.entryRepository.find({ where: { organizationId } });
    const screenings = await this.screeningRepository.find({ where: { organizationId } });
    const matches = await this.matchRepository.find({ where: { organizationId } });

    const totalLists = lists.length;
    const activeLists = lists.filter((l) => l.status === ListStatus.ACTIVE).length;
    const totalEntries = entries.length;

    const entriesByType: Record<PartyType, number> = {
      [PartyType.INDIVIDUAL]: 0,
      [PartyType.ORGANIZATION]: 0,
      [PartyType.VESSEL]: 0,
      [PartyType.AIRCRAFT]: 0,
    };
    for (const entry of entries) {
      entriesByType[entry.partyType] = (entriesByType[entry.partyType] || 0) + 1;
    }

    const entriesByCountry: Record<string, number> = {};
    for (const entry of entries) {
      if (entry.country) {
        entriesByCountry[entry.country] = (entriesByCountry[entry.country] || 0) + 1;
      }
    }

    const totalScreenings = screenings.length;
    const screeningsByType: Record<ScreeningType, number> = {
      [ScreeningType.CUSTOMER]: 0,
      [ScreeningType.SUPPLIER]: 0,
      [ScreeningType.PARTNER]: 0,
      [ScreeningType.EMPLOYEE]: 0,
      [ScreeningType.TRANSACTION]: 0,
    };
    for (const s of screenings) {
      screeningsByType[s.screeningType] = (screeningsByType[s.screeningType] || 0) + 1;
    }

    const screeningsByStatus: Record<ScreeningStatus, number> = {
      [ScreeningStatus.PENDING]: 0,
      [ScreeningStatus.COMPLETED]: 0,
      [ScreeningStatus.MATCH_FOUND]: 0,
      [ScreeningStatus.NO_MATCH]: 0,
      [ScreeningStatus.ERROR]: 0,
      [ScreeningStatus.REVIEW_REQUIRED]: 0,
    };
    for (const s of screenings) {
      screeningsByStatus[s.status] = (screeningsByStatus[s.status] || 0) + 1;
    }

    const totalMatches = matches.length;
    const matchesByStatus: Record<MatchStatus, number> = {
      [MatchStatus.PENDING_REVIEW]: 0,
      [MatchStatus.TRUE_POSITIVE]: 0,
      [MatchStatus.FALSE_POSITIVE]: 0,
      [MatchStatus.ESCALATED]: 0,
      [MatchStatus.RESOLVED]: 0,
    };
    for (const m of matches) {
      matchesByStatus[m.matchStatus] = (matchesByStatus[m.matchStatus] || 0) + 1;
    }

    const matchesByConfidence: Record<MatchConfidence, number> = {
      [MatchConfidence.EXACT]: 0,
      [MatchConfidence.HIGH]: 0,
      [MatchConfidence.MEDIUM]: 0,
      [MatchConfidence.LOW]: 0,
    };
    for (const m of matches) {
      matchesByConfidence[m.confidence] = (matchesByConfidence[m.confidence] || 0) + 1;
    }

    const truePositives = matches.filter(
      (m) => m.matchStatus === MatchStatus.TRUE_POSITIVE,
    ).length;
    const falsePositives = matches.filter(
      (m) => m.matchStatus === MatchStatus.FALSE_POSITIVE,
    ).length;
    const pendingReviews = matches.filter(
      (m) => m.matchStatus === MatchStatus.PENDING_REVIEW,
    ).length;

    const recentScreenings = screenings
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .map((s) => this.toScreeningResponseDto(s));

    return {
      totalLists,
      activeLists,
      totalEntries,
      entriesByType,
      entriesByCountry,
      totalScreenings,
      screeningsByType,
      screeningsByStatus,
      totalMatches,
      matchesByStatus,
      matchesByConfidence,
      truePositives,
      falsePositives,
      pendingReviews,
      recentScreenings,
    };
  }

  private calculateSimilarity(a: string, b: string): number {
    const s1 = a.toLowerCase().trim();
    const s2 = b.toLowerCase().trim();

    if (s1 === s2) return 1.0;
    if (s1.length === 0 || s2.length === 0) return 0.0;

    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  private toScreeningResponseDto(
    record: ScreeningRecord,
  ): ScreeningRecordResponseDto {
    return {
      id: record.id,
      organizationId: record.organizationId,
      screeningId: record.screeningId,
      screeningType: record.screeningType,
      status: record.status,
      entityName: record.entityName,
      entityType: record.entityType,
      entityId: record.entityId,
      totalMatches: record.totalMatches,
      truePositives: record.truePositives,
      falsePositives: record.falsePositives,
      matchScore: Number(record.matchScore),
      screeningNotes: record.screeningNotes,
      reviewedAt: record.reviewedAt,
      reviewNotes: record.reviewNotes,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
