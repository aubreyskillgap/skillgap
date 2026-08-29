import { UserEntity } from "../../users/entities/user.entity";

export type AuthResponse = {
    access_token: string;
    refresh_token: string;
    user: UserEntity;
};
