import { IsNotEmpty, IsString } from "class-validator";

export class AssignPermissionToUserDto {
    @IsString()
    @IsNotEmpty()
    userId: string;
    
    @IsString()
    @IsNotEmpty()
    permission: string;
}
