import {
  SkillType,
  ProficiencyLevel,
  GigStatus,
  GigApplicationStatus,
  EmployeeSkill,
  GigRequirement,
} from '../entities';

export class UpsertSkillInventoryDto {
  skills: EmployeeSkill[];
  skill_taxonomy?: string[];
  bio?: string;
  headline?: string;
  work_preferences?: {
    remote?: boolean;
    onsite?: boolean;
    hybrid?: boolean;
    travel_willingness?: number;
    preferred_departments?: string[];
  };
}

export class SkillInventoryQueryDto {
  user_id?: string;
  skill_name?: string;
  skill_type?: SkillType;
  min_proficiency?: ProficiencyLevel;
  page?: number;
  limit?: number;
}

export class CreateGigDto {
  title: string;
  description: string;
  department: string;
  requirements: GigRequirement[];
  required_skills?: string[];
  effort?: { hours_estimate: number; duration_weeks: number; level: 'junior' | 'mid' | 'senior' | 'lead' };
  start_date?: string;
  end_date?: string;
  compensation?: { type: 'fixed' | 'hourly'; amount: number; currency: string };
}

export class UpdateGigDto {
  title?: string;
  description?: string;
  department?: string;
  requirements?: GigRequirement[];
  required_skills?: string[];
  status?: GigStatus;
  effort?: { hours_estimate: number; duration_weeks: number; level: 'junior' | 'mid' | 'senior' | 'lead' };
  start_date?: string;
  end_date?: string;
  compensation?: { type: 'fixed' | 'hourly'; amount: number; currency: string };
}

export class ApplyToGigDto {
  cover_letter?: string;
  matched_skills?: string[];
  proposed?: { hours_per_week?: number; start_date?: string; rate?: number };
}

export class ReviewApplicationDto {
  status: GigApplicationStatus;
  review_notes?: string;
}

export class SelectGigUserDto {
  user_id: string;
}

export class GigQueryDto {
  status?: GigStatus;
  department?: string;
  owner_user_id?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export class CreateCareerPathDto {
  target_role: string;
  current_role?: string;
  gap_skills: Array<{ skill_name: string; current_level: ProficiencyLevel; target_level: ProficiencyLevel }>;
  recommended_learning?: Array<{ title: string; type: 'course' | 'certification' | 'on_the_job'; provider?: string; url?: string }>;
  milestones?: Array<{ title: string; target_date?: string; completed: boolean }>;
}

export class TalentSearchDto {
  skill_name: string;
  min_proficiency?: ProficiencyLevel;
  department?: string;
  page?: number;
  limit?: number;
}
