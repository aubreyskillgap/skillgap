import { IsString, IsNumber, IsOptional, IsBoolean, IsUUID, IsArray, Min, ValidateNested, ArrayMaxSize, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateContestDto {
  @IsOptional()
  @IsUUID()
  opponentId?: string;

  @IsString()
  @IsOptional()
  game?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsNumber()
  @Min(1)
  stake: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isOpen?: boolean;

  @IsOptional()
  @IsBoolean()
  isGroup?: boolean;

  @IsOptional()
  @IsBoolean()
  isOnline?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[];

  @IsOptional()
  @IsString()
  refereeTag?: string;

  @IsOptional()
  @IsString()
  refereeEmail?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  opponentIds?: string[];

  @IsOptional()
  @IsBoolean()
  isTeamBased?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TeamDto)
  @ArrayMaxSize(2)
  teams?: TeamDto[];
}

export class TeamDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsUUID()
  @IsOptional()
  captainId?: string;

  @IsArray()
  @IsUUID(undefined, { each: true })
  @ArrayMinSize(2)
  memberIds: string[];
}

export class SettleContestDto {
  @IsUUID()
  winnerId: string;
}

export class AcceptContestDto {
  // Currently empty, can add fields like confirmation message if needed
}

export class DeclineContestDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class UpdateContestDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  stake?: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  game?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsBoolean()
  isOpen?: boolean;

  @IsOptional()
  @IsBoolean()
  isOnline?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[];

  @IsOptional()
  @IsUUID()
  opponentId?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  opponentIds?: string[];

  @IsOptional()
  @IsBoolean()
  isGroup?: boolean;

  @IsOptional()
  @IsString()
  refereeTag?: string;

  @IsOptional()
  @IsString()
  refereeEmail?: string;
}

export class AcceptRefereeDto {
  // Can be extended if needed
}

export class DeclineRefereeDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class CastVoteDto {
  @IsUUID()
  selectedWinnerId: string;
}

export class CreateChatMessageDto {
  @IsOptional()
  @IsString()
  message?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];

  @IsOptional()
  @IsUUID()
  replyToId?: string;
}
