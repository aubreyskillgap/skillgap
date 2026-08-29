export type JwtPayload = {
    sub: string;
    sid: string;
    email: string;
    roles: string[];
    permissions: string[];
};