import usersService from "./users.service.js";

export const usersController = {
  async list(req, res) {
    const users = await usersService.listContactsFor({
      userId: req.user.id,
      limit: req.query.limit,
      before: req.query.before,
      beforeId: req.query.beforeId,
    });
    res.json({ users });
  },
};

export default usersController;
