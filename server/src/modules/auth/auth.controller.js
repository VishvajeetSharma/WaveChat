import authService from "./auth.service.js";
import {
  clearRefreshCookie,
  getRefreshCookie,
  setRefreshCookie,
} from "./auth.cookies.js";

export const authController = {
  async signup(req, res) {
    const { refreshToken, ...result } = await authService.signup(req.body);
    setRefreshCookie(res, refreshToken);
    res.status(201).json(result);
  },

  async login(req, res) {
    const { refreshToken, ...result } = await authService.login(req.body);
    setRefreshCookie(res, refreshToken);
    res.json(result);
  },

  async refresh(req, res) {
    try {
      const { refreshToken, ...result } = await authService.refresh(getRefreshCookie(req));
      setRefreshCookie(res, refreshToken);
      res.json(result);
    } catch (error) {
      if (error.statusCode === 401) clearRefreshCookie(res);
      throw error;
    }
  },

  async logout(req, res) {
    try {
      await authService.logout(getRefreshCookie(req));
    } finally {
      clearRefreshCookie(res);
    }
    res.status(204).end();
  },

  async changePassword(req, res) {
    await authService.changePassword({
      userId: req.user.id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });
    res.status(204).end();
  },

  async logoutAll(req, res) {
    await authService.logoutAll(req.user.id);
    req.app.get("io").in(`user:${req.user.id}`).disconnectSockets(true);
    res.status(204).end();
  },
};

export default authController;
