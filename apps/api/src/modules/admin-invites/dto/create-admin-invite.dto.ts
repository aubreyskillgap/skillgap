import { IsArray, IsEmail, IsNotEmpty, IsString } from "class-validator";

export class CreateAdminInviteDto {
  @IsNotEmpty()
  @IsString()
  firstName: string;

  @IsNotEmpty()
  @IsString()
  lastName: string;

  @IsNotEmpty()
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @IsString()
  roleName: string;

  @IsArray()
  @IsString({ each: true })
  permissionNames: string[];
}
