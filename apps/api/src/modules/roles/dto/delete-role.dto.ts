import { IsNotEmpty, IsString } from "class-validator";

export class DeleteRoleDto {
    @IsString()
    @IsNotEmpty()
    id: string;
}