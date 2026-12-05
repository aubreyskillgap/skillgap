import { IsNotEmpty, IsString } from "class-validator";

export class AssignPermissionToRoleDto {
    @IsString()
    @IsNotEmpty()
    roleName: string;
    
    @IsString()
    @IsNotEmpty()
    permissionName: string;
}
