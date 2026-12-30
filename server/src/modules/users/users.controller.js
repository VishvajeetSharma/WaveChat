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

  async search(req, res) {
    const users = await usersService.search({
      userId: req.user.id,
      query: req.query.q,
      limit: req.query.limit,
    });
    res.json({ users });
  },

  async block(req, res) {
    await usersService.block({
      blockerId: req.user.id,
      blockedId: req.params.id,
    });
    res.status(204).end();
  },

  async report(req, res) {
    await usersService.report({
      reporterId: req.user.id,
      reportedId: req.params.id,
      reason: req.body.reason,
    });
    res.status(201).json({ reported: true });
  },
};

export default usersController;
