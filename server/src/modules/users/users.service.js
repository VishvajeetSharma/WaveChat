import usersRepository from "./users.repository.js";
import { AppError } from "../../errors/AppError.js";

export const usersService = {
  async listContactsFor({ userId, limit, before, beforeId }) {
    return usersRepository.listForSidebar({ excludeId: userId, limit, before, beforeId });
  },

  search({ userId, query, limit }) {
    return usersRepository.search({ query, excludeId: userId, limit });
  },

  block({ blockerId, blockedId }) {
    if (blockerId === blockedId) throw AppError.badRequest("Cannot block yourself");
    return usersRepository.block({ blockerId, blockedId });
  },

  report({ reporterId, reportedId, reason }) {
    if (reporterId === reportedId) throw AppError.badRequest("Cannot report yourself");
    return usersRepository.report({ reporterId, reportedId, reason });
  },
};

export default usersService;
