const mongoose = require("mongoose");

const UserSchema = new mongoose.Schema({
  userId: String,
  email: String,
  password: String,
  role: String,
  name: { type: String, default: null },
  gender: { type: String, default: null },
  dob: { type: String, default: null },
  isVerified: { type: Boolean, default: false },
  resumeLink:{type:String,default:null}

});
const VerifyTokenSchema = new mongoose.Schema({
  email: String,
  token: String,
  expires: Number,
});

const PostedJobsSchema = new mongoose.Schema({
  title: String,
  description: String,
  location: String,
  salary: String,
  appliedBy: {
    type: [String],
    default: [],
  },
}, { strict: false });

const VerifyToken = mongoose.model("VerifyToken", VerifyTokenSchema);

const User = mongoose.model("user", UserSchema);
const  PostedJobs=mongoose.model("PostedJobs",PostedJobsSchema)
exports.User = User;
exports.VerifyToken=VerifyToken;
exports.PostedJobs=PostedJobs
