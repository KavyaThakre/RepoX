const mongoose = require("mongoose");
const { Schema } = mongoose;

const RepoFileSchema = new Schema(
  {
    path: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const RepoCommitSchema = new Schema(
  {
    commitId: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    author: {
      type: String,
      default: "unknown",
    },
    date: {
      type: Date,
      default: Date.now,
    },
    files: [RepoFileSchema],
  },
  { _id: false }
);

const RepositorySchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    content: [RepoFileSchema],
    commits: [RepoCommitSchema],
    visibility: {
      type: Boolean,
      default: true,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    stars: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    issues: [
      {
        type: Schema.Types.ObjectId,
        ref: "Issue",
      },
    ],
  },
  { timestamps: true }
);

RepositorySchema.index({ owner: 1, name: 1 }, { unique: true });

const Repository = mongoose.model("Repository", RepositorySchema);
module.exports = Repository;
