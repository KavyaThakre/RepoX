const mongoose = require("mongoose");
const Issue = require("../models/issueModel");
const Repository = require("../models/repoModel");

async function createIssue(req, res) {
  const { repoId } = req.params;
  const { title, description } = req.body;

  try {
    if (!mongoose.isValidObjectId(repoId)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }
    if (!title || !title.trim() || !description || !description.trim()) {
      return res
        .status(400)
        .json({ message: "Issue title and description are required" });
    }

    const repo = await Repository.findById(repoId);
    if (!repo) {
      return res.status(404).json({ message: "Repository not found" });
    }

    if (!repo.visibility && repo.owner.toString() !== req.user.id) {
      return res.status(403).json({ message: "Forbidden" });
    }

    const issue = await Issue.create({
      title: title.trim(),
      description: description.trim(),
      repository: repoId,
      author: req.user.id,
    });

    repo.issues.push(issue._id);
    await repo.save();

    const populated = await Issue.findById(issue._id).populate(
      "author",
      "username"
    );

    const io = req.app.get("io");
    if (io) {
      io.emit("repo:issue", { repoId, issue: populated });
    }

    return res.status(201).json(populated);
  } catch (err) {
    console.error("Error creating issue:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function getAllIssues(req, res) {
  const { repoId } = req.params;
  const { status } = req.query;

  try {
    if (!mongoose.isValidObjectId(repoId)) {
      return res.status(400).json({ message: "Invalid repository ID" });
    }

    const filter = { repository: repoId };
    if (status === "open" || status === "closed") {
      filter.status = status;
    }

    const issues = await Issue.find(filter)
      .populate("author", "username")
      .sort({ createdAt: -1 })
      .lean();

    return res.json(issues);
  } catch (err) {
    console.error("Error fetching issues:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function getIssueById(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid issue ID" });
    }

    const issue = await Issue.findById(id)
      .populate("author", "username")
      .populate("repository", "name owner visibility");

    if (!issue) {
      return res.status(404).json({ message: "Issue not found" });
    }

    return res.json(issue);
  } catch (err) {
    console.error("Error fetching issue:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function updateIssueById(req, res) {
  const { id } = req.params;
  const { title, description, status } = req.body;

  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid issue ID" });
    }

    const issue = await Issue.findById(id).populate("repository", "owner");
    if (!issue) {
      return res.status(404).json({ message: "Issue not found" });
    }

    const isAuthor = issue.author && issue.author.toString() === req.user.id;
    const isRepoOwner =
      issue.repository && issue.repository.owner.toString() === req.user.id;

    if (!isAuthor && !isRepoOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }

    if (typeof title === "string" && title.trim()) issue.title = title.trim();
    if (typeof description === "string" && description.trim()) {
      issue.description = description.trim();
    }
    if (status === "open" || status === "closed") {
      issue.status = status;
    }

    await issue.save();
    const populated = await Issue.findById(issue._id).populate(
      "author",
      "username"
    );
    return res.json(populated);
  } catch (err) {
    console.error("Error updating issue:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

async function deleteIssueById(req, res) {
  const { id } = req.params;
  try {
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid issue ID" });
    }

    const issue = await Issue.findById(id).populate("repository", "owner");
    if (!issue) {
      return res.status(404).json({ message: "Issue not found" });
    }

    const isAuthor = issue.author && issue.author.toString() === req.user.id;
    const isRepoOwner =
      issue.repository && issue.repository.owner.toString() === req.user.id;

    if (!isAuthor && !isRepoOwner) {
      return res.status(403).json({ message: "Forbidden" });
    }

    await Repository.findByIdAndUpdate(issue.repository._id, {
      $pull: { issues: id },
    });
    await Issue.findByIdAndDelete(id);
    return res.json({ message: "Issue deleted" });
  } catch (err) {
    console.error("Error deleting issue:", err);
    return res.status(500).json({ message: "Server error" });
  }
}

module.exports = {
  createIssue,
  getAllIssues,
  getIssueById,
  updateIssueById,
  deleteIssueById,
};
