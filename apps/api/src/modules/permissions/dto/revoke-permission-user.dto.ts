import { IsNotEmpty, IsString } from "class-validator";

export class RevokePermissionFromUserDto {
    @IsString()
    @IsNotEmpty()
    userId: string;
    
    @IsString()
    @IsNotEmpty()
    permission: string;
}
