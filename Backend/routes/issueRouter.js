const express = require("express");
const issueController = require("../controllers/issueController");
const { requireAuth } = require("../middleware/authMiddleware");

const issueRouter = express.Router();

issueRouter.post("/:repoId", requireAuth, issueController.createIssue);
issueRouter.get("/:repoId", issueController.getAllIssues);
issueRouter.get("/detail/:id", issueController.getIssueById);
issueRouter.put("/detail/:id", requireAuth, issueController.updateIssueById);
issueRouter.delete("/detail/:id", requireAuth, issueController.deleteIssueById);

module.exports = issueRouter;
