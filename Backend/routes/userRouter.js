const express = require("express");
const userController = require("../controllers/userController");
const { requireAuth, optionalAuth } = require("../middleware/authMiddleware");

const userRouter = express.Router();

userRouter.post("/signup", userController.signup);
userRouter.post("/login", userController.login);
userRouter.get("/", userController.getAllUsers);
userRouter.get("/:id", optionalAuth, userController.getUserProfile);
userRouter.put("/:id", requireAuth, userController.updateUserProfile);
userRouter.delete("/:id", requireAuth, userController.deleteUserProfile);
userRouter.post("/:id/follow", requireAuth, userController.toggleFollowUser);

module.exports = userRouter;
