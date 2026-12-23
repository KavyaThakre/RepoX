const express = require("express");
const repoController = require("../controllers/repoController");
const { requireAuth, optionalAuth } = require("../middleware/authMiddleware");

const repoRouter = express.Router();

repoRouter.post("/", requireAuth, repoController.createRepository);
repoRouter.get("/", optionalAuth, repoController.getAllRepositories);
repoRouter.get("/user/:userId", optionalAuth, repoController.fetchRepositoriesForUser);
repoRouter.get("/:id/download", optionalAuth, repoController.downloadRepositoryZip);
repoRouter.get("/:id", optionalAuth, repoController.fetchRepositoryById);
repoRouter.put("/:id", requireAuth, repoController.updateRepositoryById);
repoRouter.post("/:id/commits", requireAuth, repoController.createRepoCommit);
repoRouter.delete("/:id/files", requireAuth, repoController.deleteFileFromRepo);
repoRouter.post(
  "/:id/commits/:commitId/revert",
  requireAuth,
  repoController.revertRepoCommit
);
repoRouter.post("/:id/sync-local", requireAuth, repoController.syncLocalCommitsToRepo);
repoRouter.post("/:id/sync-s3", requireAuth, repoController.syncS3CommitsToRepo);
repoRouter.post("/:id/push-commits", requireAuth, repoController.pushCommitsFromCli);
repoRouter.patch("/:id/visibility", requireAuth, repoController.toggleVisibilityById);
repoRouter.post("/:id/star", requireAuth, repoController.toggleStarRepository);
repoRouter.delete("/:id", requireAuth, repoController.deleteRepositoryById);

module.exports = repoRouter;
