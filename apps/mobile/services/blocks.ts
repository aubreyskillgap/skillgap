import { API } from "./api";
import { IOtherUserRecord } from "./user";

export interface IBlockedUserRecord {
  id: string;
  blockerId: string;
  blockedId: string;
  createdAt: string;
  blocked: IOtherUserRecord;
}

export class BlocksService {
  static blockUser = async (userId: string) => {
    return API.POST(`/blocks/${userId}`);
  };

  static unblockUser = async (userId: string) => {
    return API.DELETE(`/blocks/${userId}`);
  };

  static getBlockedUsers = async (page: number = 1, perPage: number = 10) => {
    const response = await API.GET(`/blocks?page=${page}&perPage=${perPage}`);
    if (response.success && response.data) {
      return response.data;
    }
    return { data: [], meta: { totalPages: 0, totalItems: 0 } };
  };
}
