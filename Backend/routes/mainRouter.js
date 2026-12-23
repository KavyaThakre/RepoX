const express = require("express");
const mongoose = require("mongoose");
const userRouter = require("./userRouter");
const repoRouter = require("./repoRouter");
const issueRouter = require("./issueRouter");

const mainRouter = express.Router();

function requireDbConnection(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: "Database not connected. Verify MONGO_DB in Backend/.env.",
    });
  }
  return next();
}

mainRouter.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "RepoX API",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

mainRouter.use("/users", requireDbConnection, userRouter);
mainRouter.use("/repos", requireDbConnection, repoRouter);
mainRouter.use("/issues", requireDbConnection, issueRouter);

module.exports = mainRouter;
