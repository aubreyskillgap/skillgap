import { IsString, IsNumber, IsOptional, IsBoolean, IsUUID } from 'class-validator';

export class CreateDisputeDto {
  @IsUUID()
  contestId: string;

  @IsUUID()
  hostId: string;

  @IsUUID()
  opponentId: string;

  @IsString()
  game: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNumber()
  stake: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsBoolean()
  isGroup?: boolean;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  votes?: string;
}

export class ResolveDisputeDto {
  @IsUUID()
  winnerId: string;

  @IsOptional()
  @IsUUID()
  winnerTeamId?: string;
}
