import usersRepository from "./users.repository.js";

export const usersService = {
  async listContactsFor({ userId, limit, before, beforeId }) {
    return usersRepository.listForSidebar({ excludeId: userId, limit, before, beforeId });
  },
};

export default usersService;
