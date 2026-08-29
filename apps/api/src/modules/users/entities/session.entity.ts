import { Exclude, Type } from "class-transformer";
import { UserEntity } from "./user.entity";

export class SessionEntity {
    @Type(() => UserEntity)
    user?: Partial<UserEntity>;

    @Exclude()
    refreshToken: string;

    constructor(partial: Partial<SessionEntity>) {
        Object.assign(this, partial);
    }
}