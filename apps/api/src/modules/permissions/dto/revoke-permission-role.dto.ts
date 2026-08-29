import { IsNotEmpty, IsString } from "class-validator";

export class RevokePermissionFromRoleDto {
    @IsString()
    @IsNotEmpty()
    role: string;
    
    @IsString()
    @IsNotEmpty()
    permission: string;
}
