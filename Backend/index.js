#!/usr/bin/env node
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("node:http");
const path = require("node:path");
const { Server } = require("socket.io");
const dotenv = require("dotenv");
const yargs = require("yargs");
const { hideBin } = require("yargs/helpers");

const { init } = require("./controllers/init");
const { add } = require("./controllers/add");
const { commit } = require("./controllers/commit");
const { status } = require("./controllers/status");
const { log } = require("./controllers/log");
const { revert } = require("./controllers/revert");
const { loginCli, logoutCli } = require("./controllers/cliAuth");
const { linkRemote } = require("./controllers/remote");
const { cloneRepo } = require("./controllers/clone");
const mainRouter = require("./routes/mainRouter");

dotenv.config({ path: path.join(__dirname, ".env") });

yargs(hideBin(process.argv))
  .command("init", "Initialize a new RepoX repository", {}, init)
  .command("start", "Start the RepoX API server", {}, startServer)
  .command(
    "login [identifier] [password]",
    "Authenticate CLI with your RepoX web account",
    (y) => {
      y.positional("identifier", { type: "string", description: "Username or email" });
      y.positional("password", { type: "string", description: "Account password" });
      y.option("api", { type: "string", description: "RepoX API base URL" });
    },
    (argv) => loginCli(argv.identifier, argv.password, argv.api)
  )
  .command("logout", "Sign out of RepoX CLI", {}, logoutCli)
  .command(
    "remote <repo>",
    "Link this local repo to a web repository (name or ID)",
    (y) => {
      y.positional("repo", { type: "string", description: "Repository name or ID" });
    },
    (argv) => linkRemote(argv.repo)
  )
  .command(
    "clone <repo> [dir]",
    "Clone a remote web repository to your computer",
    (y) => {
      y.positional("repo", {
        type: "string",
        description: "Repository name, owner/name, or ID",
      });
      y.positional("dir", {
        type: "string",
        description: "Optional destination folder",
      });
    },
    (argv) => cloneRepo(argv.repo, argv.dir)
  )
  .command(
    "add <file>",
    "Stage a file or directory (use . for all)",
    (y) => {
      y.positional("file", {
        description: "File or directory to stage",
        type: "string",
      });
    },
    (argv) => add(argv.file)
  )
  .command(
    "commit <message>",
    "Commit staged files",
    (y) => {
      y.positional("message", {
        description: "Commit message",
        type: "string",
      });
    },
    (argv) => commit(argv.message)
  )
  .command("status", "Show staged and unstaged files", {}, status)
  .command("log", "Show commit history", {}, log)
  .command("push", "Push commits to S3", {}, () => require("./controllers/push").push())
  .command("pull", "Pull commits from S3", {}, () => require("./controllers/pull").pull())
  .command(
    "revert <commitId>",
    "Revert working directory back to a commit",
    (y) => {
      y.positional("commitId", {
        description: "Commit ID to revert to",
        type: "string",
      });
    },
    (argv) => revert(argv.commitId)
  )
  .demandCommand(1, "Please provide a command (e.g., init, add, commit, start)")
  .help().argv;

function startServer() {
  const app = express();
  const port = process.env.PORT || 3000;
  const mongoURI = process.env.MONGO_DB;

  const allowedOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",").map((s) => s.trim()).filter(Boolean)
    : "*";

  app.use(cors({ origin: allowedOrigins }));
  app.use(express.json({ limit: "5mb" }));

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    },
  });

  app.set("io", io);

  io.on("connection", (socket) => {
    socket.on("joinRepo", (repoId) => {
      if (repoId) socket.join(`repo:${repoId}`);
    });
  });

  app.get("/", (req, res) => {
    res.json({ message: "Welcome to RepoX Backend API" });
  });

  app.use("/api", mainRouter);

  if (!mongoURI) {
    console.error("MONGO_DB environment variable is not configured.");
  } else {
    mongoose
      .connect(mongoURI)
      .then(() => {
        console.log("MongoDB connected");
      })
      .catch((err) => {
        console.error("MongoDB connection error:", err.message || err);
      });
  }

  httpServer.listen(port, () => {
    console.log(`RepoX server listening on http://localhost:${port}`);
  });
}
