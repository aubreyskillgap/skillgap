import { IContestCategory } from "@/services/contest";
import { Control } from "react-hook-form";

// Contest creation mode types
export type ContestEnvironment = "online" | "offline";
export type ChallengeType = "1v1" | "multi" | "team";

// Team member structure
export interface ITeamMember {
  id: string;
  username: string;
}

// Team structure for form
export interface IFormTeam {
  name?: string;

  captainId?: string;
  memberIds: string[];
  memberUsernames: string[];
}

// Main form values
export interface CreateContestFormValues {
  environment: ContestEnvironment;
  categoryId: string;
  challengeType: ChallengeType;
  listInArena: boolean;
  stake: number;
  description?: string;
  hashtags?: string[];
  // 1v1 mode
  opponentTag?: string;
  opponentId?: string;
  // Multi mode (invitations)
  opponentIds?: string[];
  opponentUsernames?: string[];
  // Team mode
  teams?: IFormTeam[];
  // Referee (offline only)
  refereeTag?: string;
  refereeEmail?: string;
}

// Context for non-form state
export interface ContestMetaState {
  isEditMode: boolean;
  contestId: string | null;
  selectedCategory: IContestCategory | null;
  categoryIsTeamBased: boolean;
  isLoading: boolean;
  isSubmitting: boolean;
}

// Section component props base
export interface SectionProps {
  control: Control<CreateContestFormValues, any, any>;
  theme: boolean | null;
}

// Extended props for specific sections
export interface ParticipantsSectionProps extends SectionProps {
  challengeType: ChallengeType;
  categoryIsTeamBased: boolean;
  currentUserId?: string;
}

export interface RefereeSectionProps extends SectionProps {
  isOffline: boolean;
}
